import { test } from 'node:test'
import assert from 'node:assert/strict'
import { accounts } from '../src/auth.ts'
import { openDb } from '../src/db.ts'
import { demo } from '../src/demo.ts'
import { NEW, PW, world } from './auth-world.ts'

test('signing out and changing the password end sessions', async () => {
  const w = world(), a = await w.setup(), b = (await w.call('/api/signin', { body: { name: ' ASHA ', password: PW } })).cookie
  assert.equal((await w.call('/api/password', { as: a, body: { old: 'wrong one 99', password: NEW } })).status, 400)
  assert.equal((await w.call('/api/password', { as: a, body: { old: PW, password: NEW } })).status, 200)
  assert.equal((await w.call('/api/cases', { as: b })).status, 401); assert.equal((await w.call('/api/cases', { as: a })).status, 200)
  await w.call('/api/signout', { as: a, body: {} }); assert.equal((await w.call('/api/cases', { as: a })).status, 401)
})
test('five wrong tries lock the name for a while, even when sent together, and sessions expire', async () => {
  let t = Date.now(); const db = openDb(':memory:'), p = accounts(db, () => t), token = await p.setup('Asha', PW)
  const r = await Promise.allSettled(Array.from({ length: 8 }, () => p.signIn('asha', 'not the one')))
  assert.equal(r.filter(x => x.status === 'rejected' && /wrong\.$/.test(x.reason.message)).length, 5)
  await assert.rejects(p.signIn('Asha', PW), /Too many wrong tries/); t += 61_000; assert.ok(await p.signIn('Asha', PW))
  assert.ok(p.who(token)); t += 13 * 3600_000; assert.equal(p.who(token), null)
})
test('weak passwords and names the system uses are refused', async () => {
  const w = world()
  for (const [name, password] of [['Asha', 'short'], ['Asha', 'aaaaaaaaaaaaaa'], ['Asha', 'my asha pass 1'], ['AI', PW], ['Investigator', PW], ['<b>x</b>', PW], ['', PW]]) assert.equal((await w.call('/api/setup', { body: { name, password } })).status, 400, name + password)
})
test('other websites and unknown addresses are turned away', async () => {
  const w = world(), a = await w.setup(), body = { text: 'x' }
  assert.equal((await w.call('/api/cases/1/remarks', { as: a, body, head: { origin: 'https://evil.example' } })).status, 403)
  assert.equal((await w.call('/api/cases/1/remarks', { as: a, body, head: { origin: 'null' } })).status, 403)
  assert.equal((await w.call('/api/cases/1/remarks', { as: a, body, head: { origin: 'http://localhost:8790' } })).status, 403)
  assert.equal((await w.call('/api/me', { host: 'http://evil.example' })).status, 403)
  assert.equal((await w.call('/api/cases/1/remarks', { as: a, body, head: { origin: 'http://127.0.0.1:8787' } })).status, 201)
  const x = world({ origin: 'https://dor.example' }), r = await x.call('/api/setup', { host: 'http://dor.example', head: { origin: 'https://dor.example' }, body: { name: 'Asha', password: PW } }); assert.equal(r.status, 201); assert.match(r.set, /Secure/)
})
test('visitors see only the made-up copy, and cannot change it', async () => {
  const w = world({ demo: demo() }); const a = await w.setup(); await w.call('/api/cases/1/remarks', { as: a, body: { text: 'secret remark' } })
  const c = await w.call('/api/demo/cases/1'); assert.equal(c.status, 200); assert.ok(!JSON.stringify(c.json).includes('secret remark')); assert.equal((await w.call('/api/demo/me')).json.user.role, 'viewer')
  assert.equal((await w.call('/api/demo/cases/1/remarks', { body: { text: 'x' } })).status, 401); assert.equal((await w.call('/api/demo/admin/people')).status, 403)
})
test('live updates stop when the person loses access', async () => {
  const w = world(), admin = await w.setup(), inv = await w.add(admin, 'Ira', 'investigator'), r = await w.app.request('http://127.0.0.1:8787/api/events', { headers: { cookie: inv } })
  const read = r.body!.getReader(); await read.read(); await w.call('/api/admin/people/2', { as: admin, method: 'PATCH', body: { off: true } })
  assert.equal((await read.read()).done, true)
})

