import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { openDb } from './db.ts'
import { createApp } from './app.ts'

const port = Number(process.env.PORT ?? 8787)
const app = createApp(openDb(process.env.DOR_DB ?? 'data/dor.db'))
if (process.env.NODE_ENV === 'production') {
  app.use('/*', serveStatic({ root: './dist' }))
  app.get('/*', serveStatic({ path: './dist/index.html' }))
}
// Loopback only: there is no sign-in until Phase 7.
serve({ fetch: app.fetch, port, hostname: '127.0.0.1' }, () => console.log(`Dor server on http://127.0.0.1:${port}`))
