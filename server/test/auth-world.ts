// A fresh Dor with sign-in on, and short ways to call it.
import assert from 'node:assert/strict'
import { createApp, type More } from '../src/app.ts'
import { openDb } from '../src/db.ts'
import { seed } from '../src/seed.ts'

export const PW = 'kite string 42', NEW = 'blue lantern 77'
export function world(more: More = {}) {
  const db = openDb(':memory:'); seed(db); const app = createApp(db, undefined, undefined, more)
  const call = async (path: string, o: { method?: string; body?: unknown; as?: string; head?: Record<string, string>; host?: string } = {}) => {
    const r = await app.request((o.host ?? 'http://127.0.0.1:8787') + path, { method: o.method ?? (o.body ? 'POST' : 'GET'), headers: { 'content-type': 'application/json', ...(o.as ? { cookie: o.as } : {}), ...o.head }, body: o.body ? JSON.stringify(o.body) : undefined })
    const set = r.headers.get('set-cookie') ?? ''
    return { status: r.status, cookie: set.split(';')[0], set, json: await r.clone().json().catch(() => null) as any }
  }
  const setup = async () => (await call('/api/setup', { body: { name: 'Asha', password: PW } })).cookie
  /** Adds a person and lets them choose their own password. */
  const add = async (admin: string, name: string, role: string) => {
    assert.equal((await call('/api/admin/people', { as: admin, body: { name, role, password: PW } })).status, 201)
    const c = (await call('/api/signin', { body: { name, password: PW } })).cookie
    assert.equal((await call('/api/cases', { as: c })).status, 403) // Nothing works with a password someone else knows.
    assert.equal((await call('/api/password', { as: c, body: { old: PW, password: NEW } })).status, 200); return c
  }
  return { db, app, call, setup, add }
}

