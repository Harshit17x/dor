// Instagram direct messages through Meta's official "Instagram API with Instagram Login". No scraping, no password, no browser.
// Docs: developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api
import { createHmac, timingSafeEqual } from 'node:crypto'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { DB } from './db.ts'
import type { Connector } from './deliver.ts'
import * as store from './store.ts'

const API = 'https://graph.instagram.com/v27.0'
export interface InstagramKeys { token: string; accountId: string; verifyToken: string; secrets: string[] }
/** Null unless every key is set. Meta's docs do not say which app secret signs Instagram Login deliveries, so both may be given. */
export function readKeys(env: NodeJS.ProcessEnv): InstagramKeys | null {
  const token = env.INSTAGRAM_ACCESS_TOKEN?.trim(), accountId = env.INSTAGRAM_ACCOUNT_ID?.trim(), verifyToken = env.INSTAGRAM_VERIFY_TOKEN?.trim()
  const secrets = [env.INSTAGRAM_APP_SECRET, env.META_APP_SECRET].map(s => s?.trim()).filter((s): s is string => !!s)
  return token && accountId && verifyToken && secrets.length ? { token, accountId, verifyToken, secrets } : null
}
const equal = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y) }
export function signed(body: string, header: string | undefined, secrets: string[]): boolean {
  return !!header && secrets.some(s => equal(header, 'sha256=' + createHmac('sha256', s).update(body).digest('hex')))
}

interface Incoming { sender?: { id?: string }; recipient?: { id?: string }; timestamp?: number; message?: { mid?: string; text?: string; is_echo?: boolean; is_deleted?: boolean; attachments?: { type?: string }[] } }
interface Delivery { object?: string; entry?: { id?: string; messaging?: Incoming[] }[] }

export class ApiError extends Error {}
export async function call(keys: Pick<InstagramKeys, 'token'>, fetcher: typeof fetch, path: string, body?: unknown): Promise<Record<string, any>> {
  // The token travels in the header, so it never lands in a URL or a log.
  const r = await fetcher(API + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${keys.token}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15_000) })
  const j = await r.json().catch(() => ({})) as Record<string, any>
  if (!r.ok) throw new ApiError(String(j.error?.message ?? `Instagram answered with status ${r.status}.`).replaceAll(keys.token, '[token]'))
  return j
}

export function instagram(db: DB, keys: InstagramKeys, onMessage: (conversationId: number) => void, fetcher: typeof fetch = fetch) {
  let problem = '', username = ''
  const ignored = new Set<string>()
  const connector: Connector = {
    platform: 'instagram', windowHours: 24, maxBytes: 1000,
    live: () => !!username && !problem,
    status: () => ({ username, problem }),
    async send(userId, text) {
      const r = await call(keys, fetcher, `/${keys.accountId}/messages`, { recipient: { id: userId }, message: { text } })
      if (typeof r.message_id !== 'string') throw new ApiError('Instagram did not confirm the message.')
      return r.message_id
    },
  }
  /** Asks Instagram who we are. Until this works, nothing is sent. */
  async function check() {
    try {
      const me = await call(keys, fetcher, '/me?fields=user_id,username')
      if (String(me.user_id) !== keys.accountId) throw new ApiError('INSTAGRAM_ACCOUNT_ID does not belong to this access token.')
      username = me.username; problem = ''
    } catch (e) { problem = (e as Error).message }
    return { username, problem }
  }
  /** Saves one incoming message if, and only if, the sender is an account an investigator listed and approved. */
  async function receive(m: Incoming): Promise<number | null> {
    const from = m.sender?.id, mid = m.message?.mid
    // Our own echoes, read receipts and reactions carry nothing new.
    if (!from || !mid || from === keys.accountId || m.message!.is_echo || (m.recipient?.id && m.recipient.id !== keys.accountId)) return null
    if (m.message!.is_deleted) { store.markUnsent(db, 'instagram', mid); return null }
    if (store.hasPlatformMessage(db, 'instagram', mid)) return null
    let conversation = store.findLive(db, 'instagram', { userId: from })
    if (!conversation) {
      if (ignored.has(from)) return null
      const who = await call(keys, fetcher, `/${encodeURIComponent(from)}?fields=username`)
      conversation = store.findLive(db, 'instagram', { handle: String(who.username ?? ''), userId: from })
      // Someone not under investigation: nothing about them is kept, not even their name.
      if (!conversation) { ignored.add(from); setTimeout(() => ignored.delete(from), 60_000).unref(); store.audit(db, 'platform', 'message.ignored', 'instagram', { reason: 'The sender is not an approved account.' }); return null }
    }
    const kinds = (m.message!.attachments ?? []).map(a => a.type ?? 'file')
    const text = [m.message!.text ?? '', ...kinds.map(k => `[Sent: ${k}. Not downloaded]`)].filter(s => s.trim()).join('\n') || '[Message without text]'
    const at = m.timestamp ? new Date(m.timestamp < 1e12 ? m.timestamp * 1000 : m.timestamp).toISOString() : undefined
    store.recordMessage(db, conversation, { author: 'suspect', text, delivery: 'received', platformMessageId: mid, sentAt: at })
    return conversation
  }

  /** The only part that faces the internet. It runs on its own port and offers no other route. */
  const door = new Hono()
  door.onError((e, c) => { console.error('Instagram delivery failed:', e.message); return c.text('Try again later.', 500) }) // Meta retries for up to 36 hours.
  door.get('/webhooks/instagram', c => {
    const q = c.req.query()
    return q['hub.mode'] === 'subscribe' && equal(q['hub.verify_token'] ?? '', keys.verifyToken) ? c.text(q['hub.challenge'] ?? '') : c.text('No.', 403)
  })
  door.post('/webhooks/instagram', bodyLimit({ maxSize: 3 * 1024 * 1024 }), async c => {
    const raw = await c.req.text()
    if (!signed(raw, c.req.header('x-hub-signature-256'), keys.secrets)) return c.text('No.', 403)
    const d = JSON.parse(raw) as Delivery, touched = new Set<number>()
    if (d.object === 'instagram') for (const e of d.entry ?? []) if (e.id === keys.accountId) for (const m of e.messaging ?? []) {
      const id = await receive(m)
      if (id) touched.add(id)
    }
    // Everything is saved before Meta is told it arrived. The slow part, writing a reply, comes after.
    queueMicrotask(() => touched.forEach(onMessage))
    return c.text('EVENT_RECEIVED')
  })
  return { connector, door, check }
}
