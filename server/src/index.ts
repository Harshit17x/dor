import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { openDb } from './db.ts'
import { createApp } from './app.ts'
import { localBrain } from './ai/local.ts'
import type { Platform } from '../../shared/types.ts'
import type { Connectors } from './deliver.ts'
import { platforms } from './platforms.ts'
import { shops, SHOP_PORT, SHOPS } from './shops.ts'
import { websites } from './web.ts'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'

if (existsSync('.env')) process.loadEnvFile('.env')

const port = Number(process.env.PORT ?? 8787)
const brain = localBrain()
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { brain.close(); app.end(); process.exit(0) })
const file = process.env.DOR_DB ?? 'data/dor.db', db = openDb(file), live: Connectors = new Map(), photos = join(dirname(file), 'pages')
const app = createApp(db, brain, live, { photos, exports: join(dirname(file), 'exports'), web: (heard, changed) => websites(db, heard, changed, photos) })
const link = platforms(db, live, app.received, app.changed)
link.openAll(process.env)
// A port of its own: a tunnel to it cannot reach any case.
if (['instagram', 'whatsapp', 'messenger'].some(p => live.has(p as Platform))) {
  const webhookPort = Number(process.env.WEBHOOK_PORT ?? 8788)
  serve({ fetch: link.door.fetch, port: webhookPort, hostname: '127.0.0.1' }, () => console.log(`Platform deliveries on http://127.0.0.1:${webhookPort}/webhooks/`))
}
if (process.env.NODE_ENV === 'production') {
  app.use('/*', serveStatic({ root: './dist' }))
  app.get('/*', serveStatic({ path: './dist/index.html' }))
}
// Our own test shops, for showing the website agent. Set DOR_SHOPS=off to leave them out.
if (process.env.DOR_SHOPS !== 'off') serve({ fetch: shops().fetch, port: SHOP_PORT, hostname: '127.0.0.1' }, () => console.log(`Test shops on ${SHOPS}`)).on('error', e => console.log(`Test shops did not start: ${e.message}`))
// Loopback only: there is no sign-in until Phase 7.
serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, () => console.log(`Dor server on http://127.0.0.1:${port}`))
