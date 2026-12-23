import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import type { Platform } from '../../shared/types.ts'
import { createApp } from './app.ts'
import { withoutLogin } from './auth.ts'
import { localBrain, remoteBrain } from './ai/local.ts'
import { openDb } from './db.ts'
import { demo } from './demo.ts'
import type { Connectors } from './deliver.ts'
import { outside } from './outside.ts'
import { platforms } from './platforms.ts'
import { shops, SHOP_PORT, SHOPS } from './shops.ts'
import { vault } from './vault.ts'
import { websites } from './web.ts'

if (existsSync('.env')) process.loadEnvFile('.env')

const port = Number(process.env.PORT ?? 8787), host = process.env.DOR_HOST ?? '127.0.0.1'
const brain = process.env.DOR_MODEL_URL ? remoteBrain(process.env.DOR_MODEL_URL, process.env.DOR_MODEL_KEY ?? '') : localBrain()
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { brain.close(); app.end(); process.exit(0) })
const file = process.env.DOR_DB ?? 'data/dor.db', dir = dirname(file), db = openDb(file), live: Connectors = new Map(), photos = join(dir, 'pages')
// If other computers can reach Dor, only someone who can read this window may become the first admin.
const me = withoutLogin(process.env, host), setupCode = me || host === '127.0.0.1' ? undefined : randomBytes(5).toString('hex')
const app = createApp(db, brain, live, { as: me, photos, exports: join(dir, 'exports'), setupCode, origin: process.env.DOR_ORIGIN, demo: demo(), outside: () => out, web: (heard, changed) => websites(db, heard, changed, photos) })
if (setupCode && !db.prepare('SELECT 1 FROM users').get()) console.log(`Setup code for the first admin: ${setupCode}`)

const link = platforms(db, live, app.received, app.changed)
// A port of its own: a tunnel to it cannot reach any case. It opens once a platform that needs it has keys.
let door = false
const openDoor = () => {
  if (door || !['instagram', 'whatsapp', 'messenger'].some(p => live.has(p as Platform))) return
  door = true; const p = Number(process.env.WEBHOOK_PORT ?? 8788)
  serve({ fetch: link.door.fetch, port: p, hostname: host }, () => console.log(`Platform deliveries on http://127.0.0.1:${p}/webhooks/`)).on('error', e => { door = false; console.log(`Platform deliveries did not start: ${e.message}`) })
}
const out = outside(db, link, vault(join(dir, 'keys.enc'), process.env.DOR_KEY_FILE ?? join(homedir(), '.dor', 'key')), process.env, { opened: openDoor, closeWeb: app.end })
out.start()

if (process.env.NODE_ENV === 'production') {
  // The page may run only our own files and its one small theme script.
  const page = existsSync('dist/index.html') ? readFileSync('dist/index.html', 'utf8') : '', scripts = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`).join(' ')
  app.use('/*', async (c, next) => { await next(); c.header('content-security-policy', `default-src 'self'; script-src 'self' ${scripts}; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'`) })
  app.use('/*', serveStatic({ root: './dist' }))
  app.get('/*', serveStatic({ path: './dist/index.html' }))
}
// Our own test shops, for showing the website agent. Set DOR_SHOPS=off to leave them out.
if (process.env.DOR_SHOPS !== 'off') serve({ fetch: shops().fetch, port: SHOP_PORT, hostname: '127.0.0.1' }, () => console.log(`Test shops on ${SHOPS}`)).on('error', e => console.log(`Test shops did not start: ${e.message}`))
serve({ fetch: app.fetch, port, hostname: host }, () => console.log(`Dor server on http://127.0.0.1:${port}`))
