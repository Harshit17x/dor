// Keeps platform keys encrypted. The key that opens them lives outside the project, so a copy of the data folder is not enough.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Platform } from '../../shared/types.ts'
import { Refused } from './store.ts'

export type Saved = Partial<Record<Platform, Record<string, string>>>
const LABEL = Buffer.from('dor platform keys 1')
export function vault(file: string, keyFile: string) {
  function master(make: boolean): Buffer {
    if (!existsSync(keyFile)) {
      if (!make || existsSync(file)) throw new Refused('The file that opens the saved keys is missing, so they cannot be read. Remove them and enter them again.')
      mkdirSync(dirname(keyFile), { recursive: true, mode: 0o700 }); writeFileSync(keyFile, randomBytes(32).toString('hex') + '\n', { mode: 0o600, flag: 'wx' })
    }
    const k = Buffer.from(readFileSync(keyFile, 'utf8').trim(), 'hex')
    if (k.length !== 32) throw new Refused('The file that opens the saved keys is damaged.')
    return k
  }
  return {
    read(): Saved {
      if (!existsSync(file)) return {}
      const k = master(false)
      try {
        const b = JSON.parse(readFileSync(file, 'utf8')) as { iv: string; tag: string; data: string }
        const d = createDecipheriv('aes-256-gcm', k, Buffer.from(b.iv, 'base64'), { authTagLength: 16 }); d.setAAD(LABEL); d.setAuthTag(Buffer.from(b.tag, 'base64'))
        return JSON.parse(Buffer.concat([d.update(Buffer.from(b.data, 'base64')), d.final()]).toString())
      } catch { throw new Refused('The saved keys were changed or belong to another computer, so they cannot be read. Remove them and enter them again.') }
    },
    write(all: Saved) {
      const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', master(true), iv, { authTagLength: 16 }); c.setAAD(LABEL)
      const data = Buffer.concat([c.update(JSON.stringify(all)), c.final()])
      mkdirSync(dirname(file), { recursive: true }); writeFileSync(file + '.new', JSON.stringify({ iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') }), { mode: 0o600 }); renameSync(file + '.new', file)
    },
    /** For keys that can no longer be opened: sets the file aside, so new ones can be saved. */
    drop() { if (existsSync(file)) renameSync(file, file + '.unreadable') },
  }
}
