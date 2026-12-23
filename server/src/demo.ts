// The copy that visitors see on the first page: made-up cases kept in memory, read-only. It never touches real data.
import { createApp } from './app.ts'
import { openDb } from './db.ts'
import { seed } from './seed.ts'
export function demo() {
  const db = openDb(':memory:'); seed(db)
  return createApp(db, undefined, undefined, { as: { id: 0, name: 'demo', role: 'viewer', temp: false, off: false, at: new Date().toISOString() } })
}
