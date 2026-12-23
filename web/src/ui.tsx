import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { ConversationStatus, FraudSuggestion, Message, Platform } from '../../shared/types.ts'
import { CATEGORY, PLATFORM, STATUS } from './labels.ts'
import { Icon } from './icons.tsx'
import { ease, still } from './motion.ts'

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="empty"><h2>{title}</h2>{children}</div>
export const Loading = () => <div className="loading" role="status"><i /><i /><i /><span className="sr">Loading</span></div>
export const Problem = ({ text }: { text: string }) => <p className="problem" role="alert">{text}</p>
export const Status = ({ s }: { s: ConversationStatus }) => <span className={`status ${s}`}><i />{STATUS[s]}</span>
export const On = ({ p }: { p: Platform }) => <span className="on"><Icon name={p} size={15} />{PLATFORM[p]}</span>
export const TestTag = () => <span className="test-tag">Test data</span>

/** Original words with the found part marked. */
export function Quote({ text, start, end, className = '' }: { text: string; start: number; end: number; className?: string }) {
  return <q className={className}>{text.slice(0, start)}<mark>{text.slice(start, end)}</mark>{text.slice(end)}</q>
}

/** Runs an action once at a time and keeps its error to show beside the control. */
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lock = useRef(false)
  const act = async (fn: () => Promise<unknown>) => {
    if (lock.current) return false
    lock.current = true; setBusy(true); setError(null)
    try { await fn(); return true } catch (e) { setError((e as Error).message); return false } finally { lock.current = false; setBusy(false) }
  }
  return { busy, error, act }
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close() }, [])
  return <dialog ref={ref} onCancel={e => { e.preventDefault(); onClose() }} onClick={e => { if (e.target === ref.current) onClose() }} aria-label={title}><div className="dialog-body"><h2>{title}</h2>{children}</div></dialog>
}

export function Pattern({ list, messages, onPick }: { list: FraudSuggestion[]; messages?: Message[]; onPick?: (id: number) => void }) {
  if (!list.length) return <p className="quiet">No signs of fraud in the messages so far.</p>
  const main = list.find(l => l.category !== 'other')
  return (
    <div className="pattern">
      <p>{main ? <>Looks like <strong>{CATEGORY[main.category].toLowerCase()}</strong>. This is a suggestion for you to check.</> : 'Only general pressure tactics so far.'}</p>
      <ul>{list.map(s => (
        <li key={s.category}>
          <div className="pattern-row"><span>{CATEGORY[s.category]}</span><span>{s.signals.length}</span></div>
          <div className="bar"><i style={{ width: `${s.share * 100}%` }} className={s === main ? 'main' : ''} /></div>
          {[...new Map(s.signals.map(x => [x.label, x])).values()].map(x => {
            const m = messages?.find(k => k.id === x.messageId)
            return <button key={x.id} className="reason" disabled={!onPick} onClick={() => onPick?.(x.messageId)}>{x.label}{m && <em>“{m.text.slice(x.start, x.end)}”</em>}</button>
          })}
        </li>))}
      </ul>
    </div>
  )
}

/** Counts up to a number the first time it appears. */
export function Count({ to }: { to: number }) {
  const [n, set] = useState(still() ? to : 0)
  const from = useRef(n)
  useEffect(() => {
    if (still()) return set(to)
    let id = 0; const a = from.current, t0 = performance.now()
    const step = (t: number) => { const v = Math.round(a + (to - a) * ease((t - t0) / 900)); from.current = v; set(v); if (v !== to) id = requestAnimationFrame(step) }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [to])
  return <span aria-label={String(to)}>{n}</span>
}
