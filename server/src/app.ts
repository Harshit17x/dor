import { Hono } from 'hono'
import { streamSSE } from 'hono/streaming'
import { EventEmitter } from 'node:events'
import type { DB } from './db.ts'
import * as store from './store.ts'

const ACTOR = 'investigator' // Named sign-in arrives with Phase 7.

export function createApp(db: DB) {
  const app = new Hono()
  const bus = new EventEmitter().setMaxListeners(0)
  const changed = () => bus.emit('change')
  const id = (c: any) => {
    const n = Number(c.req.param('id'))
    if (!Number.isInteger(n)) throw new store.Refused('Bad id.', 400)
    return n
  }

  app.onError((e, c) => {
    if (e instanceof store.Refused) return c.json({ error: e.message }, e.status)
    if (e instanceof SyntaxError) return c.json({ error: 'The request is not valid JSON.' }, 400)
    console.error(e)
    return c.json({ error: 'Something went wrong on the server.' }, 500)
  })
  // The server is local, so any web page could reach it. JSON-only writes force a preflight that is never granted.
  app.use('/api/*', async (c, next) => {
    if (c.req.method !== 'GET' && !c.req.header('content-type')?.startsWith('application/json')) return c.json({ error: 'Send JSON.' }, 415)
    await next()
  })

  app.get('/api/overview', c => c.json(store.overview(db)))
  app.get('/api/cases', c => c.json(store.listCases(db)))
  app.get('/api/cases/:id', c => c.json(store.getCase(db, id(c))))
  app.post('/api/cases', async c => {
    const b = await c.req.json()
    const caseId = store.createCase(db, b, ACTOR); changed()
    return c.json({ id: caseId }, 201)
  })
  app.get('/api/conversations/:id', c => c.json(store.getDetail(db, id(c))))
  app.post('/api/conversations/:id/control', async c => {
    const { action } = await c.req.json()
    if (!['approve', 'pause', 'resume', 'takeover', 'release', 'stop'].includes(action)) throw new store.Refused('Unknown action.', 400)
    store.control(db, id(c), action, ACTOR); changed()
    return c.json(store.getDetail(db, id(c)))
  })
  app.post('/api/conversations/:id/scope', async c => {
    store.setScope(db, id(c), await c.req.json(), ACTOR); changed()
    return c.json(store.getDetail(db, id(c)))
  })
  app.post('/api/conversations/:id/messages', async c => {
    const { text, as } = await c.req.json()
    if (typeof text !== 'string') throw new store.Refused('The message is empty.', 400)
    const conv = store.getConversation(db, id(c))
    if (as === 'suspect') {
      if (!conv.simulated) throw new store.Refused('Test messages can only be added to test conversations.')
      if (conv.status !== 'active' && conv.status !== 'paused') throw new store.Refused('This conversation is not open.')
      store.recordMessage(db, conv.id, { author: 'suspect', text, delivery: 'received' })
    } else {
      if (conv.control !== 'investigator' || conv.status !== 'active') throw new store.Refused('Take over the conversation before replying yourself.')
      if (!conv.simulated) throw new store.Refused('This platform is not connected yet, so the reply was not sent.')
      store.recordMessage(db, conv.id, { author: 'investigator', text, delivery: 'simulated' })
    }
    changed()
    return c.json(store.getDetail(db, conv.id), 201)
  })
  const VERDICTS = ['pending', 'accepted', 'rejected']
  app.patch('/api/findings/:id', async c => {
    const b = await c.req.json()
    if (b.verification !== undefined && !VERDICTS.includes(b.verification)) throw new store.Refused('Unknown decision.', 400)
    store.reviewFinding(db, id(c), b, ACTOR); changed()
    return c.json({ ok: true })
  })
  app.get('/api/matches', c => c.json(store.listMatches(db)))
  app.patch('/api/matches/:id', async c => {
    const b = await c.req.json()
    if (!VERDICTS.includes(b.status)) throw new store.Refused('Unknown decision.', 400)
    store.reviewMatch(db, id(c), b.status, b.note ?? null, ACTOR); changed()
    return c.json({ ok: true })
  })
  app.get('/api/accounts/:id', c => c.json(store.getAccount(db, id(c))))
  app.get('/api/audit', c => c.json(store.listAudit(db)))
  app.get('/api/audit/verify', c => c.json(store.verifyRecords(db)))
  app.get('/api/events', c => streamSSE(c, async s => {
    const send = () => { void s.writeSSE({ event: 'change', data: '1' }) }
    bus.on('change', send)
    s.onAbort(() => { bus.off('change', send) })
    await s.writeSSE({ event: 'ready', data: '1' })
    while (!s.aborted) { await s.sleep(20000); if (!s.aborted) await s.writeSSE({ event: 'ping', data: '1' }) }
  }))
  app.all('/api/*', c => c.json({ error: 'Not found.' }, 404))
  return app
}
