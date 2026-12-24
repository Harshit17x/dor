// One way in for every message from a live platform. The rules here hold for all of them.
import type { Platform } from '../../shared/types.ts'
import type { DB } from './db.ts'
import * as store from './store.ts'

export interface Arrived {
  from: string; mid: string; text?: string; at?: string
  /** Kinds of attachment. They are noted, never downloaded. */
  kinds?: string[]
  /** The public name to compare with the case. Only asked for when the sender's id is not known yet. */
  handle: () => string | Promise<string>
}
/** Saves a message if, and only if, the sender is an account an investigator listed and approved. */
export function intake(db: DB, platform: Platform) {
  const ignored = new Map<string, number>()
  return async (m: Arrived): Promise<number | null> => {
    if (store.hasPlatformMessage(db, platform, m.mid)) return null
    let conversation = store.findLive(db, platform, { userId: m.from })
    if (!conversation) {
      // Someone ignored a moment ago is looked at again once an investigator approves another chat.
      const mark = store.approvals(db)
      if (ignored.get(m.from) === mark) return null
      conversation = store.findLive(db, platform, { userId: m.from, handle: await m.handle() })
      // Someone not under investigation: nothing about them is kept, not even their name.
      if (!conversation) { ignored.set(m.from, mark); setTimeout(() => ignored.delete(m.from), 60_000).unref(); store.audit(db, 'platform', 'message.ignored', platform, { reason: 'The sender is not an approved account.' }); return null }
    }
    const text = [m.text ?? '', ...(m.kinds ?? []).map(k => `[Sent: ${k}. Not downloaded]`)].filter(s => s.trim()).join('\n') || '[Message without text]'
    store.recordMessage(db, conversation, { author: 'suspect', text, delivery: 'received', platformMessageId: m.mid, sentAt: m.at })
    return conversation
  }
}
/** Seconds or milliseconds since 1970, as platforms send them. */
export const when = (t: number | string | undefined) => { const n = Number(t); return n ? new Date(n < 1e12 ? n * 1000 : n).toISOString() : undefined }

export class ApiError extends Error {}
export interface Link { connector: import('./deliver.ts').Connector; check(): Promise<{ username: string; problem: string }>; door?: import('hono').Hono; stop?(): void }
