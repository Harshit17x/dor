import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as s from '../src/store.ts'
import { accounts, withoutLogin } from '../src/auth.ts'
import { NEW, PW, world } from './auth-world.ts'

test('nothing can be read or changed without signing in', async () => {
  const w = world()
  for (const p of ['/overview', '/cases', '/cases/1', '/conversations/1', '/matches', '/accounts/1', '/audit', '/audit/verify', '/events', '/photos/' + 'a'.repeat(64), '/exports/1', '/admin/people', '/admin/outside', '/nothing']) assert.equal((await w.call('/api' + p)).status, 401, p)
  for (const p of ['/cases', '/cases/1/remarks', '/cases/1/exports', '/conversations/1/control', '/conversations/1/scope', '/conversations/1/messages', '/conversations/1/practice', '/conversations/1/visit', '/admin/people', '/admin/outside', '/admin/keys/telegram', '/password']) assert.equal((await w.call('/api' + p, { body: {} })).status, 401, p)
  assert.equal((await w.call('/api/cases', { as: 'dor=made-up' })).status, 401)
})
test('the first person becomes admin, once, and every action carries their name', async () => {
  const w = world(); assert.deepEqual((await w.call('/api/me')).json, { user: null, setup: true, needsCode: false })
  const r = await w.call('/api/setup', { body: { name: 'Asha', password: PW } })
  assert.equal(r.status, 201); assert.match(r.set, /HttpOnly/); assert.match(r.set, /SameSite=Strict/)
  assert.equal((await w.call('/api/setup', { body: { name: 'Mallory', password: PW } })).status, 409)
  await w.call('/api/cases/1/remarks', { as: r.cookie, body: { text: 'Seen' } })
  assert.equal(s.listAudit(w.db)[0].actor, 'Asha'); assert.equal(s.getCase(w.db, 1).remarks[0].actor, 'Asha')
  const all = JSON.stringify(w.db.prepare('SELECT * FROM users, sessions').all()) + JSON.stringify(s.listAudit(w.db)); assert.ok(!all.includes(PW) && !all.includes(r.cookie.slice(4)))
})
test('two people setting up at the same moment make only one admin', async () => {
  const w = world(), r = await Promise.all(['Asha', 'Ravi'].map(name => w.call('/api/setup', { body: { name, password: PW } })))
  assert.deepEqual(r.map(x => x.status).sort(), [201, 409]); assert.equal(accounts(w.db).list().length, 1)
})
test('when other computers can reach Dor, setting up needs the printed code', async () => {
  const w = world({ setupCode: 'abc123' }); assert.equal((await w.call('/api/me')).json.needsCode, true)
  assert.equal((await w.call('/api/setup', { body: { name: 'Asha', password: PW } })).status, 403)
  assert.equal((await w.call('/api/setup', { body: { name: 'Asha', password: PW, code: 'abc123' } })).status, 201)
})
test('a viewer only reads, an investigator works, only an admin manages', async () => {
  const w = world(), admin = await w.setup(), viewer = await w.add(admin, 'Vikram', 'viewer'), inv = await w.add(admin, 'Ira', 'investigator')
  assert.equal((await w.call('/api/cases', { as: viewer })).status, 200)
  for (const p of ['/cases/1/remarks', '/cases/1/exports', '/conversations/1/control', '/conversations/1/messages', '/conversations/1/practice']) assert.equal((await w.call('/api' + p, { as: viewer, body: { text: 'x' } })).status, 403, p)
  assert.equal((await w.call('/api/findings/1', { as: viewer, method: 'PATCH', body: { verification: 'accepted' } })).status, 403)
  assert.equal((await w.call('/api/cases/1/remarks', { as: inv, body: { text: 'ok' } })).status, 201)
  for (const c of [viewer, inv]) { assert.equal((await w.call('/api/admin/people', { as: c })).status, 403); assert.equal((await w.call('/api/admin/people', { as: c, body: { name: 'Eve', role: 'admin', password: PW } })).status, 403) }
})
test('taking away access works at once, and the last admin stays', async () => {
  const w = world(), admin = await w.setup(), inv = await w.add(admin, 'Ira', 'investigator'), people = (await w.call('/api/admin/people', { as: admin })).json
  await w.call(`/api/admin/people/${people[1].id}`, { as: admin, method: 'PATCH', body: { off: true } })
  assert.equal((await w.call('/api/cases', { as: inv })).status, 401); assert.equal((await w.call('/api/signin', { body: { name: 'Ira', password: NEW } })).status, 401)
  assert.equal((await w.call(`/api/admin/people/${people[0].id}`, { as: admin, method: 'PATCH', body: { off: true } })).status, 409)
})

test('Dor opens without sign-in on this computer, and asks for it when others could reach it', async () => {
  assert.equal(withoutLogin({}, '127.0.0.1')?.role, 'admin'); assert.equal(withoutLogin({ DOR_LOGIN: 'off' }, '0.0.0.0')?.role, 'admin')
  for (const [env, host] of [[{ DOR_LOGIN: 'on' }, '127.0.0.1'], [{}, '0.0.0.0'], [{ DOR_LOGIN: 'off', DOR_ORIGIN: 'https://dor.example' }, '127.0.0.1']] as const) assert.equal(withoutLogin(env, host), undefined)
  const w = world({ as: withoutLogin({}, '127.0.0.1') }), me = (await w.call('/api/me')).json
  assert.deepEqual([me.user.name, me.setup, me.needsCode], ['Investigator', false, false]); assert.equal((await w.call('/api/cases')).status, 200)
  assert.equal((await w.call('/api/cases/1/remarks', { body: { text: 'Seen' } })).status, 201)
  assert.equal((await w.call('/api/cases/1/remarks', { body: { text: 'Seen' }, head: { origin: 'https://evil.example' } })).status, 403)
})
