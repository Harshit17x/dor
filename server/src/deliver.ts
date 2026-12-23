// One way out for every reply, whether the AI or an investigator wrote it.
import type { Author, Platform } from '../../shared/types.ts'
import type { DB } from './db.ts'
import * as store from './store.ts'

export interface Connector {
  platform: Platform; windowHours: number; maxBytes: number
  /** Why this one chat cannot be written to at the moment, for example because its website is closed. */
  shut?(conversationId: number): string | null
  live(): boolean; status(): { username: string; problem: string }
  /** Sends once and returns the platform's message id. */
  send(userId: string, text: string, conversationId: number): Promise<string>
}
export type Connectors = Map<Platform, Connector>

/** Why nothing can be sent on this chat's platform right now, or null if it can. */
export function platformBlock(db: DB, id: number, connectors: Connectors, now = Date.now()): string | null {
  const c = store.getConversation(db, id)
  if (c.simulated) return null
  const a = store.liveAccount(db, id), con = connectors.get(a.platform)
  if (store.isOff(db, a.platform === 'web' ? 'web' : 'live')) return 'An admin has switched this off.'
  if (!con?.live()) return 'This platform is not connected yet.'
  const shut = con.shut?.(id); if (shut) return shut
  if (!a.userId || !a.lastReceived) return a.platform === 'web' ? 'The website has not been read yet.' : 'They must send the first message.'
  if (now - Date.parse(a.lastReceived) > con.windowHours * 3600_000) return `The platform allows replies for ${con.windowHours} hours after their last message. That time has passed.`
  return null
}

export async function deliver(db: DB, id: number, author: Exclude<Author, 'suspect'>, text: string, connectors: Connectors, by?: string): Promise<number> {
  if (store.getConversation(db, id).simulated) return store.recordMessage(db, id, { author, text, delivery: 'simulated', by })
  const block = platformBlock(db, id, connectors)
  if (block) throw new store.Refused(block)
  const a = store.liveAccount(db, id), con = connectors.get(a.platform)!
  if (Buffer.byteLength(text) > con.maxBytes) throw new store.Refused('The message is too long for this platform.', 400)
  store.audit(db, by ?? author, 'message.attempted', `conversation ${id}`, {}) // Kept even if the computer stops halfway.
  let mid: string
  try { mid = await con.send(a.userId!, text, id) } catch (e) {
    // It may have arrived even so, for example after a timeout. It is never sent twice.
    store.recordMessage(db, id, { author, text, delivery: 'failed', by })
    throw new store.Refused(`The platform did not confirm this message. ${(e as Error).message}`)
  }
  return store.recordMessage(db, id, { author, text, delivery: 'sent', platformMessageId: mid, by })
}
