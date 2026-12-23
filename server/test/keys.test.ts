import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createApp } from '../src/app.ts'
import { openDb } from '../src/db.ts'
import type { Connectors } from '../src/deliver.ts'
import { platformBlock } from '../src/deliver.ts'
import { outside } from '../src/outside.ts'
import { platforms } from '../src/platforms.ts'
import { seed } from '../src/seed.ts'
import * as s from '../src/store.ts'
import { vault } from '../src/vault.ts'


const TOKEN = '123456:FAKE-token'
function keys() {
  const dir = mkdtempSync(join(tmpdir(), 'dor-keys-')), file = join(dir, 'data/keys.enc'), keyFile = join(dir, 'home/key'), db = openDb(':memory:'), live: Connectors = new Map(); seed(db)
  const fetcher = (async () => { await new Promise(r => setTimeout(r, 5)); return Response.json({ ok: true, result: { id: 1, is_bot: true, username: 'dor_test_bot' } }) }) as unknown as typeof fetch
  const link = platforms(db, live, () => {}, () => {}, fetcher), safe = vault(file, keyFile), make = (env = {}) => outside(db, link, safe, env)
  return { dir, file, keyFile, db, live, link, make }
}
test('platform keys are stored encrypted, start the platform at once, and are never shown again', async () => {
  const w = keys(), o = w.make(); o.start(); assert.equal(w.live.has('telegram'), false)
  const app = createApp(w.db, undefined, w.live, { outside: () => o, as: { id: 1, name: 'Asha', role: 'admin', temp: false, off: false, at: '' } })
  const r = await app.request('/api/admin/keys/telegram', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ TELEGRAM_BOT_TOKEN: TOKEN }) }), said = await r.text()
  assert.equal(r.status, 200); assert.ok(w.live.has('telegram')); assert.equal(o.info().platforms[0].from, 'saved')
  for (const t of [said, readFileSync(w.file, 'utf8'), JSON.stringify(s.listAudit(w.db)), JSON.stringify(o.info())]) assert.ok(!t.includes(TOKEN))
  assert.equal(statSync(w.keyFile).mode & 0o777, 0o600); assert.equal(statSync(w.file).mode & 0o777, 0o600)
  assert.equal(vault(w.file, w.keyFile).read().telegram!.TELEGRAM_BOT_TOKEN, TOKEN)
  o.remove('telegram', 'Asha'); assert.equal(w.live.has('telegram'), false); w.link.close()
})
test('keys that were changed, or whose key file is gone, are reported and can be replaced', () => {
  const w = keys(), o = w.make(); o.save('x', { X_USER_TOKEN: 'abc' }, 'Asha'); w.link.close()
  const b = JSON.parse(readFileSync(w.file, 'utf8')); writeFileSync(w.file, JSON.stringify({ ...b, data: Buffer.from('other').toString('base64') }))
  assert.match(o.info().problem, /cannot be read/); assert.throws(() => o.save('x', { X_USER_TOKEN: 'abc' }, 'Asha'), /cannot be read/)
  o.remove('x', 'Asha'); assert.equal(o.info().problem, ''); assert.ok(existsSync(w.file + '.unreadable'))
  assert.throws(() => o.save('x', { X_USER_TOKEN: 'a b' }, 'Asha'), /no spaces/); assert.throws(() => o.save('x', { PATH: 'a' }, 'Asha'), /no such key/)
})
test('switching live platforms off stops them and blocks every reply', async () => {
  const w = keys(), o = w.make({ TELEGRAM_BOT_TOKEN: TOKEN }); o.start(); assert.ok(w.live.has('telegram')); assert.equal(o.info().platforms[0].from, 'env')
  const id = s.getCase(w.db, s.createCase(w.db, { ref: 'L1', title: 'L', category: 'loan', background: '', priorRefs: '', isTest: false, accounts: [{ platform: 'telegram', handle: '@a' }], scope: { objective: 'x', maxReplies: 5, expiresAt: new Date(Date.now() + 1e7).toISOString(), topics: [] } }, 'Asha')).conversations[0].id
  o.turn('live', false, 'Asha'); assert.equal(w.live.has('telegram'), false); assert.match(platformBlock(w.db, id, w.live)!, /switched this off/)
  o.turn('live', true, 'Asha'); assert.ok(w.live.has('telegram')); assert.equal(s.listAudit(w.db)[0].action, 'switch.on'); w.link.close()
})
