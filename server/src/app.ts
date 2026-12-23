import { Hono, type Context } from 'hono'
import { streamSSE } from 'hono/streaming'
import { EventEmitter } from 'node:events'
import type { ExportKind, Scope, Verification } from '../../shared/types.ts'
import type { DB } from './db.ts'
import * as store from './store.ts'
import { createAgents } from './ai/agents.ts'
import type { Brain } from './ai/local.ts'
import { deliver, platformBlock, type Connectors } from './deliver.ts'
import { makeExport, readExport } from './report.ts'
import type { Websites } from './web.ts'
import { readFile } from 'node:fs/promises'

const NO_BRAIN: Brain = { ready: () => false, note: () => 'The AI model is switched off, so it is not replying.', ask: async () => { throw new Error('No model.') }, close: () => {} }

const ACTOR = 'investigator' // Named sign-in arrives with Phase 7.
const PLATFORMS = ['telegram', 'instagram', 'whatsapp', 'messenger', 'x', 'web']
const CATEGORIES = ['investment', 'employment', 'task', 'ecommerce', 'customer_care', 'loan', 'other']

type Body = Record<string, unknown>
const bad = (m: string) => new store.Refused(m, 400)
async function body(c: Context): Promise<Body> {
  const b: unknown = await c.req.json()
  if (!b || typeof b !== 'object' || Array.isArray(b)) throw bad('The request must be a JSON object.')
  return b as Body
}
function text(b: Body, key: string, max = 4000): string {
  const v = b[key] ?? ''
  if (typeof v !== 'string') throw bad(`"${key}" must be text.`)
  if (v.length > max) throw bad(`"${key}" is too long.`)
  return v
}
const optional = (b: Body, key: string) => b[key] === undefined || b[key] === null ? undefined : text(b, key)
function oneOf<T extends string>(b: Body, key: string, list: readonly string[]): T {
  if (!list.includes(b[key] as string)) throw bad(`"${key}" is not one of the allowed values.`)
  return b[key] as T
}
function readScope(v: unknown): Scope {
  if (!v || typeof v !== 'object') throw bad('A scope is needed.')
  const b = v as Body, topics = b.topics ?? []
  if (!Array.isArray(topics) || topics.length > 30 || topics.some(t => typeof t !== 'string')) throw bad('Topics must be a list of text.')
  return { objective: text(b, 'objective'), maxReplies: Number(b.maxReplies), expiresAt: text(b, 'expiresAt'), topics }
}
function readCase(b: Body): store.NewCase {
  if (!Array.isArray(b.accounts) || b.accounts.length > 50) throw bad('Add between 1 and 50 accounts.')
  return {
    ref: text(b, 'ref', 100), title: text(b, 'title', 200), category: oneOf(b, 'category', CATEGORIES), background: text(b, 'background', 20000),
    priorRefs: text(b, 'priorRefs'), isTest: b.isTest === true, scope: readScope(b.scope),
    accounts: b.accounts.map((a: unknown) => {
      if (!a || typeof a !== 'object') throw bad('Each account needs a platform and a handle.')
      return { platform: oneOf(a as Body, 'platform', PLATFORMS), handle: text(a as Body, 'handle', 300), displayName: text(a as Body, 'displayName', 200) }
    }),
  }
}

export function createApp(db: DB, brain: Brain = NO_BRAIN, live: Connectors = new Map(), more: { web?: (heard: (id: number) => void, changed: () => void) => Websites; photos?: string; exports?: string } = {}) {
  const app = new Hono()
  const bus = new EventEmitter().setMaxListeners(0)
  const changed = () => bus.emit('change')
  const agents = createAgents(db, brain, changed, live)
  const web = more.web?.(n => { changed(); void agents.handle(n) }, changed)
  if (web) live.set('web', web.connector)
  const visit = (n: number) => { void web?.visit(n).catch(e => { if (!(e instanceof store.Refused)) console.error(e) }) }
  const detail = (n: number) => { const d = store.getDetail(db, n); return { ...d, ai: { ...d.ai, ...agents.state(n), browsing: web?.busy(n) ?? false, blocked: platformBlock(db, n, live) } } }
  const id = (c: Context) => {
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

  app.get('/api/overview', c => c.json(store.overview(db, { ready: brain.ready(), note: brain.note() }, live)))
  app.get('/api/cases', c => c.json(store.listCases(db)))
  app.get('/api/cases/:id', c => c.json(store.getCase(db, id(c))))
  app.post('/api/cases', async c => {
    const caseId = store.createCase(db, readCase(await body(c)), ACTOR); changed()
    return c.json({ id: caseId }, 201)
  })
  app.post('/api/cases/:id/remarks', async c => { store.addRemark(db, id(c), text(await body(c), 'text'), ACTOR); changed(); return c.json(store.getCase(db, id(c)), 201) })
  let making = false
  app.post('/api/cases/:id/exports', async c => {
    const n = id(c), kind = oneOf<ExportKind>(await body(c), 'kind', ['bundle', 'pdf', 'xlsx', 'csv'])
    store.getCase(db, n)
    if (!more.exports) throw new store.Refused('Exports are switched off.')
    if (making) throw new store.Refused('Another file is being made. Try again in a moment.')
    making = true
    try { const e = await makeExport(db, n, kind, ACTOR, { exports: more.exports, photos: more.photos ?? null }); return c.json(store.getExport(db, e), 201) }
    catch (e) { throw e instanceof store.Refused ? e : new store.Refused(`The file could not be made. ${(e as Error).message}`) } finally { making = false; changed() }
  })
  const MIME: Record<ExportKind, string> = { bundle: 'application/zip', pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv; charset=utf-8' }
  app.get('/api/exports/:id', c => {
    if (!more.exports) throw new store.Refused('Exports are switched off.', 404)
    const f = readExport(db, id(c), more.exports)
    store.audit(db, ACTOR, 'export.downloaded', store.getCase(db, store.getExport(db, id(c)).caseId).case.ref, { file: f.name })
    return c.body(new Uint8Array(f.data), 200, { 'content-type': MIME[f.kind], 'content-disposition': `attachment; filename="${f.name}"`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
  })
  app.get('/api/conversations/:id', c => c.json(detail(id(c))))
  app.post('/api/conversations/:id/control', async c => {
    const b = await body(c), action = oneOf<store.Control>(b, 'action', ['approve', 'pause', 'resume', 'takeover', 'release', 'stop'])
    const n = id(c)
    store.control(db, n, action, ACTOR, undefined, b.consent === true); changed()
    // Approving a website chat is the permission to open that website, and pausing it closes the browser at once.
    if (store.websiteOf(db, n) && !store.getConversation(db, n).simulated) { if (action === 'approve' || action === 'resume') visit(n); else if (action === 'pause' || action === 'stop') web?.close(n, 'The chat is not running.') }
    return c.json(detail(id(c)))
  })
  app.post('/api/conversations/:id/scope', async c => {
    store.setScope(db, id(c), readScope(await body(c)), ACTOR); changed()
    return c.json(detail(id(c)))
  })
  app.post('/api/conversations/:id/messages', async c => {
    const b = await body(c), message = text(b, 'text')
    const conv = store.getConversation(db, id(c))
    if (b.as === 'suspect') {
      if (!conv.simulated) throw new store.Refused('Test messages can only be added to test conversations.')
      if (conv.status !== 'active' && conv.status !== 'paused') throw new store.Refused('This conversation is not open.')
      store.recordMessage(db, conv.id, { author: 'suspect', text: message, delivery: 'received' })
    } else {
      if (conv.control !== 'investigator' || conv.status !== 'active') throw new store.Refused('Take over the conversation before replying yourself.')
      if (!message.trim()) throw bad('The message is empty.')
      try { await deliver(db, conv.id, 'investigator', message, live) } finally { changed() }
    }
    if (b.as === 'suspect') void agents.handle(conv.id)
    changed()
    return c.json(detail(conv.id), 201)
  })
  app.post('/api/conversations/:id/visit', async c => {
    const n = id(c); await body(c)
    if (!web) throw new store.Refused('Website checks are switched off.')
    // Fails at once if the website may not be opened; otherwise it carries on after this request ends.
    const running = web.visit(n); await Promise.race([running, new Promise(r => setTimeout(r, 30))]); running.catch(e => { if (!(e instanceof store.Refused)) console.error(e) })
    return c.json(detail(n))
  })
  app.get('/api/photos/:sha', async c => {
    const sha = c.req.param('sha')
    if (!more.photos || !/^[0-9a-f]{64}$/.test(sha)) throw new store.Refused('Not found.', 404)
    const file = await readFile(`${more.photos}/${sha}.jpg`).catch(() => { throw new store.Refused('Not found.', 404) })
    return c.body(new Uint8Array(file), 200, { 'content-type': 'image/jpeg', 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff' })
  })
  app.post('/api/conversations/:id/practice', async c => {
    const n = id(c), b = await body(c)
    if (b.stop === true) agents.stopPractice(n)
    else {
      // Fails at once if practice is not allowed here; otherwise it carries on after this request ends.
      const running = agents.practice(n, 10, undefined, 900)
      await Promise.race([running, new Promise(r => setTimeout(r, 30))])
      running.catch(e => { if (!(e instanceof store.Refused)) console.error(e) })
    }
    changed()
    return c.json(detail(n))
  })
  const VERDICTS = ['pending', 'accepted', 'rejected']
  app.patch('/api/findings/:id', async c => {
    const b = await body(c)
    store.reviewFinding(db, id(c), {
      verification: b.verification === undefined ? undefined : oneOf<Verification>(b, 'verification', VERDICTS),
      correctedValue: optional(b, 'correctedValue'), note: optional(b, 'note'),
    }, ACTOR); changed()
    return c.json({ ok: true })
  })
  app.get('/api/matches', c => c.json(store.listMatches(db)))
  app.patch('/api/matches/:id', async c => {
    const b = await body(c)
    store.reviewMatch(db, id(c), oneOf<Verification>(b, 'status', VERDICTS), optional(b, 'note') ?? null, ACTOR); changed()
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
  return Object.assign(app, { received: (n: number) => { changed(); void agents.handle(n) }, changed, end: () => web?.end() })
}
