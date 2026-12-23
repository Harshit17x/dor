import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chrome } from '../src/browser.ts'
import { chainHash, openDb } from '../src/db.ts'
import { csv, xlsx, zip } from '../src/files.ts'
import { followUps, gather, makeExport, readExport, reportHtml } from '../src/report.ts'
import * as s from '../src/store.ts'
import { seed } from '../src/seed.ts'

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex'), skip = chrome() ? false : 'Google Chrome is not installed'
const world = () => { const db = openDb(':memory:'); seed(db); const dir = mkdtempSync(join(tmpdir(), 'dor-test-')); return { db, dir, id: s.listCases(db).find(c => c.ref === 'TEST-2026-041')!.id } }
const unpack = (b: Buffer) => { const d = mkdtempSync(join(tmpdir(), 'dor-zip-')); writeFileSync(join(d, 'a.zip'), b); execFileSync('unzip', ['-q', 'a.zip'], { cwd: d }); return d }

test('the full pack holds originals apart from analysis, and every listed fingerprint is right', { skip }, async () => {
  const { db, dir, id } = world(), n = await makeExport(db, id, 'bundle', 'tester', { exports: dir, photos: null }), f = readExport(db, n, dir), e = s.getExport(db, n)
  assert.equal(e.sha256, sha(f.data)); const d = unpack(f.data)
  assert.deepEqual(readdirSync(d).sort(), ['1-original', '2-analysis', '3-log', 'README.txt', 'SHA256SUMS.txt', 'a.zip'])
  const { readFileSync } = await import('node:fs'), sums = readFileSync(join(d, 'SHA256SUMS.txt'), 'utf8').trim().split('\n').map(l => l.split('  ')); assert.ok(sums.length >= 11)
  for (const [h, name] of sums) assert.equal(h, sha(readFileSync(join(d, name))), name)
  assert.ok(readFileSync(join(d, '2-analysis/report.pdf')).subarray(0, 5).toString() === '%PDF-')
  // The original messages can be checked by anyone, using only the file and the rule in README.txt.
  const o = JSON.parse(readFileSync(join(d, '1-original/messages.json'), 'utf8')) as { conversations: { messages: Record<string, unknown>[] }[] }
  for (const c of o.conversations) for (const m of c.messages) assert.equal(m.hash, chainHash(m.prevHash as string, [m.conversationId, m.seq, m.author, m.text, m.platformMessageId, m.sentAt, m.delivery]))
  assert.equal(s.listAudit(db)[0].action, 'export.created')
})
test('a file changed after it was made is refused', async () => {
  const { db, dir, id } = world(), n = await makeExport(db, id, 'csv', 'tester', { exports: dir, photos: null }); readExport(db, n, dir)
  writeFileSync(join(dir, s.getExport(db, n).sha256), 'changed'); assert.throws(() => readExport(db, n, dir), /changed after/)
})
test('the report escapes what suspects write, marks test data and gives sources', async () => {
  const { db, id } = world(), c = s.getCase(db, id).conversations[0].id
  s.recordMessage(db, c, { author: 'suspect', text: '<script>alert(1)</script> pay to evil.one@testupi', delivery: 'received' }); s.addRemark(db, id, 'Call <b>the bank</b>', 'asha')
  const h = await reportHtml(gather(db, id), 'tester', new Date().toISOString(), null)
  assert.ok(!h.includes('<script>') && h.includes('&lt;script&gt;')); assert.ok(h.includes('Test data. Every person') && h.includes('It does not show that one person runs them') && h.includes('Call &lt;b&gt;'))
  assert.match(h, /M\d+, @fastgain_desk: <q>[^<]*<mark>rk\.trade@testupi<\/mark>/); assert.ok(!h.includes('[object'))
})
test('next steps come from the record, and rejected details are left out', () => {
  const { db, id } = world(), all = followUps(gather(db, id)).join('\n'); assert.match(all, /payment providers who holds: rk\.trade@testupi/); assert.match(all, /different answers/)
  for (const d of gather(db, id).chats) for (const f of d.findings) if (f.kind === 'upi') s.reviewFinding(db, f.id, { verification: 'rejected' }, 't')
  assert.ok(!followUps(gather(db, id)).join('\n').includes('rk.trade@testupi'))
})
test('remarks cannot be changed or removed', () => { const { db, id } = world(); s.addRemark(db, id, 'note', 'asha'); assert.throws(() => db.exec("UPDATE remarks SET text = 'x'")); assert.throws(() => db.exec('DELETE FROM remarks')) })
test('spreadsheet files are valid and nothing in them can run as a formula', () => {
  const t = { name: 'A & B', head: ['x', 'y'], rows: [['=1+1', 5], ['+44 77', null], ['हिंदी "q", <b>\nline\u0001', -3]] as (string | number | null)[][] }
  const c = csv(t).toString(); assert.ok(c.includes("\r\n'=1+1,5\r\n'+44 77,\r\n")); assert.ok(c.includes('"हिंदी ""q"", <b>\nline'))
  const d = unpack(xlsx([t])), sheet = execFileSync('cat', [join(d, 'xl/worksheets/sheet1.xml')]).toString()
  assert.ok(sheet.includes('t="inlineStr"') && !sheet.includes('<f>') && sheet.includes('&lt;b&gt;') && !sheet.includes('\u0001'))
  assert.equal(execFileSync('cat', [join(unpack(zip([{ name: 'name.txt', data: Buffer.from('ok') }])), 'name.txt')]).toString(), 'ok')
})
