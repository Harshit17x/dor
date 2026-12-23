import { useState } from 'react'
import type { AuditEntry } from '../../../shared/types.ts'
import { api, useData } from '../api.ts'
import { fmtFull } from '../labels.ts'
import { Icon } from '../icons.tsx'
import { Loading, Problem, useAction } from '../ui.tsx'

const SAID: Record<string, string> = { 'case.created': 'Case bana', 'conversation.approve': 'Chat approve hui', 'conversation.pause': 'Chat roki gayi', 'conversation.resume': 'Chat phir chalu hui', 'conversation.takeover': 'Investigator ne chat sambhali', 'conversation.release': 'Chat wapas AI ko di', 'conversation.stop': 'Chat band hui', 'scope.authorized': 'Nayi limits approve hui', 'message.received': 'Message aaya', 'message.sent': 'Message gaya', 'finding.recorded': 'Detail save hui', 'finding.accepted': 'Detail sahi bataya', 'finding.rejected': 'Detail galat bataya', 'finding.pending': 'Detail phir se kholi', 'finding.corrected': 'Detail theek ki', 'match.suggested': 'Shayad jude hue accounts mile', 'match.accepted': 'Accounts jode gaye', 'match.rejected': 'Accounts alag bataye', 'match.pending': 'Faisla wapas liya', 'reply.held': 'AI reply roka gaya', 'message.attempted': 'Bhejna shuru hua', 'message.ignored': 'List se bahar ke account ka message chhoda', 'website.opened': 'Website ka page khola', 'website.found': 'Website par likhne ki jagah mili', 'website.wrote': 'Website par message likha', 'website.answered': 'Website par jawab mila', 'website.stopped': 'Website par kaam roka', 'website.closed': 'Browser band hua', 'export.created': 'Report ya file bani', 'export.downloaded': 'File download hui', 'remark.added': 'Remark joda', 'user.added': 'Naya insaan joda', 'user.changed': 'Kisi ka access badla', signin: 'Sign in kiya', signout: 'Sign out kiya', 'signin.failed': 'Galat password se koshish hui', 'password.changed': 'Password badla', 'keys.saved': 'Platform ki keys save hui', 'keys.removed': 'Platform ki keys hatayi', 'switch.on': 'Bahar ka connection chalu kiya', 'switch.off': 'Bahar ka connection band kiya', 'practice.started': 'Practice shuru hui', 'website.asked': 'Website kholne ko kaha', 'message.unsent': 'Suspect ne message wapas liya', 'message.edited': 'Suspect ne message badla, purana bhi save hai', 'message.undelivered': 'Platform ne bataya ki message nahi pahuncha', 'account.recognised': 'Pehle message se account pehchana' }
const WHO: Record<string, string> = { extraction: 'apne aap mila', matching: 'apne aap mila', correlation: 'apne aap mila', platform: 'suspect se', ai: 'AI ne', browser: 'browser ne', guard: 'safety guard ne', system: 'system ne', 'test setup': 'test setup' }
interface Check { ok: boolean; messages: number; audit: number; brokenAt: string | null }
export function RecordPage() {
  const { data, error } = useData<AuditEntry[]>('/audit')
  const [r, setR] = useState<Check | null>(null)
  const { busy, error: failed, act } = useAction()
  if (!data) return error ? <Problem text={error} /> : <Loading />
  return (
    <>
      <header className="page-head"><div><h1>Activity log</h1><p>AI ya investigator ne jo bhi kiya, sabse naya upar. Kisi ne purani entry badli to check mein dikh jayega.</p></div>
        <button className="btn primary" disabled={busy} onClick={() => { setR(null); void act(async () => setR(await api<Check>('/audit/verify'))) }}><Icon name="shield" />Badlaav check karein</button></header>
      {failed && <Problem text={failed} />}
      {r && <p className={`verdict ${r.ok ? 'ok' : 'bad'}`} role="status"><Icon name={r.ok ? 'check' : 'cross'} />{r.ok ? `Kuch nahi badla. ${r.messages} messages aur ${r.audit} log entries check hui.` : `Record badla gaya hai. Pehli gadbad yahan hai: ${r.brokenAt}.`}</p>}
      <ol className={`chain ${r ? (r.ok ? "sound" : "broken") : ""}`}>{data.map((a, i) => <li key={a.id} style={{ ["--i" as string]: Math.min(i, 40) }}><i /><div><b>{SAID[a.action] ?? a.action}</b><span>{a.target.replace('finding', 'detail').replace('conversation', 'chat').replace('match', 'link').replace(/^user /, '')}, {WHO[a.actor] ?? `${a.actor} ne`}</span></div><time>{fmtFull(a.at)}</time><code title={`SHA-256 ${a.hash}`}>{a.hash.slice(0, 10)}</code></li>)}</ol>
      {data.length >= 200 && <p className="quiet">Sabse nayi 200 entries dikh rahi hain.</p>}
    </>
  )
}
