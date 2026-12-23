// Writes a sample export from made-up cases, for people who want to see one without running Dor.
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDb } from './db.ts'
import { makeExport } from './report.ts'
import { seed } from './seed.ts'
import * as store from './store.ts'

const db = openDb(':memory:'), dir = mkdtempSync(join(tmpdir(), 'dor-sample-')), OUT = 'sample'
seed(db); mkdirSync(OUT, { recursive: true })
const id = store.listCases(db).find(c => c.ref === 'TEST-2026-041')!.id
store.addRemark(db, id, 'Both accounts give the same UPI ID. Ask the payment provider before drawing any conclusion.', 'sample investigator')
for (const [kind, name] of [['bundle', 'evidence-pack.zip'], ['pdf', 'report.pdf'], ['xlsx', 'tables.xlsx'], ['csv', 'identifiers.csv']] as const) {
  const e = store.getExport(db, await makeExport(db, id, kind, 'sample investigator', { exports: dir, photos: null }))
  copyFileSync(join(dir, e.sha256), join(OUT, name)); console.log(`${OUT}/${name}  ${e.sha256}`)
}
rmSync(dir, { recursive: true })
