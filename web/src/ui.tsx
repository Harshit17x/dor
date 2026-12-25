import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { ConversationStatus, FraudSuggestion, Message, Platform } from '../../shared/types.ts'
import { CATEGORY, PLATFORM, say, STATUS } from './labels.ts'
import { Logo } from './Logo.tsx'
import { EN, t } from './lang.tsx'

export const Empty = ({ title, children }: { title: string; children?: ReactNode }) => <div className="empty"><h2>{title}</h2>{children}</div>
export const Loading = () => <div className="loading" role="status"><i /><i /><i /><span className="sr">{t('Loading', 'Load ho raha hai')}</span></div>
export const Problem = ({ text }: { text: string }) => <p className="problem" role="alert">{text}</p>
export const Status = ({ s }: { s: ConversationStatus }) => <span className={`status ${s}`}><i />{STATUS[s]}</span>
export const On = ({ p }: { p: Platform }) => <span className="on"><Logo p={p} size={20} />{PLATFORM[p]}</span>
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
  if (!list.length) return <p className="quiet">{t('No sign of fraud in the messages yet.', 'Abhi tak messages mein fraud ka koi nishaan nahi mila.')}</p>
  const main = list.find(l => l.category !== 'other')
  return (
    <div className="pattern">
      <p>{main ? EN ? <>This looks like <strong>{CATEGORY[main.category]}</strong>. It is only a suggestion, so please check it.</> : <>Ye <strong>{CATEGORY[main.category]}</strong> lag raha hai. Ye sirf suggestion hai, aap check karein.</> : t('So far there is only pressure, with no clear type of fraud.', 'Abhi tak sirf dabaav daalne wali baatein hain.')}</p>
      <ul>{list.map(s => (
        <li key={s.category}>
          <div className="pattern-row"><span>{CATEGORY[s.category]}</span><span>{s.signals.length}</span></div>
          <div className="meter"><i style={{ width: `${s.share * 100}%` }} className={s === main ? 'main' : ''} /></div>
          {[...new Map(s.signals.map(x => [x.label, x])).values()].map(x => {
            const m = messages?.find(k => k.id === x.messageId)
            return <button key={x.id} className="reason" disabled={!onPick} onClick={() => onPick?.(x.messageId)}>{say(x.label)}{m && <em>“{m.text.slice(x.start, x.end)}”</em>}</button>
          })}
        </li>))}
      </ul>
    </div>
  )
}

export function Switch({ on, label, note, disabled, onChange }: { on: boolean; label: string; note: string; disabled?: boolean; onChange: () => void }) {
  return <button className="item" role="switch" aria-checked={on} disabled={disabled} onClick={onChange}><span><b>{label}</b><small>{note}</small></span><i className={`switch ${on ? 'on' : ''}`} /></button>
}
