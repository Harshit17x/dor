import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openDb } from '../src/db.ts'
import { extract, normalizePhone } from '../src/extract.ts'
import * as s from '../src/store.ts'
import { createApp } from '../src/app.ts'
import { TESTER } from './tester.ts'

const scope = { objective: 'Test', maxReplies: 5, expiresAt: '2099-01-01T00:00:00Z', topics: [] }
function setup() {
  const db = openDb(':memory:')
  const mk = (ref: string, platform: any, handle: string) => {
    const id = s.createCase(db, { ref, title: ref, category: 'other', accounts: [{ platform, handle }], scope, isTest: true }, 'tester')
    return s.getCase(db, id).conversations[0].id
  }
  return { db, a: mk('A', 'telegram', '@one'), b: mk('B', 'instagram', '@two') }
}
const say = (db: any, c: number, text: string) => s.recordMessage(db, c, { author: 'suspect', text, delivery: 'received' })
const kinds = (t: string) => extract(t).map(e => [e.kind, e.normalized])

test('extracts each identifier once, at its exact position', () => {
  const t = 'My name is Rohan Mehta, pay rk.trade@testupi or mail rk@fast.example.com, site fastgain.example, WhatsApp +44 7700 900142'
  const r = extract(t)
  assert.deepEqual(r.map(e => e.kind), ['name', 'upi', 'email', 'url', 'phone'])
  for (const e of r) assert.equal(t.slice(e.start, e.end), e.value)
  assert.equal(r[0].basis, 'claim'); assert.equal(r[1].basis, 'observed')
})
test('normalises phone formats to one value and refuses non-phones', () => {
  for (const v of ['+91 98765 43210', '098765 43210', '919876543210', '98765-43210']) assert.equal(normalizePhone(v), '+919876543210')
  assert.equal(normalizePhone('1234567890'), null)
})
test('reads bank details, wallets, links and Hinglish claims', () => {
  assert.deepEqual(kinds('Account no: 000012345678 IFSC TEST0000123'), [['bank', '000012345678'], ['ifsc', 'TEST0000123']])
  assert.deepEqual(kinds('join https://t.me/FastGain now'), [['handle', 't.me/fastgain']])
  assert.deepEqual(kinds('send to 0x' + 'ab12'.repeat(10)), [['wallet', '0x' + 'ab12'.repeat(10)]])
  assert.deepEqual(kinds('Mera naam Vikas hai, Jaipur mein office hai').map(k => k[0]), ['name', 'location'])
})
test('reads a location at the start of a sentence', () => {
  assert.deepEqual(kinds('Dispatch from Jaipur, 2 days'), [['location', 'jaipur']])
})
test('does not turn ordinary text or an order number into an identifier', () => {
  assert.deepEqual(extract('Hello sir, order 123456 is ready. How are you?'), [])
})
test('original messages and audit entries cannot be changed or deleted', () => {
  const { db, a } = setup(); say(db, a, 'hello')
  for (const q of ["UPDATE messages SET text='x'", 'DELETE FROM messages', "UPDATE audit SET actor='x'", 'DELETE FROM audit']) assert.throws(() => db.exec(q), /cannot be/)
})
test('verification detects tampering even when the triggers are removed', () => {
  const { db, a } = setup(); say(db, a, 'one'); const id = say(db, a, 'two'); say(db, a, 'three')
  assert.equal(s.verifyRecords(db).ok, true)
  db.exec('DROP TRIGGER messages_no_update'); db.prepare('UPDATE messages SET text = ? WHERE id = ?').run('changed', id)
  const v = s.verifyRecords(db)
  assert.equal(v.ok, false); assert.equal(v.brokenAt, `message ${id}`)
})
test('a shared UPI ID links two platforms as an exact, undecided match', () => {
  const { db, a, b } = setup()
  say(db, a, 'pay RK.trade@testupi'); say(db, b, 'send to rk.trade@testupi'); say(db, b, 'again rk.trade@testupi')
  const m = s.listMatches(db)
  assert.equal(m.length, 1); assert.equal(m[0].strength, 'exact'); assert.equal(m[0].status, 'pending')
  assert.equal(m[0].a.quote.slice(m[0].a.start, m[0].a.end), 'RK.trade@testupi')
})
test('a reused name with a different provider is only similar', () => {
  const { db, a, b } = setup(); say(db, a, 'pay fastgain@testupi'); say(db, b, 'pay fastgain@demobank')
  assert.equal(s.listMatches(db)[0].strength, 'similar')
})
test('a rejected match is not suggested again', () => {
  const { db, a, b } = setup(); say(db, a, 'pay rk.trade@testupi'); say(db, b, 'pay rk.trade@testupi')
  s.reviewMatch(db, s.listMatches(db)[0].id, 'rejected', 'coincidence', 'tester')
  say(db, b, 'pay rk.trade@testupi')
  assert.deepEqual(s.listMatches(db).map(m => m.status), ['rejected'])
})
test('rejecting or correcting a finding updates undecided matches', () => {
  const { db, a, b } = setup(); say(db, a, 'call +44 7700 900142'); say(db, b, 'call +44 7700 900143')
  assert.equal(s.listMatches(db).length, 0)
  const f = s.getDetail(db, b).findings[0]
  s.reviewFinding(db, f.id, { correctedValue: '+44 7700 900142', verification: 'accepted' }, 'tester')
  assert.equal(s.listMatches(db).length, 1)
  assert.equal(s.getDetail(db, b).findings[0].value, '+44 7700 900143', 'the original value is kept')
  s.reviewFinding(db, f.id, { verification: 'rejected' }, 'tester')
  assert.equal(s.listMatches(db).length, 0)
})
test('conflicting claims are reported', () => {
  const { db, a } = setup(); say(db, a, 'My name is Rohan Mehta'); say(db, a, 'This is Amit Verma')
  assert.equal(s.getDetail(db, a).contradictions[0].findings.length, 2)
})
test('controls follow the approved order', () => {
  const { db, a } = setup()
  assert.throws(() => s.control(db, a, 'pause', 't'), /awaiting approval/)
  for (const x of ['approve', 'pause', 'resume', 'takeover', 'release', 'stop'] as const) s.control(db, a, x, 't')
  assert.equal(s.getConversation(db, a).status, 'completed')
  assert.throws(() => s.control(db, a, 'resume', 't'))
})
test('an expired approval cannot be used', () => {
  const { db, a } = setup(); s.setScope(db, a, { ...scope, expiresAt: '2020-01-01T00:00:00Z' }, 't')
  assert.throws(() => s.control(db, a, 'approve', 't'), /ended/)
})
test('the same platform message is recorded once', () => {
  const { db, a } = setup(); const m = { author: 'suspect', text: 'hi', delivery: 'received', platformMessageId: 'x1' } as const
  assert.equal(s.recordMessage(db, a, m), s.recordMessage(db, a, m)); assert.equal(s.getDetail(db, a).messages.length, 1)
})
test('the API needs takeover before a manual reply, and JSON for writes', async () => {
  const { db, a } = setup(); const app = createApp(db, undefined, undefined, { as: TESTER })
  const post = (p: string, b: unknown, type = 'application/json') => app.request(p, { method: 'POST', headers: { 'content-type': type }, body: JSON.stringify(b) })
  assert.equal((await post(`/api/conversations/${a}/control`, { action: 'approve' }, 'text/plain')).status, 415)
  await post(`/api/conversations/${a}/control`, { action: 'approve' })
  assert.equal((await post(`/api/conversations/${a}/messages`, { text: 'hi' })).status, 409)
  await post(`/api/conversations/${a}/control`, { action: 'takeover' })
  assert.equal((await post(`/api/conversations/${a}/messages`, { text: 'hi' })).status, 201)
  assert.equal((await app.request('/api/conversations/999')).status, 404)
})
test('the API refuses malformed input with a clear 400', async () => {
  const { db, a } = setup(); const app = createApp(db, undefined, undefined, { as: TESTER })
  const send = (p: string, b: unknown, method = 'POST') => app.request(p, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })
  const good = { ref: 'N1', title: 'N', category: 'loan', accounts: [{ platform: 'x', handle: '@a' }], scope }
  for (const b of [null, [], { ...good, category: 'zzz' }, { ...good, accounts: [{ platform: 'fax', handle: '1' }] }, { ...good, accounts: 'x' }, { ...good, ref: 5 }, { ...good, scope: null }, { ...good, scope: { ...scope, maxReplies: 0 } }])
    assert.equal((await send('/api/cases', b)).status, 400, JSON.stringify(b))
  assert.equal((await send('/api/cases', good)).status, 201)
  assert.equal((await send('/api/cases', good)).status, 409)
  say(db, a, 'call +44 7700 900142')
  assert.equal((await send('/api/findings/1', { correctedValue: 7 }, 'PATCH')).status, 400)
  assert.equal((await send(`/api/conversations/${a}/control`, { action: 'explode' })).status, 400)
})
