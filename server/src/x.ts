// X direct messages through the official API v2. X has no free push service for this, so Dor asks once a minute.
// Docs: docs.x.com/x-api/direct-messages
import type { DB } from './db.ts'
import type { Connector } from './deliver.ts'
import { ApiError, intake, type Link } from './intake.ts'

const API = 'https://api.x.com/2', EVERY = 60_000
interface Dm { id: string; text?: string; sender_id?: string; created_at?: string; event_type?: string; attachments?: { media_keys?: string[] } }
export function x(db: DB, token: string, onMessage: (id: number) => void, fetcher: typeof fetch = fetch, changed = () => {}): Link & { poll(): Promise<void>; start(): void } {
  let username = '', me = '', problem = '', timer: NodeJS.Timeout | undefined, stopped = false
  const seen = new Set<string>(), take = intake(db, 'x')
  async function call(path: string, body?: object): Promise<Record<string, any>> {
    const r = await fetcher(API + path, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}`, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(15_000) })
    const j = await r.json().catch(() => ({})) as Record<string, any>
    if (!r.ok) throw Object.assign(new ApiError(String(r.status === 429 ? 'X says to slow down.' : j.detail ?? j.title ?? `X answered with status ${r.status}.`).replaceAll(token, '[token]')), { wait: Number(r.headers.get('retry-after')) || 0 })
    return j
  }
  const connector: Connector = {
    platform: 'x', windowHours: Infinity, maxBytes: 1000,
    live: () => !!username && !problem, status: () => ({ username, problem }),
    async send(userId, text) {
      const r = await call(`/dm_conversations/with/${encodeURIComponent(userId)}/messages`, { text })
      if (typeof r.data?.dm_event_id !== 'string') throw new ApiError('X did not confirm the message.')
      return r.data.dm_event_id
    },
  }
  async function check() {
    try { const u = (await call('/users/me')).data; username = u.username; me = u.id; problem = '' } catch (e) { problem = (e as Error).message }
    return { username, problem }
  }
  async function poll() {
    const r = await call('/dm_events?max_results=50&event_types=MessageCreate&dm_event.fields=id,text,sender_id,created_at,event_type,attachments&expansions=sender_id&user.fields=username')
    const names = new Map((r.includes?.users ?? []).map((u: { id: string; username: string }) => [u.id, u.username] as const)), touched = new Set<number>()
    for (const m of ((r.data ?? []) as Dm[]).reverse()) { // X sends the newest first.
      if (!m.sender_id || m.sender_id === me || seen.has(m.id)) continue
      const id = await take({ from: m.sender_id, mid: m.id, text: m.text, kinds: m.attachments?.media_keys?.map(() => 'media'), at: m.created_at, handle: () => String(names.get(m.sender_id!) ?? '') })
      seen.add(m.id); if (id) touched.add(id)
    }
    touched.forEach(onMessage)
  }
  async function run() {
    let wait = EVERY
    try { if (!username || problem) { await check(); changed() } if (username && !problem) await poll() } catch (e) { problem = (e as Error).message; wait = Math.max(EVERY, ((e as { wait?: number }).wait ?? 0) * 1000); changed() }
    if (!stopped) { timer = setTimeout(run, wait); timer.unref() }
  }
  return { connector, check, poll, start: () => void run(), stop: () => { stopped = true; clearTimeout(timer) } }
}
