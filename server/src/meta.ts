// What Meta's services share: signed deliveries and one address each. Also the Messenger and WhatsApp connectors.
// Docs: developers.facebook.com/docs/messenger-platform and developers.facebook.com/docs/whatsapp/cloud-api
import { createHmac, timingSafeEqual } from 'node:crypto'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { DB } from './db.ts'
import type { Connector } from './deliver.ts'
import { ApiError, intake, when, type Link } from './intake.ts'
import * as store from './store.ts'

const equal = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y) }
export function signed(body: string, header: string | undefined, secrets: string[]): boolean {
  return !!header && secrets.some(s => equal(header, 'sha256=' + createHmac('sha256', s).update(body).digest('hex')))
}
/** The only part that faces the internet. It runs on its own port and offers no other route. */
export function metaDoor(name: string, verifyToken: string, secrets: string[], receive: (body: any) => Promise<(number | null)[]>, onMessage: (id: number) => void): Hono {
  const door = new Hono(), path = `/webhooks/${name}`
  door.onError((e, c) => { console.error(`${name} delivery failed:`, e.message); return c.text('Try again later.', 500) }) // Meta tries again later.
  door.get(path, c => { const q = c.req.query(); return q['hub.mode'] === 'subscribe' && equal(q['hub.verify_token'] ?? '', verifyToken) ? c.text(q['hub.challenge'] ?? '') : c.text('No.', 403) })
  door.post(path, bodyLimit({ maxSize: 3 * 1024 * 1024 }), async c => {
    const raw = await c.req.text()
    if (!signed(raw, c.req.header('x-hub-signature-256'), secrets)) return c.text('No.', 403)
    const touched = new Set((await receive(JSON.parse(raw))).filter(n => n !== null))
    // Everything is saved before Meta is told it arrived. The slow part, writing a reply, comes after.
    queueMicrotask(() => touched.forEach(onMessage))
    return c.text('EVENT_RECEIVED')
  })
  return door
}
export async function metaCall(base: string, token: string, fetcher: typeof fetch, path: string, body?: unknown): Promise<Record<string, any>> {
  // The token travels in the header, so it never lands in a URL or a log.
  const r = await fetcher(base + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15_000) })
  const j = await r.json().catch(() => ({})) as Record<string, any>
  if (!r.ok) throw new ApiError(String(j.error?.message ?? `The platform answered with status ${r.status}.`).replaceAll(token, '[token]'))
  return j
}

export interface MetaMessage { sender?: { id?: string }; recipient?: { id?: string }; timestamp?: number; message?: { mid?: string; text?: string; is_echo?: boolean; is_deleted?: boolean; attachments?: { type?: string }[] } }
/** Instagram and Messenger deliver messages in the same shape. */
export function metaReceiver(db: DB, platform: 'instagram' | 'messenger', object: string, ownId: string, handle: (from: string) => Promise<string>) {
  const take = intake(db, platform)
  const one = async (m: MetaMessage) => {
    const from = m.sender?.id, mid = m.message?.mid
    // Our own echoes, read receipts and reactions carry nothing new.
    if (!from || !mid || from === ownId || m.message!.is_echo || (m.recipient?.id && m.recipient.id !== ownId)) return null
    if (m.message!.is_deleted) { store.markUnsent(db, platform, mid); return null }
    return take({ from, mid, text: m.message!.text, kinds: (m.message!.attachments ?? []).map(a => a.type ?? 'file'), at: when(m.timestamp), handle: () => handle(from) })
  }
  return async (d: { object?: string; entry?: { id?: string; messaging?: MetaMessage[] }[] }) => {
    const out: (number | null)[] = []
    if (d.object === object) for (const e of d.entry ?? []) if (e.id === ownId) for (const m of e.messaging ?? []) out.push(await one(m))
    return out
  }
}

const GRAPH = 'https://graph.facebook.com/v27.0'
export interface MessengerKeys { token: string; pageId: string; verifyToken: string; secret: string }
export function messenger(db: DB, k: MessengerKeys, onMessage: (id: number) => void, fetcher: typeof fetch = fetch): Link {
  let problem = '', username = ''
  const call = (path: string, body?: unknown) => metaCall(GRAPH, k.token, fetcher, path, body)
  const connector: Connector = {
    platform: 'messenger', windowHours: 24, maxBytes: 1000,
    live: () => !!username && !problem, status: () => ({ username, problem }),
    async send(userId, text) {
      const r = await call(`/${k.pageId}/messages`, { recipient: { id: userId }, messaging_type: 'RESPONSE', message: { text } })
      if (typeof r.message_id !== 'string') throw new ApiError('Messenger did not confirm the message.')
      return r.message_id
    },
  }
  return {
    connector,
    async check() {
      try { const p = await call(`/${k.pageId}?fields=name`); username = p.name ?? k.pageId; problem = '' } catch (e) { problem = (e as Error).message }
      return { username, problem }
    },
    // Messenger gives a private id and a name, never a username, so the case must list the name exactly as shown.
    door: metaDoor('messenger', k.verifyToken, [k.secret], metaReceiver(db, 'messenger', 'page', k.pageId, async from => { const p = await call(`/${encodeURIComponent(from)}?fields=first_name,last_name`); return [p.first_name, p.last_name].filter(Boolean).join(' ') }), onMessage),
  }
}

export interface WhatsAppKeys { token: string; phoneId: string; verifyToken: string; secret: string }
interface WaValue { metadata?: { phone_number_id?: string }; messages?: ({ from?: string; id?: string; timestamp?: string; type?: string; text?: { body?: string } } & Record<string, any>)[]; statuses?: { id?: string; status?: string }[] }
export function whatsapp(db: DB, k: WhatsAppKeys, onMessage: (id: number) => void, fetcher: typeof fetch = fetch): Link {
  let problem = '', username = ''
  const call = (path: string, body?: unknown) => metaCall(GRAPH, k.token, fetcher, path, body), take = intake(db, 'whatsapp')
  const connector: Connector = {
    platform: 'whatsapp', windowHours: 24, maxBytes: 4096,
    live: () => !!username && !problem, status: () => ({ username, problem }),
    async send(userId, text) {
      const r = await call(`/${k.phoneId}/messages`, { messaging_product: 'whatsapp', recipient_type: 'individual', to: '+' + userId, type: 'text', text: { preview_url: false, body: text } })
      const id = r.messages?.[0]?.id
      if (typeof id !== 'string') throw new ApiError('WhatsApp did not confirm the message.')
      return id
    },
  }
  return {
    connector,
    async check() {
      try { const p = await call(`/${k.phoneId}?fields=display_phone_number`); username = p.display_phone_number ?? k.phoneId; problem = '' } catch (e) { problem = (e as Error).message }
      return { username, problem }
    },
    door: metaDoor('whatsapp', k.verifyToken, [k.secret], async (d: { object?: string; entry?: { changes?: { value?: WaValue }[] }[] }) => {
      const out: (number | null)[] = []
      if (d.object !== 'whatsapp_business_account') return out
      for (const v of (d.entry ?? []).flatMap(e => e.changes ?? []).map(c => c.value)) {
        if (!v || v.metadata?.phone_number_id !== k.phoneId) continue
        for (const s of v.statuses ?? []) if (s.status === 'failed' && s.id) store.markUndelivered(db, 'whatsapp', s.id)
        for (const m of v.messages ?? []) if (m.from && m.id && m.type !== 'reaction') {
          const kind = m.type && m.type !== 'text' ? [m.type] : []
          out.push(await take({ from: m.from, mid: m.id, text: m.text?.body ?? (m.type ? m[m.type]?.caption : undefined), kinds: kind, at: when(m.timestamp), handle: () => '+' + m.from }))
        }
      }
      return out
    }, onMessage),
  }
}
