// Everything that lets Dor talk to the outside world: the platform keys, and a switch for each way out. Only an admin reaches this.
import type { Outside, Platform } from '../../shared/types.ts'
import { tx, type DB } from './db.ts'
import { KEY_NAMES, type Keys, type platforms } from './platforms.ts'
import { audit, isOff, Refused, setSwitch } from './store.ts'
import type { vault } from './vault.ts'

const LIVE = Object.keys(KEY_NAMES) as Platform[]
export function outside(db: DB, link: ReturnType<typeof platforms>, safe: ReturnType<typeof vault>, env: Keys, more: { opened?: () => void; closeWeb?: () => void } = {}) {
  const read = () => { try { return { saved: safe.read(), problem: '' } } catch (e) { if (e instanceof Refused) return { saved: {}, problem: e.message }; throw e } }
  /** Keys entered in Dor win. The .env file is used only for a platform with none. */
  const keysOf = (p: Platform, saved = read().saved): Keys => saved[p] ?? Object.fromEntries(KEY_NAMES[p]!.map(n => [n, env[n]]))
  const open = (p: Platform) => { link.open(p, isOff(db, 'live') ? {} : keysOf(p)); more.opened?.() }
  const known = (p: Platform) => { if (!KEY_NAMES[p]) throw new Refused('This platform does not use keys.', 404) }
  return {
    start() { for (const p of LIVE) open(p) },
    /** Says which keys are present. It never gives a key back. */
    info(): Outside {
      const { saved, problem } = read()
      return { live: !isOff(db, 'live'), web: !isOff(db, 'web'), problem, platforms: LIVE.map(p => { const k = keysOf(p, saved); return { platform: p, from: saved[p] ? 'saved' : KEY_NAMES[p]!.some(n => k[n]?.trim()) ? 'env' : null, keys: KEY_NAMES[p]!.map(name => ({ name, set: !!k[name]?.trim(), optional: name === 'META_APP_SECRET' })) } }) }
    },
    save(p: Platform, given: Record<string, unknown>, by: string) {
      known(p); const all = safe.read(), next = { ...all[p] }
      for (const [n, v] of Object.entries(given)) {
        if (!KEY_NAMES[p]!.includes(n)) throw new Refused('This platform has no such key.', 400)
        if (typeof v !== 'string' || v.length > 4000 || /[^\x21-\x7e]/.test(v.trim())) throw new Refused('A key can only hold letters, numbers and signs, with no spaces.', 400)
        if (v.trim()) next[n] = v.trim() // An empty box keeps what was saved before.
      }
      if (!Object.keys(next).length) throw new Refused('Enter at least one key.', 400)
      safe.write({ ...all, [p]: next }); tx(db, () => audit(db, by, 'keys.saved', p, { names: Object.keys(given).filter(n => String(given[n]).trim()) })); open(p)
    },
    remove(p: Platform, by: string) {
      known(p); let all; try { all = safe.read() } catch { safe.drop(); all = {} }
      const { [p]: _, ...rest } = all; safe.write(rest); tx(db, () => audit(db, by, 'keys.removed', p)); open(p)
    },
    turn(name: 'live' | 'web', on: boolean, by: string) {
      tx(db, () => { setSwitch(db, name, on); audit(db, by, on ? 'switch.on' : 'switch.off', name) })
      if (name === 'live') for (const p of LIVE) open(p); else if (!on) more.closeWeb?.()
    },
  }
}
