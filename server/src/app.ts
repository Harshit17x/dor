import { Hono, type Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { streamSSE } from 'hono/streaming'
import { EventEmitter } from 'node:events'
import type { ExportKind, Me, Platform, Role, Scope, User, Verification } from '../../shared/types.ts'
import type { DB } from './db.ts'
import * as store from './store.ts'
import { accounts, ROLES } from './auth.ts'
import type { outside } from './outside.ts'
import { createAgents } from './ai/agents.ts'
import type { Brain } from './ai/local.ts'
import { deliver, platformBlock, type Connectors } from './deliver.ts'
import { makeExport, readExport } from './report.ts'
import type { Websites } from './web.ts'
import { readFile } from 'node:fs/promises'

const NO_BRAIN: Brain = { ready: () => false, note: () => 'The AI model is switched off, so it is not replying.', ask: async () => { throw new Error('No model.') }, close: () => {} }

const PLATFORMS = ['telegram', 'instagram', 'whatsapp', 'messenger', 'x', 'web']
const CATEGORIES = ['investment', 'employment', 'task', 'ecommerce', 'customer_care', 'loan', 'other']

type Env = { Variables: { user: User } }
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

export interface More {
  web?: (heard: (id: number) => void, changed: () => void) => Websites; photos?: string; exports?: string
  /** Needed for the first sign-up when other computers can reach Dor. It is printed where Dor was started. */
  setupCode?: string
  /** The public HTTPS address, when Dor sits behind one. */
  origin?: string
  /** The made-up, read-only copy that visitors see on the first page. */
  demo?: Hono<Env>
  outside?: () => ReturnType<typeof outside>
  /** Skips sign-in and acts as this person. Only for tests and the demo. */
  as?: User
}
/** Nothing works without signing in, unless `as` says otherwise. */
export function createApp(db: DB, brain: Brain = NO_BRAIN, live: Connectors = new Map(), more: More = {}) {
  const app = new Hono<Env>(), people = accounts(db)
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
  // The server is on this computer, so any web page could try to reach it. The address must be ours, and a change must come from our own pages.
  const own = more.origin ? new URL(more.origin) : null, dev = process.env.NODE_ENV === 'production' ? [] : ['http://localhost:5173', 'http://127.0.0.1:5173']
  app.use('*', async (c, next) => {
    const url = new URL(c.req.url), from = c.req.header('origin')
    if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) && url.host !== own?.host) return c.json({ error: 'This address is not allowed.' }, 403)
    if (from && ![url.origin, own?.origin, ...dev].includes(from)) return c.json({ error: 'This request came from another website.' }, 403)
    await next()
    c.header('x-content-type-options', 'nosniff'); c.header('referrer-policy', 'no-referrer'); c.header('x-frame-options', 'SAMEORIGIN'); c.header('cross-origin-resource-policy', 'same-origin'); c.header('cross-origin-opener-policy', 'same-origin')
    if (url.pathname.startsWith('/api/') && !c.res.headers.has('cache-control')) c.header('cache-control', 'no-store')
  })
  app.use('/api/*', async (c, next) => {
    if (c.req.method !== 'GET' && !c.req.header('content-type')?.startsWith('application/json')) return c.json({ error: 'Send JSON.' }, 415)
    await next()
  })

  // ---------- signing in ----------
  const COOKIE = 'dor', token = (c: Context) => getCookie(c, COOKIE), current = (c: Context): User | null => more.as ?? people.who(token(c))
  const enter = (c: Context, t: string) => setCookie(c, COOKIE, t, { httpOnly: true, sameSite: 'Strict', path: '/', secure: own?.protocol === 'https:' })
  app.get('/api/me', c => { const setup = !more.as && people.empty(); return c.json<Me>({ user: current(c), setup, needsCode: setup && !!more.setupCode }) })
  app.post('/api/setup', async c => {
    const b = await body(c)
    if (more.setupCode && text(b, 'code', 100).trim() !== more.setupCode) throw new store.Refused('The setup code is wrong. It is printed where Dor was started.', 403)
    enter(c, await people.setup(text(b, 'name', 100), text(b, 'password', 1000))); return c.json({ ok: true }, 201)
  })
  app.post('/api/signin', async c => { const b = await body(c); enter(c, await people.signIn(text(b, 'name', 100), text(b, 'password', 1000))); return c.json({ ok: true }) })
  app.get('/api/demo/*', async (c, next) => more.demo ? more.demo.request(c.req.path.replace('/api/demo', '/api') + new URL(c.req.url).search) : next())
  // From here on, everyone has a name and a role.
  app.use('/api/*', async (c, next) => {
    const u = current(c), path = c.req.path, self = path === '/api/signout' || path === '/api/password'
    if (!u) return c.json({ error: 'Sign in first.' }, 401)
    if (u.temp && !self) return c.json({ error: 'Choose your own password first.' }, 403)
    if (path.startsWith('/api/admin/') && u.role !== 'admin') return c.json({ error: 'Only an admin can do this.' }, 403)
    if (c.req.method !== 'GET' && u.role === 'viewer' && !self) return c.json({ error: 'You can only read. Ask an admin for more access.' }, 403)
    c.set('user', u); await next()
  })
  const by = (c: Context<Env>) => c.get('user').name
  app.post('/api/signout', c => { const t = token(c); if (t) people.signOut(t, c.get('user')); deleteCookie(c, COOKIE, { path: '/' }); changed(); return c.json({ ok: true }) })
  app.post('/api/password', async c => { const b = await body(c); await people.password(c.get('user'), text(b, 'old', 1000), text(b, 'password', 1000), token(c) ?? ''); changed(); return c.json({ ok: true }) })
  app.get('/api/admin/people', c => c.json(people.list()))
  app.post('/api/admin/people', async c => { const b = await body(c), u = await people.add(text(b, 'name', 100), oneOf<Role>(b, 'role', ROLES), text(b, 'password', 1000), c.get('user')); changed(); return c.json(u, 201) })
  app.patch('/api/admin/people/:id', async c => {
    const b = await body(c); if (b.off !== undefined && typeof b.off !== 'boolean') throw bad('"off" must be true or false.')
    await people.change(id(c), { role: b.role === undefined ? undefined : oneOf<Role>(b, 'role', ROLES), off: b.off, password: b.password === undefined ? undefined : text(b, 'password', 1000) }, c.get('user')); changed()
    return c.json(people.list())
  })
  const out = () => { if (!more.outside) throw new store.Refused('Outside connections are not part of this copy.', 404); return more.outside() }
  app.get('/api/admin/outside', c => c.json(out().info()))
  app.post('/api/admin/outside', async c => { const b = await body(c); if (typeof b.on !== 'boolean') throw bad('"on" must be true or false.'); out().turn(oneOf<'live' | 'web'>(b, 'name', ['live', 'web']), b.on, by(c)); changed(); return c.json(out().info()) })
  app.post('/api/admin/keys/:platform', async c => { out().save(c.req.param('platform') as Platform, await body(c), by(c)); changed(); return c.json(out().info()) })
  app.delete('/api/admin/keys/:platform', c => { out().remove(c.req.param('platform') as Platform, by(c)); changed(); return c.json(out().info()) })

  // ---------- the work ----------
  app.get('/api/overview', c => c.json(store.overview(db, { ready: brain.ready(), note: brain.note() }, live)))
  app.get('/api/cases', c => c.json(store.listCases(db)))
  app.get('/api/cases/:id', c => c.json(store.getCase(db, id(c))))
  app.post('/api/cases', async c => {
    const caseId = store.createCase(db, readCase(await body(c)), by(c)); changed()
    return c.json({ id: caseId }, 201)
  })
  app.post('/api/cases/:id/remarks', async c => { store.addRemark(db, id(c), text(await body(c), 'text'), by(c)); changed(); return c.json(store.getCase(db, id(c)), 201) })
  let making = false
  app.post('/api/cases/:id/exports', async c => {
    const n = id(c), kind = oneOf<ExportKind>(await body(c), 'kind', ['bundle', 'pdf', 'xlsx', 'csv'])
    store.getCase(db, n)
    if (!more.exports) throw new store.Refused('Exports are switched off.')
    if (making) throw new store.Refused('Another file is being made. Try again in a moment.')
    making = true
    try { const e = await makeExport(db, n, kind, by(c), { exports: more.exports, photos: more.photos ?? null }); return c.json(store.getExport(db, e), 201) }
    catch (e) { throw e instanceof store.Refused ? e : new store.Refused(`The file could not be made. ${(e as Error).message}`) } finally { making = false; changed() }
  })
  const MIME: Record<ExportKind, string> = { bundle: 'application/zip', pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv; charset=utf-8' }
  app.get('/api/exports/:id', c => {
    if (!more.exports) throw new store.Refused('Exports are switched off.', 404)
    const f = readExport(db, id(c), more.exports)
    store.audit(db, by(c), 'export.downloaded', store.getCase(db, store.getExport(db, id(c)).caseId).case.ref, { file: f.name })
    return c.body(new Uint8Array(f.data), 200, { 'content-type': MIME[f.kind], 'content-disposition': `attachment; filename="${f.name}"`, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
  })
  app.get('/api/conversations/:id', c => c.json(detail(id(c))))
  app.post('/api/conversations/:id/control', async c => {
    const b = await body(c), action = oneOf<store.Control>(b, 'action', ['approve', 'pause', 'resume', 'takeover', 'release', 'stop'])
    const n = id(c)
    store.control(db, n, action, by(c), undefined, b.consent === true); changed()
    // Approving a website chat is the permission to open that website, and pausing it closes the browser at once.
    if (store.websiteOf(db, n) && !store.getConversation(db, n).simulated) { if (action === 'approve' || action === 'resume') visit(n); else if (action === 'pause' || action === 'stop') web?.close(n, 'The chat is not running.') }
    return c.json(detail(id(c)))
  })
  app.post('/api/conversations/:id/scope', async c => {
    store.setScope(db, id(c), readScope(await body(c)), by(c)); changed()
    return c.json(detail(id(c)))
  })
  app.post('/api/conversations/:id/messages', async c => {
    const b = await body(c), message = text(b, 'text')
    const conv = store.getConversation(db, id(c))
    if (b.as === 'suspect') {
      if (!conv.simulated) throw new store.Refused('Test messages can only be added to test conversations.')
      if (conv.status !== 'active' && conv.status !== 'paused') throw new store.Refused('This conversation is not open.')
      store.recordMessage(db, conv.id, { author: 'suspect', text: message, delivery: 'received', by: by(c) })
    } else {
      if (conv.control !== 'investigator' || conv.status !== 'active') throw new store.Refused('Take over the conversation before replying yourself.')
      if (!message.trim()) throw bad('The message is empty.')
      try { await deliver(db, conv.id, 'investigator', message, live, by(c)) } finally { changed() }
    }
    if (b.as === 'suspect') void agents.handle(conv.id)
    changed()
    return c.json(detail(conv.id), 201)
  })
  app.post('/api/conversations/:id/visit', async c => {
    const n = id(c); await body(c)
    if (!web) throw new store.Refused('Website checks are switched off.')
    // Fails at once if the website may not be opened; otherwise it carries on after this request ends.
    const running = web.visit(n); store.audit(db, by(c), 'website.asked', `conversation ${n}`); await Promise.race([running, new Promise(r => setTimeout(r, 30))]); running.catch(e => { if (!(e instanceof store.Refused)) console.error(e) })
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
      store.audit(db, by(c), 'practice.started', `conversation ${n}`)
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
    }, by(c)); changed()
    return c.json({ ok: true })
  })
  app.get('/api/matches', c => c.json(store.listMatches(db)))
  app.patch('/api/matches/:id', async c => {
    const b = await body(c)
    store.reviewMatch(db, id(c), oneOf<Verification>(b, 'status', VERDICTS), optional(b, 'note') ?? null, by(c)); changed()
    return c.json({ ok: true })
  })
  app.get('/api/accounts/:id', c => c.json(store.getAccount(db, id(c))))
  app.get('/api/audit', c => c.json(store.listAudit(db)))
  app.get('/api/audit/verify', c => c.json(store.verifyRecords(db)))
  app.get('/api/events', c => streamSSE(c, async s => {
    // Ends as soon as the person signs out or loses access.
    const send = () => { if (current(c)) void s.writeSSE({ event: 'change', data: '1' }); else void s.close() }
    bus.on('change', send)
    s.onAbort(() => { bus.off('change', send) })
    await s.writeSSE({ event: 'ready', data: '1' })
    while (!s.aborted && !s.closed) { await new Promise(r => setTimeout(r, 20_000).unref()); if (!s.aborted && !s.closed && current(c)) await s.writeSSE({ event: 'ping', data: '1' }) }
  }))
  app.all('/api/*', c => c.json({ error: 'Not found.' }, 404))
  return Object.assign(app, { received: (n: number) => { changed(); void agents.handle(n) }, changed, end: () => web?.end() })
}
