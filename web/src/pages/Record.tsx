import { useState } from 'react'
import type { AuditEntry } from '../../../shared/types.ts'
import { api, useData } from '../api.ts'
import { fmtFull } from '../labels.ts'
import { Icon } from '../icons.tsx'
import { Loading, Problem, useAction } from '../ui.tsx'

const SAID: Record<string, string> = { 'case.created': 'Case created', 'conversation.approve': 'Conversation approved', 'conversation.pause': 'Conversation paused', 'conversation.resume': 'Conversation resumed', 'conversation.takeover': 'Taken over by investigator', 'conversation.release': 'Handed back to AI', 'conversation.stop': 'Conversation stopped', 'scope.authorized': 'New scope authorized', 'message.received': 'Message received', 'message.sent': 'Message sent', 'finding.recorded': 'Finding recorded', 'finding.accepted': 'Finding accepted', 'finding.rejected': 'Finding rejected', 'finding.pending': 'Finding reopened', 'finding.corrected': 'Finding corrected', 'match.suggested': 'Match suggested', 'match.accepted': 'Match accepted', 'match.rejected': 'Match rejected', 'match.pending': 'Match reopened' }
interface Check { ok: boolean; messages: number; audit: number; brokenAt: string | null }
export function RecordPage() {
  const { data, error } = useData<AuditEntry[]>('/audit')
  const [r, setR] = useState<Check | null>(null)
  const { busy, error: failed, act } = useAction()
  if (!data) return error ? <Problem text={error} /> : <Loading />
  return (
    <>
      <header className="page-head"><div><h1>An unbroken thread</h1><p>Every action by the AI or an investigator. Each entry carries the hash of the one before it, so a change anywhere breaks the chain.</p></div>
        <button className="btn primary" disabled={busy} onClick={() => { setR(null); void act(async () => setR(await api<Check>('/audit/verify'))) }}><Icon name="shield" />Check the record</button></header>
      {failed && <Problem text={failed} />}
      {r && <p className={`verdict ${r.ok ? 'ok' : 'bad'}`} role="status"><Icon name={r.ok ? 'check' : 'cross'} />{r.ok ? `Intact. ${r.messages} messages and ${r.audit} entries were recomputed and match.` : `The record was changed. The first mismatch is at ${r.brokenAt}.`}</p>}
      <ol className={`chain ${r ? (r.ok ? "sound" : "broken") : ""}`}>{data.map((a, i) => <li key={a.id} style={{ ["--i" as string]: Math.min(i, 40) }}><i /><div><b>{SAID[a.action] ?? a.action}</b><span>{a.target}, by {a.actor}</span></div><time>{fmtFull(a.at)}</time><code title={`SHA-256 ${a.hash}`}>{a.hash.slice(0, 10)}</code></li>)}</ol>
      {data.length >= 200 && <p className="quiet">Showing the latest 200 entries.</p>}
    </>
  )
}
