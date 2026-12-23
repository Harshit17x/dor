// Who may sign in, and what each person may do.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type { Role, User } from '../../shared/types.ts'
import { tx, type DB } from './db.ts'
import { audit, Refused } from './store.ts'

const COST = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, HOURS = 12, TRIES = 5
export const ROLES: Role[] = ['admin', 'investigator', 'viewer']
/** Names the system itself uses in the activity log. A person with one of these could hide behind it. */
const TAKEN = new Set(['ai', 'browser', 'correlation', 'extraction', 'guard', 'investigator', 'matching', 'platform', 'system', 'test setup', 'dor', 'demo'])
type Row = { id: number; name: string; role: Role; pass: string; temp: number; off: number; at: string }
const row = (db: DB, where: string, v: string | number) => db.prepare(`SELECT * FROM users WHERE ${where}`).get(v) as Row | undefined
const user = (r: Row): User => ({ id: r.id, name: r.name, role: r.role, temp: !!r.temp, off: !!r.off, at: r.at })
const sha = (s: string) => createHash('sha256').update(s).digest('hex'), key = (name: string) => name.normalize('NFKC').trim().toLowerCase()

// One at a time: each check uses 32 MB on purpose, so many at once could slow the computer down.
let line: Promise<unknown> = Promise.resolve()
const derive = (pw: string, salt: Buffer): Promise<Buffer> => { const r = line.then(() => new Promise<Buffer>((ok, no) => scrypt(pw.normalize('NFKC'), salt, 32, COST, (e, k) => e ? no(e) : ok(k)))); line = r.catch(() => {}); return r }
const hash = async (pw: string) => { const salt = randomBytes(16); return `scrypt1$${salt.toString('base64')}$${(await derive(pw, salt)).toString('base64')}` }
async function same(pw: string, stored: string) { const [, salt, k] = stored.split('$'); return timingSafeEqual(await derive(pw, Buffer.from(salt, 'base64')), Buffer.from(k, 'base64')) }
const NOBODY = `scrypt1$${randomBytes(16).toString('base64')}$${randomBytes(32).toString('base64')}`

function readName(v: string) {
  const n = v.normalize('NFKC').trim()
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._-]{1,39}$/u.test(n)) throw new Refused('The name must be 2 to 40 letters or numbers.', 400)
  if (TAKEN.has(key(n))) throw new Refused('This name is used by the system. Choose another.', 400)
  return n
}
function readPassword(v: string, name: string) {
  if (v.length < 10) throw new Refused('The password must have at least 10 characters.', 400)
  if (v.length > 200) throw new Refused('The password is too long.', 400)
  if (key(v).includes(key(name)) || new Set(v).size < 5) throw new Refused('This password is too easy to guess.', 400)
  return v
}

export function accounts(db: DB, now = Date.now) {
  const wrong = new Map<string, { n: number; until: number }>()
  const end = (userId: number, but = '') => db.prepare('DELETE FROM sessions WHERE user_id = ? AND token <> ?').run(userId, but && sha(but))
  const begin = (userId: number) => {
    const token = randomBytes(32).toString('base64url')
    db.prepare('DELETE FROM sessions WHERE until < ?').run(now())
    db.prepare('INSERT INTO sessions (token, user_id, until) VALUES (?,?,?)').run(sha(token), userId, now() + HOURS * 3600_000)
    return token
  }
  const admins = () => (db.prepare("SELECT count(*) n FROM users WHERE role = 'admin' AND off = 0").get() as { n: number }).n
  /** Counts a try before checking it, so many at once cannot slip past the limit. */
  function attempt(name: string) {
    const k = key(name), w = wrong.get(k) ?? { n: 0, until: 0 }
    if (w.until > now()) throw new Refused(`Too many wrong tries. Wait ${Math.ceil((w.until - now()) / 60_000)} min and try again.`, 429)
    w.n++; if (w.n >= TRIES) w.until = now() + Math.min(15, 2 ** (w.n - TRIES)) * 60_000
    wrong.delete(k); wrong.set(k, w); if (wrong.size > 1000) wrong.delete(wrong.keys().next().value!)
    return () => { wrong.delete(k) }
  }
  function insert(name: string, role: Role, pass: string, temp: boolean): User {
    if (row(db, 'key = ?', key(name))) throw new Refused('Someone already has this name.')
    return user(row(db, 'id = ?', Number(db.prepare('INSERT INTO users (name, key, role, pass, temp, at) VALUES (?,?,?,?,?,?)').run(name, key(name), role, pass, Number(temp), new Date(now()).toISOString()).lastInsertRowid))!)
  }
  return {
    empty: () => !db.prepare('SELECT 1 FROM users').get(),
    /** The person behind a session, or null once it ended, expired, or the person was switched off. */
    who(token: string | undefined): User | null {
      if (!token) return null
      const r = db.prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.until > ? AND u.off = 0').get(sha(token), now()) as Row | undefined
      return r ? user(r) : null
    },
    async setup(name: string, password: string) {
      const n = readName(name), p = await hash(readPassword(password, n))
      return tx(db, () => {
        if (!this.empty()) throw new Refused('Dor is already set up. Sign in instead.')
        const u = insert(n, 'admin', p, false); audit(db, u.name, 'user.added', `user ${u.name}`, { role: 'admin', first: true }); return begin(u.id)
      })
    },
    async signIn(name: string, password: string) {
      const clear = attempt(name), r = row(db, 'key = ?', key(name)), ok = await same(password.slice(0, 200), r?.pass ?? NOBODY)
      if (!r || !ok || r.off) { if (r) tx(db, () => audit(db, 'system', 'signin.failed', `user ${r.name}`)); throw new Refused('The name or password is wrong.', 401) }
      clear(); return tx(db, () => { audit(db, r.name, 'signin', `user ${r.name}`); return begin(r.id) })
    },
    signOut(token: string, u: User) { db.prepare('DELETE FROM sessions WHERE token = ?').run(sha(token)); tx(db, () => audit(db, u.name, 'signout', `user ${u.name}`)) },
    /** Ends every other session of this person. */
    async password(u: User, old: string, next: string, token: string) {
      const clear = attempt(u.name)
      if (!await same(old.slice(0, 200), row(db, 'id = ?', u.id)!.pass)) throw new Refused('The current password is wrong.', 400)
      clear(); if (next === old) throw new Refused('Choose a different password.', 400)
      const p = await hash(readPassword(next, u.name))
      tx(db, () => { db.prepare('UPDATE users SET pass = ?, temp = 0 WHERE id = ?').run(p, u.id); end(u.id, token); audit(db, u.name, 'password.changed', `user ${u.name}`) })
    },
    list: () => (db.prepare('SELECT * FROM users ORDER BY id').all() as unknown as Row[]).map(user),
    /** The admin sets a first password. The person must replace it, so that only they can act under their name. */
    async add(name: string, role: Role, password: string, by: User) {
      const n = readName(name), p = await hash(readPassword(password, n))
      return tx(db, () => { const u = insert(n, role, p, true); audit(db, by.name, 'user.added', `user ${u.name}`, { role }); return u })
    },
    async change(id: number, c: { role?: Role; off?: boolean; password?: string }, by: User) {
      const r = row(db, 'id = ?', id); if (!r) throw new Refused('This person does not exist.', 404)
      if (id === by.id) throw new Refused('You cannot change your own access. Ask another admin.')
      const p = c.password === undefined ? r.pass : await hash(readPassword(c.password, r.name)), role = c.role ?? r.role, off = c.off ?? !!r.off
      tx(db, () => {
        db.prepare('UPDATE users SET role = ?, off = ?, pass = ?, temp = ? WHERE id = ?').run(role, Number(off), p, c.password === undefined ? r.temp : 1, id)
        if (!admins()) throw new Refused('Dor needs at least one admin.')
        end(id); audit(db, by.name, 'user.changed', `user ${r.name}`, { role, off, password: c.password !== undefined })
      })
    },
  }
}

/** Dor opens without sign-in on this computer. DOR_LOGIN=on asks for it, and so does anything that lets other computers in. */
export function withoutLogin(env: Record<string, string | undefined>, host: string): User | undefined {
  const ask = env.DOR_ORIGIN ? true : env.DOR_LOGIN ? env.DOR_LOGIN !== 'off' : host !== '127.0.0.1'
  return ask ? undefined : { id: 0, name: 'Investigator', role: 'admin', temp: false, off: false, at: '' }
}
