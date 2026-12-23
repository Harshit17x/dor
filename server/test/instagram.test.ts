import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { openDb } from '../src/db.ts'
import * as s from '../src/store.ts'
import { createApp } from '../src/app.ts'
import { mayReply } from '../src/ai/agents.ts'
import type { Brain } from '../src/ai/local.ts'
import type { Connectors } from '../src/deliver.ts'
import { instagram, readKeys, type InstagramKeys } from '../src/instagram.ts'
import { TESTER } from './tester.ts'

const keys: InstagramKeys = { token: 'test-token', accountId: '900', verifyToken: 'hello-meta', secrets: ['other', 'app-secret'] }
const brain: Brain = { ready: () => true, note: () => '', close() {}, ask: async p => p.system.startsWith('You write') ? 'Okay. How does it work?' : 'none' }

/** Dor with a pretend Instagram on the other side. */
async function setup({ approve = true, sendFails = false } = {}) {
  const db = openDb(':memory:'), live: Connectors = new Map(), app = createApp(db, brain, live, { as: TESTER }), sent: { to: string; text: string; auth: string; url: string }[] = []
  const names: Record<string, string> = { '501': 'helper_one', '502': 'stranger' }
  const fetcher = (async (url: string, init: RequestInit) => {
    const auth = (init.headers as Record<string, string>).authorization, path = new URL(url).pathname.replace('/v27.0', '')
    if (path === '/me') return Response.json({ user_id: '900', username: 'dor_test' })
    if (path === '/900/messages') { const b = JSON.parse(String(init.body)); sent.push({ to: b.recipient.id, text: b.message.text, auth, url }); return sendFails ? Response.json({ error: { message: 'Refused for test-token' } }, { status: 400 }) : Response.json({ recipient_id: b.recipient.id, message_id: 'out-' + sent.length }) }
    return Response.json({ username: names[path.slice(1)] })
  }) as unknown as typeof fetch
  const done: Promise<void>[] = [], ig = instagram(db, keys, id => { done.push(Promise.resolve(app.received(id))) }, fetcher)
  live.set('instagram', ig.connector); await ig.check()
  const caseId = s.createCase(db, { ref: 'L', title: 'L', category: 'loan', accounts: [{ platform: 'instagram', handle: 'https://www.instagram.com/Helper_One/' }], scope: { objective: 'x', maxReplies: 5, expiresAt: '2099-01-01T00:00:00Z', topics: [] }, isTest: false }, 't')
  const id = s.getCase(db, caseId).conversations[0].id
  if (approve) s.control(db, id, 'approve', 't', undefined, true)
  const post = async (message: object, from = '501', secret = 'app-secret', at = Date.now()) => {
    const body = JSON.stringify({ object: 'instagram', entry: [{ id: '900', time: at, messaging: [{ sender: { id: from }, recipient: { id: '900' }, timestamp: at, message }] }] })
    const r = await ig.door.request('/webhooks/instagram', { method: 'POST', body, headers: { 'x-hub-signature-256': 'sha256=' + createHmac('sha256', secret).update(body).digest('hex') } })
    for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r))
    return r.status
  }
  return { db, app, ig, id, sent, post, texts: () => s.getDetail(db, id).messages.map(m => `${m.author}/${m.delivery}: ${m.text}`) }
}

test('Meta can verify the address only with the right token', async () => {
  const { ig } = await setup(), ask = (t: string) => ig.door.request(`/webhooks/instagram?hub.mode=subscribe&hub.verify_token=${t}&hub.challenge=1158201444`)
  const ok = await ask('hello-meta'); assert.equal(ok.status, 200); assert.equal(await ok.text(), '1158201444'); assert.equal((await ask('wrong')).status, 403)
})
test('a signed message is saved, answered once, and both ends keep the platform ids', async () => {
  const x = await setup(); assert.equal(await x.post({ mid: 'in-1', text: 'Need a loan today?' }), 200)
  assert.deepEqual(x.texts(), ['suspect/received: Need a loan today?', 'ai/sent: Okay. How does it work?'])
  assert.equal(x.sent.length, 1); assert.equal(x.sent[0].to, '501'); assert.equal(x.sent[0].auth, 'Bearer test-token'); assert.ok(!x.sent[0].url.includes('test-token'))
  assert.deepEqual(s.getDetail(x.db, x.id).messages.map(m => m.platformMessageId), ['in-1', 'out-1'])
  assert.equal(s.verifyRecords(x.db).ok, true)
  // Meta may deliver the same message again.
  await x.post({ mid: 'in-1', text: 'Need a loan today?' }); assert.equal(x.sent.length, 1); assert.equal(x.texts().length, 2)
  const o = await (await x.app.request('/api/overview')).json() as { connections: { platform: string; status: string }[] }
  assert.equal(o.connections.find(c => c.platform === 'instagram')!.status, 'connected')
})
test('forged or unsigned deliveries change nothing', async () => {
  const x = await setup(); assert.equal(await x.post({ mid: 'f', text: 'fake' }, '501', 'guess'), 403)
  assert.equal((await x.ig.door.request('/webhooks/instagram', { method: 'POST', body: '{}' })).status, 403)
  assert.deepEqual(x.texts(), []); assert.equal(x.sent.length, 0)
})
test('strangers and chats that are not approved are never saved or answered', async () => {
  const x = await setup(); assert.equal(await x.post({ mid: 's', text: 'Hi, my number is +44 7700 900123' }, '502'), 200)
  assert.deepEqual(x.texts(), []); assert.equal(x.sent.length, 0);
  // Fingerprints and times are left out: their random digits can contain 502 by chance.
  const log = s.listAudit(x.db).map(({ hash, prevHash, at, ...kept }) => kept); assert.ok(log.length); assert.ok(!JSON.stringify(log).match(/stranger|7700|502/))
  const y = await setup({ approve: false }); await y.post({ mid: 'n', text: 'Hello' }); assert.deepEqual(y.texts(), []); assert.equal(y.sent.length, 0)
})
test('a live chat needs the participant\'s agreement before approval', async () => {
  const x = await setup({ approve: false }), go = (consent?: boolean) => x.app.request(`/api/conversations/${x.id}/control`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'approve', consent }) })
  assert.equal((await go()).status, 400); assert.equal((await go(true)).status, 200)
})
test('echoes are skipped, attachments are noted, and an unsent message keeps its original', async () => {
  const x = await setup(); await x.post({ mid: 'e', text: 'ours', is_echo: true }); assert.deepEqual(x.texts(), [])
  s.control(x.db, x.id, 'takeover', 't')
  await x.post({ mid: 'p', attachments: [{ type: 'image' }] }); assert.deepEqual(x.texts(), ['suspect/received: [Sent: image. Not downloaded]'])
  await x.post({ mid: 'p', is_deleted: true }); assert.equal(x.texts().length, 1); assert.equal(s.listAudit(x.db)[0].action, 'message.unsent')
})
test('no reply after 24 hours or while paused', async () => {
  const x = await setup(); await x.post({ mid: 'old', text: 'Hello there' }, '501', 'app-secret', Date.now() - 25 * 3600_000)
  assert.equal(x.texts().length, 1); assert.equal(x.sent.length, 0)
  const y = await setup(); s.control(y.db, y.id, 'pause', 't'); await y.post({ mid: 'a', text: 'Hello there' }); assert.equal(y.texts().length, 1); assert.equal(y.sent.length, 0)
})
test('a failed send is recorded as failed, never repeated, and does not leak the token', async () => {
  const x = await setup({ sendFails: true }); await x.post({ mid: 'a', text: 'Hello there' })
  assert.deepEqual(x.texts(), ['suspect/received: Hello there', 'ai/failed: Okay. How does it work?']); assert.equal(x.sent.length, 1)
  assert.ok(!JSON.stringify(x.db.prepare('SELECT * FROM agent_log').all()).includes('test-token'))
})
test('without keys nothing starts, and a live chat explains why', () => {
  assert.equal(readKeys({}), null)
  const db = openDb(':memory:'), c = s.createCase(db, { ref: 'N', title: 'N', category: 'loan', accounts: [{ platform: 'instagram', handle: '@x' }], scope: { objective: 'x', maxReplies: 5, expiresAt: '2099-01-01T00:00:00Z', topics: [] }, isTest: false }, 't'), id = s.getCase(db, c).conversations[0].id
  s.control(db, id, 'approve', 't', undefined, true); s.recordMessage(db, id, { author: 'suspect', text: 'hi', delivery: 'received' })
  assert.equal(mayReply(db, id), 'This platform is not connected yet.')
})
test('the public address offers nothing but Instagram deliveries', async () => {
  const { ig } = await setup(); for (const p of ['/', '/api/overview', '/api/cases', '/api/conversations/1']) assert.equal((await ig.door.request(p)).status, 404)
})
