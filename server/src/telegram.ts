// Telegram through the official Bot API. Dor asks Telegram for new messages, so no public address is needed.
// Docs: core.telegram.org/bots/api
import type { DB } from './db.ts'
import type { Connector } from './deliver.ts'
import { ApiError, intake, when, type Link } from './intake.ts'
import * as store from './store.ts'

interface Person { id: number; is_bot?: boolean; username?: string }
interface Msg {
  message_id: number; date: number; edit_date?: number; from?: Person; chat: { id: number; type: string }; text?: string; caption?: string
  contact?: { phone_number: string; first_name?: string; last_name?: string }; location?: { latitude: number; longitude: number }
  [kind: string]: unknown
}
interface Update { update_id: number; message?: Msg; edited_message?: Msg }
const KINDS = ['photo', 'video', 'video_note', 'animation', 'audio', 'voice', 'document', 'sticker']
const sleep = (ms: number, stop: AbortSignal) => new Promise<void>(r => { const t = setTimeout(r, ms); stop.addEventListener('abort', () => { clearTimeout(t); r() }, { once: true }) })

/** A shared contact or place is plain information, so it is written out. */
function words(m: Msg): string {
  const c = m.contact, l = m.location
  return [m.text ?? m.caption ?? '', c && `[Contact card: ${[c.first_name, c.last_name].filter(Boolean).join(' ')}, ${c.phone_number.startsWith('+') ? '' : '+'}${c.phone_number}]`, l && `[Location pin: ${l.latitude}, ${l.longitude}]`].filter(Boolean).join('\n')
}

export function telegram(db: DB, token: string, onMessage: (conversationId: number) => void, fetcher: typeof fetch = fetch, changed = () => {}): Link & { poll(): Promise<void>; start(): void } {
  let username = '', problem = '', offset = 0
  const stopper = new AbortController(), take = intake(db, 'telegram')
  /** Telegram puts the token in the address, so it is removed from every error before anyone sees it. */
  async function call<T>(method: string, body: object = {}, wait = 15, again = true): Promise<T> {
    let r: Response
    try { r = await fetcher(`https://api.telegram.org/bot${token}/${method}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.any([stopper.signal, AbortSignal.timeout(wait * 1000)]) }) }
    catch (e) { throw new ApiError(`Telegram could not be reached. ${(e as Error).message}`.replaceAll(token, '[token]')) }
    const j = await r.json().catch(() => ({})) as { ok?: boolean; result?: T; error_code?: number; description?: string; parameters?: { retry_after?: number } }
    if (j.ok) return j.result as T
    const pause = j.parameters?.retry_after ?? 0
    // "Too many requests" means it was refused, so waiting and asking once more cannot send twice.
    if (j.error_code === 429 && again && pause <= 30) { await sleep(pause * 1000, stopper.signal); return call(method, body, wait, false) }
    // Telegram answers 404 to a token that is cut short or has extra letters, and 401 to one that is no longer valid.
    const badToken = j.error_code === 401 || j.error_code === 404
    const why = badToken ? 'The bot token is wrong or was replaced.' : j.error_code === 409 ? 'Another program is already using this bot.' : j.error_code === 403 ? 'They blocked the bot or never started it.' : j.description ?? `Telegram answered with status ${r.status}.`
    throw Object.assign(new ApiError(why.replaceAll(token, '[token]')), { code: badToken ? 401 : j.error_code })
  }
  const connector: Connector = {
    platform: 'telegram', windowHours: Infinity, maxBytes: 4096,
    live: () => !!username && !problem, status: () => ({ username, problem }),
    async send(userId, text) {
      const m = await call<{ message_id?: number }>('sendMessage', { chat_id: Number(userId), text, link_preview_options: { is_disabled: true } })
      if (!m.message_id) throw new ApiError('Telegram did not confirm the message.')
      return `${userId}:${m.message_id}`
    },
  }
  async function check() {
    try { username = (await call<{ username: string }>('getMe')).username; problem = '' } catch (e) { problem = (e as Error).message }
    return { username, problem }
  }
  async function receive(u: Update): Promise<number | null> {
    const m = u.message ?? u.edited_message, who = m?.from
    // Groups and other bots are not part of any approved chat.
    if (!m || !who || who.is_bot || m.chat.type !== 'private') return null
    const mid = `${who.id}:${m.message_id}`, edited = !!u.edited_message
    const kinds = KINDS.filter(k => m[k]).filter((k, _, l) => k !== 'document' || !l.includes('animation')).map(k => k.replace('_', ' '))
    const known = edited && store.hasPlatformMessage(db, 'telegram', mid)
    if (edited && !known) return null
    // An edit never touches the original. The new wording is saved after it, as a message of its own.
    const id = await take({ from: String(who.id), mid: edited ? `${mid}:edit:${m.edit_date}` : mid, text: edited ? `[Edited an earlier message]\n${words(m)}` : words(m), kinds, at: when(edited ? m.edit_date : m.date), handle: () => who.username ?? '' })
    if (id && edited) store.audit(db, 'platform', 'message.edited', `conversation ${id}`, { original: mid })
    // "/start" is only the button that opens a bot, so there is nothing to answer yet.
    return edited || /^\/\w+/.test(m.text ?? '') ? null : id
  }
  /** Fetches once. Telegram forgets an update only when the next request asks for later ones, so nothing is lost if saving fails. */
  async function poll(wait = 0) {
    const updates = await call<Update[]>('getUpdates', { offset, timeout: wait, allowed_updates: ['message', 'edited_message'] }, wait + 15), touched = new Set<number>()
    for (const u of updates) { const id = await receive(u); offset = u.update_id + 1; if (id) touched.add(id) }
    if (updates.length) changed()
    touched.forEach(onMessage)
  }
  async function run() {
    let fails = 0
    while (!stopper.signal.aborted) {
      try {
        if (!username || problem) { await check(); changed(); if (problem) throw new ApiError(problem) }
        await poll(50); fails = 0
      } catch (e) {
        if (stopper.signal.aborted) return
        problem = (e as Error).message; changed()
        if ((e as { code?: number }).code === 401) return // Only a new token can fix this.
        await sleep(Math.min(60, 2 ** ++fails) * 1000, stopper.signal)
      }
    }
  }
  return { connector, check, poll, start: () => void run(), stop: () => stopper.abort() }
}
