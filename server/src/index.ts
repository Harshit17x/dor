import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { openDb } from './db.ts'
import { createApp } from './app.ts'
import { localBrain } from './ai/local.ts'
import type { Connectors } from './deliver.ts'
import { instagram, readKeys } from './instagram.ts'
import { existsSync } from 'node:fs'

if (existsSync('.env')) process.loadEnvFile('.env')

const port = Number(process.env.PORT ?? 8787)
const brain = localBrain()
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { brain.close(); process.exit(0) })
const db = openDb(process.env.DOR_DB ?? 'data/dor.db'), live: Connectors = new Map()
const app = createApp(db, brain, live)
const keys = readKeys(process.env)
if (keys) {
  const ig = instagram(db, keys, app.received), webhookPort = Number(process.env.WEBHOOK_PORT ?? 8788)
  live.set('instagram', ig.connector)
  // A port of its own: a tunnel to it cannot reach any case.
  serve({ fetch: ig.door.fetch, port: webhookPort, hostname: '127.0.0.1' }, () => console.log(`Instagram deliveries on http://127.0.0.1:${webhookPort}/webhooks/instagram`))
  void ig.check().then(s => { console.log(s.problem ? `Instagram: ${s.problem}` : `Instagram: signed in as @${s.username}`); app.changed() })
}
if (process.env.NODE_ENV === 'production') {
  app.use('/*', serveStatic({ root: './dist' }))
  app.get('/*', serveStatic({ path: './dist/index.html' }))
}
// Loopback only: there is no sign-in until Phase 7.
serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, () => console.log(`Dor server on http://127.0.0.1:${port}`))
