// Shared by the website tests: our test shops, a real Chrome, and a pretend AI.
import { after } from 'node:test'
import { serve } from '@hono/node-server'
import { chrome } from '../src/browser.ts'
import { openDb } from '../src/db.ts'
import * as s from '../src/store.ts'
import type { Connectors } from '../src/deliver.ts'
import { deliver } from '../src/deliver.ts'
import { shops, SHOPS, SHOP_PORT } from '../src/shops.ts'
import { websites } from '../src/web.ts'

export const app = shops(), server = serve({ fetch: app.fetch, port: SHOP_PORT, hostname: '127.0.0.1' }), ends: (() => void)[] = []
after(() => { ends.forEach(e => e()); server.close() })
export const until = async (ok: () => boolean, ms = 25_000) => { const stop = Date.now() + ms; while (!ok()) { if (Date.now() > stop) throw new Error('Waited too long.'); await new Promise(r => setTimeout(r, 50)) } }
export function world(path: string) {
  const db = openDb(':memory:'), live: Connectors = new Map(), heard: number[] = [], web = websites(db, id => { heard.push(id) }, () => {}, null, 300)
  live.set('web', web.connector); ends.push(web.end)
  const c = s.createCase(db, { ref: 'W', title: 'W', category: 'ecommerce', accounts: [{ platform: 'web', handle: SHOPS + path }], scope: { objective: 'x', maxReplies: 9, expiresAt: '2099-01-01T00:00:00Z', topics: [] }, isTest: true }, 't')
  const id = s.getCase(db, c).conversations[0].id; s.control(db, id, 'approve', 't', undefined, true)
  const texts = () => s.getDetail(db, id).messages.map(m => `${m.author}/${m.delivery}: ${m.text}`), steps = () => s.webSteps(db, id).map(x => `${x.action}: ${x.detail}`)
  return { db, web, id, texts, steps, heard, ask: async (t: string) => { const n = heard.length; await deliver(db, id, 'ai', t, live); await until(() => heard.length > n); return texts().at(-1) } }
}
export const skip = chrome() ? false : 'Google Chrome is not installed'
