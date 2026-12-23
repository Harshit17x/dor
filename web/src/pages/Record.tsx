import { useState } from 'react'
import type { AuditEntry } from '../../../shared/types.ts'
import { api, useData } from '../api.ts'
import { fmtFull } from '../labels.ts'
import { Icon } from '../icons.tsx'
import { Loading, Problem, useAction } from '../ui.tsx'

const SAID: Record<string, string> = { 'case.created': 'Case created', 'conversation.approve': 'Chat approved', 'conversation.pause': 'Chat paused', 'conversation.resume': 'Chat resumed', 'conversation.takeover': 'Taken over by investigator', 'conversation.release': 'Handed back to AI', 'conversation.stop': 'Chat stopped', 'scope.authorized': 'New limits approved', 'message.received': 'Message received', 'message.sent': 'Message sent', 'finding.recorded': 'Detail recorded', 'finding.accepted': 'Detail accepted', 'finding.rejected': 'Detail rejected', 'finding.pending': 'Detail reopened', 'finding.corrected': 'Detail corrected', 'match.suggested': 'Possible link found', 'match.accepted': 'Accounts linked', 'match.rejected': 'Marked not related', 'match.pending': 'Link reopened', 'reply.held': 'AI reply held back', 'message.attempted': 'Sending started', 'message.ignored': 'Message from an unlisted account ignored', 'message.unsent': 'Suspect took a message back', 'account.recognised': 'Account recognised by its first message' }
const WHO: Record<string, string> = { extraction: 'found automatically', matching: 'found automatically', correlation: 'found automatically', platform: 'from the suspect', ai: 'by the AI', guard: 'by the safety guard', investigator: 'by you', 'test setup': 'test setup' }
interface Check { ok: boolean; messages: number; audit: number; brokenAt: string | null }
export function RecordPage() {
  const { data, error } = useData<AuditEntry[]>('/audit')
  const [r, setR] = useState<Check | null>(null)
  const { busy, error: failed, act } = useAction()
  if (!data) return error ? <Problem text={error} /> : <Loading />
  return (
    <>
      <header className="page-head"><div><h1>Activity log</h1><p>Everything the AI or an investigator did, newest first. If anyone changes an old entry, the check will show it.</p></div>
        <button className="btn primary" disabled={busy} onClick={() => { setR(null); void act(async () => setR(await api<Check>('/audit/verify'))) }}><Icon name="shield" />Check for changes</button></header>
      {failed && <Problem text={failed} />}
      {r && <p className={`verdict ${r.ok ? 'ok' : 'bad'}`} role="status"><Icon name={r.ok ? 'check' : 'cross'} />{r.ok ? `Nothing was changed. ${r.messages} messages and ${r.audit} log entries were checked.` : `The record was changed. The first mismatch is at ${r.brokenAt}.`}</p>}
      <ol className={`chain ${r ? (r.ok ? "sound" : "broken") : ""}`}>{data.map((a, i) => <li key={a.id} style={{ ["--i" as string]: Math.min(i, 40) }}><i /><div><b>{SAID[a.action] ?? a.action}</b><span>{a.target.replace('finding', 'detail').replace('conversation', 'chat').replace('match', 'link')}, {WHO[a.actor] ?? `by ${a.actor}`}</span></div><time>{fmtFull(a.at)}</time><code title={`SHA-256 ${a.hash}`}>{a.hash.slice(0, 10)}</code></li>)}</ol>
      {data.length >= 200 && <p className="quiet">Showing the latest 200 entries.</p>}
    </>
  )
}
