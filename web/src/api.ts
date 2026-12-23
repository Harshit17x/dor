import { useCallback, useEffect, useRef, useState } from 'react'

export async function api<T>(path: string, init?: { method: string; body?: unknown }): Promise<T> {
  let res: Response
  try {
    res = await fetch('/api' + path, init && { method: init.method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(init.body ?? {}) })
  } catch { throw new Error('Cannot reach the Dor server. Check that it is running.') }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error ?? 'Cannot reach the Dor server. Check that it is running.')
  return data as T
}

const listeners = new Set<() => void>()
let source: EventSource | null = null
function connect() {
  if (source || document.hidden || !listeners.size) return
  source = new EventSource('/api/events')
  // "ready" also fires after a reconnect, so anything missed while away is fetched again.
  for (const e of ['change', 'ready']) source.addEventListener(e, () => listeners.forEach(l => l()))
}
// Browsers allow six connections per site, so only the page being looked at holds one. It catches up on return.
const release = () => { source?.close(); source = null }
addEventListener('pagehide', release)
addEventListener('pageshow', connect)
document.addEventListener('visibilitychange', () => document.hidden ? release() : connect())
function subscribe(fn: () => void) {
  listeners.add(fn); connect()
  return () => { listeners.delete(fn) }
}

export function useData<T>(path: string) {
  const [state, set] = useState<{ path: string; data: T | null; error: string | null }>({ path, data: null, error: null })
  const latest = useRef(0)
  const load = useCallback(() => {
    const n = ++latest.current
    api<T>(path).then(
      data => { if (n === latest.current) set({ path, data, error: null }) },
      e => { if (n === latest.current) set(s => ({ path, data: s.path === path ? s.data : null, error: e.message })) })
  }, [path])
  useEffect(() => { load(); return subscribe(load) }, [load])
  return state.path === path ? { ...state, reload: load } : { data: null, error: null, reload: load }
}
