// Every platform that needs keys, and how to open it. Adding a platform means one connector file and one entry here.
import { Hono } from 'hono'
import type { Platform } from '../../shared/types.ts'
import type { DB } from './db.ts'
import type { Connectors } from './deliver.ts'
import { instagram, readKeys } from './instagram.ts'
import type { Link } from './intake.ts'
import { messenger, whatsapp } from './meta.ts'
import { telegram } from './telegram.ts'
import { x } from './x.ts'

export type Keys = Record<string, string | undefined>
export const KEY_NAMES: Partial<Record<Platform, string[]>> = {
  telegram: ['TELEGRAM_BOT_TOKEN'],
  instagram: ['INSTAGRAM_ACCESS_TOKEN', 'INSTAGRAM_ACCOUNT_ID', 'INSTAGRAM_VERIFY_TOKEN', 'INSTAGRAM_APP_SECRET', 'META_APP_SECRET'],
  whatsapp: ['WHATSAPP_ACCESS_TOKEN', 'WHATSAPP_PHONE_NUMBER_ID', 'WHATSAPP_VERIFY_TOKEN', 'WHATSAPP_APP_SECRET'],
  messenger: ['MESSENGER_PAGE_TOKEN', 'MESSENGER_PAGE_ID', 'MESSENGER_VERIFY_TOKEN', 'MESSENGER_APP_SECRET'],
  x: ['X_USER_TOKEN'],
}
type Open = (db: DB, k: Keys, heard: (id: number) => void, changed: () => void, f: typeof fetch) => (Link & { start?(): void }) | null
const got = (k: Keys, names: string[]) => { const v = names.map(n => k[n]?.trim() ?? ''); return v.every(Boolean) ? v : null }
const OPEN: Partial<Record<Platform, Open>> = {
  telegram: (db, k, heard, changed, f) => { const v = got(k, KEY_NAMES.telegram!); return v && telegram(db, v[0], heard, f, changed) },
  instagram: (db, k, heard, _, f) => { const v = readKeys(k); return v && instagram(db, v, heard, f) },
  whatsapp: (db, k, heard, _, f) => { const v = got(k, KEY_NAMES.whatsapp!); return v && whatsapp(db, { token: v[0], phoneId: v[1], verifyToken: v[2], secret: v[3] }, heard, f) },
  messenger: (db, k, heard, _, f) => { const v = got(k, KEY_NAMES.messenger!); return v && messenger(db, { token: v[0], pageId: v[1], verifyToken: v[2], secret: v[3] }, heard, f) },
  x: (db, k, heard, changed, f) => { const v = got(k, KEY_NAMES.x!); return v && x(db, v[0], heard, f, changed) },
}

/** Opens each platform that has all its keys, and can open one again when its keys change. */
export function platforms(db: DB, live: Connectors, heard: (id: number) => void, changed: () => void, fetcher: typeof fetch = fetch) {
  const links = new Map<Platform, Link>()
  /** One public door for all of Meta's services. It looks up the current link each time, so new keys work at once. */
  const door = new Hono()
  door.all('/webhooks/:name', c => links.get(c.req.param('name') as Platform)?.door?.fetch(c.req.raw) ?? c.text('Not found.', 404))
  function open(p: Platform, keys: Keys) {
    links.get(p)?.stop?.(); links.delete(p); live.delete(p)
    const link = OPEN[p]?.(db, keys, heard, changed, fetcher)
    if (!link) return changed()
    links.set(p, link); live.set(p, link.connector)
    // Those that ask for messages check their keys first. The others are checked here.
    if (link.start) link.start(); else void link.check().then(changed)
  }
  return { door, open, openAll: (keys: Keys) => { for (const p of Object.keys(OPEN) as Platform[]) open(p, keys) }, close: () => links.forEach(l => l.stop?.()) }
}
