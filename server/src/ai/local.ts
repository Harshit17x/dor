// Runs our own model as a local process. It starts when first needed and stops after a quiet spell, to give the memory back.
import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { resolve } from 'node:path'
import type { Prompt } from './prompt.ts'

export interface Brain { ready(): boolean; note(): string; ask(p: Prompt, temp?: number): Promise<string>; close(): void }

const PYTHON = 'training/.venv/bin/python', ADAPTER = process.env.DOR_ADAPTER ?? 'training/adapters/dor', IDLE = 5 * 60_000, LIMIT = 90_000
/** A brain in another process on this computer, reached with a shared password. See bridge.ts. */
export function remoteBrain(url: string, key: string): Brain {
  let up = false; const head = { authorization: `Bearer ${key}`, 'content-type': 'application/json' }
  const look = async () => { up = await fetch(`${url}/ready`, { headers: head, signal: AbortSignal.timeout(3000) }).then(async r => r.ok && (await r.json() as { ready: boolean }).ready, () => false) }
  void look(); const t = setInterval(look, 10_000); t.unref()
  return {
    ready: () => up, close: () => clearInterval(t), note: () => up ? 'Our own trained model writes the replies. It runs on this computer.' : 'The AI model cannot be reached, so it is not replying.',
    async ask(p, temp = 0) {
      const r = await fetch(`${url}/ask`, { method: 'POST', headers: head, body: JSON.stringify({ prompt: p, temp }), signal: AbortSignal.timeout(LIMIT + 5000) }).catch(e => { up = false; throw e })
      const j = await r.json() as { text?: string; error?: string }; if (!r.ok) throw new Error(j.error ?? 'The AI model failed.')
      return j.text ?? ''
    },
  }
}
export function localBrain(): Brain {
  let child: ChildProcess | null = null, up: Promise<void> | null = null, idle: NodeJS.Timeout | undefined, n = 0, failed = ''
  const waiting = new Map<number, { ok: (t: string) => void; no: (e: Error) => void }>()
  /** The trained part names the base model it belongs to, so both must be here. */
  const installed = () => {
    if (![PYTHON, `${ADAPTER}/adapters.safetensors`, `${ADAPTER}/adapter_config.json`].every(f => existsSync(f))) return false
    const base = (JSON.parse(readFileSync(`${ADAPTER}/adapter_config.json`, 'utf8')) as { base?: string }).base ?? 'base'
    return existsSync(`training/models/${base}/model.safetensors`)
  }
  function close() {
    clearTimeout(idle); const c = child; child = null; up = null; c?.kill()
    for (const w of waiting.values()) w.no(new Error('The AI model stopped.')); waiting.clear()
  }
  function start() {
    return up ??= new Promise<void>((ok, no) => {
      const c = child = spawn(resolve(PYTHON), ['training/model.py', 'serve', resolve(ADAPTER)], { stdio: ['pipe', 'pipe', 'pipe'] })
      let last = ''
      c.stderr!.on('data', d => { last = String(d).trim().split('\n').at(-1) ?? '' })
      c.stdin!.on('error', () => {}) // The exit handler below reports it.
      c.on('error', e => { failed = e.message; no(e) })
      c.on('exit', () => { no(new Error(last || 'The AI model did not start.')); if (child === c) { failed = last; close() } })
      createInterface({ input: c.stdout! }).on('line', l => {
        const m = JSON.parse(l) as { ready?: boolean; id: number; text?: string; error?: string }
        if (m.ready) { failed = ''; return ok() }
        const w = waiting.get(m.id); waiting.delete(m.id)
        if (m.error) w?.no(new Error(m.error)); else w?.ok(m.text ?? '')
      })
    })
  }
  return {
    ready: installed, close,
    note: () => !installed() ? 'The AI model is not installed on this computer, so it is not replying.' : failed ? `The AI model stopped: ${failed}` : 'Our own trained model writes the replies. It runs on this computer.',
    async ask(p, temp = 0) {
      if (!installed()) throw new Error('The AI model is not installed.')
      clearTimeout(idle); await start()
      const id = ++n
      const text = await new Promise<string>((ok, no) => {
        const t = setTimeout(() => { waiting.delete(id); no(new Error('The AI model took too long.')); close() }, LIMIT)
        waiting.set(id, { ok: x => { clearTimeout(t); ok(x) }, no: e => { clearTimeout(t); no(e) } })
        child!.stdin!.write(JSON.stringify({ id, prompt: p, temp }) + '\n')
      })
      clearTimeout(idle); if (!waiting.size) { idle = setTimeout(close, IDLE); idle.unref() }
      return text
    },
  }
}
