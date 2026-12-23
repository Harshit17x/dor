// Lets Dor inside a container use the model on this Mac, which a container cannot run. Only for someone who has the shared password.
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { createHash, timingSafeEqual } from 'node:crypto'
import { localBrain, type Brain } from './local.ts'
import type { Prompt } from './prompt.ts'

const sha = (s: string) => createHash('sha256').update(s).digest()
export function bridge(brain: Brain, key: string) {
  if (key.length < 20) throw new Error('Set DOR_MODEL_KEY to at least 20 random characters.')
  const app = new Hono(), want = sha(`Bearer ${key}`)
  app.use('*', async (c, next) => timingSafeEqual(sha(c.req.header('authorization') ?? ''), want) ? next() : c.json({ error: 'Not allowed.' }, 401))
  app.get('/ready', c => c.json({ ready: brain.ready() }))
  app.post('/ask', async c => { const b = await c.req.json() as { prompt: Prompt; temp?: number }; try { return c.json({ text: await brain.ask(b.prompt, b.temp) }) } catch (e) { return c.json({ error: (e as Error).message }, 500) } })
  return app
}
if (import.meta.main) {
  if ((process.env.DOR_MODEL_KEY ?? '').length < 20) { console.error('Set DOR_MODEL_KEY in .env to at least 20 random characters. README.md shows how.'); process.exit(1) }
  const brain = localBrain(), port = Number(process.env.DOR_MODEL_PORT ?? 8789)
  for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { brain.close(); process.exit(0) })
  serve({ fetch: bridge(brain, process.env.DOR_MODEL_KEY ?? '').fetch, port, hostname: '127.0.0.1' }, () => console.log(`Model ready for the container on port ${port}`))
}
