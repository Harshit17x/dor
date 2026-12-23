import { useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { ConversationDetail, Finding, Match, Message, Scope } from '../../../shared/types.ts'
import { api, useData } from '../api.ts'
import { BASIS, FAMILY, FAMILY_NAME, fmtDay, fmtTime, KIND, plural, VERDICT, type Family } from '../labels.ts'
import { still } from '../motion.ts'
import { Badge, Icon } from '../icons.tsx'
import { Link, usePath } from '../router.tsx'
import { Dialog, Loading, Pattern, Problem, Status, TestTag, useAction } from '../ui.tsx'

export function ConversationPage({ id }: { id: number }) {
  const { data: d, error } = useData<ConversationDetail>(`/conversations/${id}`)
  const focus = Number(new URLSearchParams(usePath().split('?')[1]).get('f')) || null
  if (!d) return error ? <Problem text={error} /> : <Loading />
  return <View d={d} focus={focus} loadError={error} />
}

function View({ d, focus, loadError }: { d: ConversationDetail; focus: number | null; loadError: string | null }) {
  const c = d.conversation
  const { busy, error, act } = useAction()
  const [stopping, setStopping] = useState(false)
  const [scoping, setScoping] = useState(false)
  const control = (action: string) => act(() => api(`/conversations/${c.id}/control`, { method: 'POST', body: { action } }))
  const open = c.status === 'active' || c.status === 'paused'
  const [tab, setTab] = useState<'details' | 'signs' | 'limits'>('details')
  const [hot, setHot] = useState<number | null>(focus)
  const matchesOf = useMemo(() => {
    const m = new Map<number, Match[]>()
    for (const x of d.matches) if (x.status !== 'rejected') for (const f of d.findings) {
      const s = x.a.conversationId === f.conversationId ? x.a : x.b
      if (s.findingId === f.id || (x.strength === 'exact' && x.kind === f.kind && x.value === f.normalized)) m.set(f.id, [...(m.get(f.id) ?? []), x])
    }
    return m
  }, [d.matches, d.findings])
  const showMark = (fid: number) => { setHot(fid); document.getElementById(`w${fid}`)?.scrollIntoView({ block: 'center', behavior: still() ? 'auto' : 'smooth' }) }
  const showMessage = (mid: number) => document.getElementById(`m${mid}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  return (
    <div className="conv">
      <header className="conv-head">
        <Badge p={c.account.platform} size={56} />
        <div className="conv-title">
          <h1>{c.account.handle}</h1>
          <p><Status s={c.status} /><Link to={`/cases/${c.caseId}`}>{c.caseTitle}</Link><Link to={`/accounts/${c.accountId}`}>Account profile</Link>{c.simulated && <TestTag />}</p>
        </div>
        <div className="controls">
          {open && (c.control === 'ai'
            ? <button className="btn" disabled={busy} onClick={() => control('takeover')}><Icon name="hand" />Take over</button>
            : <button className="btn" disabled={busy} onClick={() => control('release')}>Hand back to AI</button>)}
          {c.status === 'active' && <button className="btn" disabled={busy} onClick={() => control('pause')}><Icon name="pause" />Pause</button>}
          {c.status === 'paused' && <button className="btn primary" disabled={busy} onClick={() => control('resume')}><Icon name="play" />Resume</button>}
          {open && <button className="btn danger" disabled={busy} onClick={() => setStopping(true)}><Icon name="stop" />Stop</button>}
        </div>
      </header>
      {(error || loadError) && <Problem text={(error ?? loadError)!} />}
      <div className="conv-body">
        <section className="talk" aria-label="Chat">
          {d.messages.length ? <Messages d={d} focus={focus} hot={hot} pick={id => { setTab('details'); setHot(id); document.getElementById(`f${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }} />
            : c.status === 'awaiting_approval' ? <div className="empty small"><h2>Start this chat?</h2><p>{c.scope.objective}</p><p className="quiet">Up to {c.scope.maxReplies} replies, until {fmtDay(c.scope.expiresAt)}. Nothing is sent before you approve.</p><button className="btn primary big" disabled={busy} onClick={() => control('approve')}><Icon name="check" size={20} />Approve chat</button></div>
              : <div className="empty small"><h2>No messages yet</h2><p>Messages appear here as they arrive.</p></div>}
          {open && <Composer d={d} />}
        </section>
        <aside className="panel">
          <div className="seg" role="group" aria-label="Show">{([['details', `Details ${d.findings.length}`], ['signs', 'Signs of fraud'], ['limits', 'Limits']] as const).map(([k, l]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
          <div className="panel-body" key={tab}>
            {tab === 'details' && <>{!d.findings.length && <p className="quiet">Phone numbers, UPI IDs, websites and names appear here as the suspect gives them away.</p>}
              {d.contradictions.map(k => <p className="conflict" key={k.kind}><b>Two different answers for {KIND[k.kind].toLowerCase()}:</b> {k.findings.map(f => f.correctedValue ?? f.value).join(', ')}</p>)}
              {(['money', 'contact', 'identity'] as Family[]).map(fam => { const list = d.findings.filter(f => FAMILY[f.kind] === fam); return list.length > 0 && <section key={fam}><h3>{FAMILY_NAME[fam]}</h3>{list.map(f => <Card key={f.id} f={f} matches={matchesOf.get(f.id) ?? []} hot={hot === f.id} setHot={setHot} show={() => showMark(f.id)} />)}</section> })}</>}
            {tab === 'signs' && <Pattern list={d.suggestions} messages={d.messages} onPick={showMessage} />}
            {tab === 'limits' && <div className="limits"><h3>Goal</h3><p>{c.scope.objective}</p>
              <h3>Replies used</h3><div className="meter" role="meter" aria-valuemin={0} aria-valuemax={c.scope.maxReplies} aria-valuenow={c.repliesUsed} aria-label="AI replies used"><i style={{ width: `${Math.min(100, c.repliesUsed / c.scope.maxReplies * 100)}%` }} /></div><p>{c.repliesUsed} of {c.scope.maxReplies}. Stops on {fmtDay(c.scope.expiresAt)}.</p>
              {c.scope.topics.length > 0 && <><h3>Allowed topics</h3><ul className="plain">{c.scope.topics.map(t => <li key={t}>{t}</li>)}</ul></>}
              {c.status !== 'completed' && c.status !== 'failed' && <button className="btn" onClick={() => setScoping(true)}>Change limits</button>}</div>}
          </div>
        </aside>
      </div>
      {stopping && <Dialog title="Stop this chat?" onClose={() => setStopping(false)}><p>No more replies will be sent, and it cannot be restarted. The messages are kept.</p><div className="row-end"><button className="btn" onClick={() => setStopping(false)}>Keep going</button><button className="btn danger" disabled={busy} onClick={async () => { await control('stop'); setStopping(false) }}>Stop chat</button></div></Dialog>}
      {scoping && <ScopeDialog id={c.id} scope={c.scope} onClose={() => setScoping(false)} />}
    </div>
  )
}

function ScopeDialog({ id, scope, onClose }: { id: number; scope: Scope; onClose: () => void }) {
  const { busy, error, act } = useAction()
  const save = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const body = { objective: String(f.get('objective')), maxReplies: Number(f.get('max')), expiresAt: new Date(f.get('until') + 'T23:59:59').toISOString(), topics: String(f.get('topics')).split('\n').map(s => s.trim()).filter(Boolean) }
    if (await act(() => api(`/conversations/${id}/scope`, { method: 'POST', body }))) onClose()
  }
  return (
    <Dialog title="Change the limits" onClose={onClose}>
      <form onSubmit={save} className="form">
        <label>What should it find out?<textarea name="objective" defaultValue={scope.objective} rows={3} required /></label>
        <div className="two"><label>Most replies it may send<input name="max" type="number" min={1} max={200} defaultValue={scope.maxReplies} required /></label><label>Stop on<input name="until" type="date" defaultValue={scope.expiresAt.slice(0, 10)} required /></label></div>
        <label>Topics it may talk about, one per line<textarea name="topics" defaultValue={scope.topics.join('\n')} rows={3} /></label>
        <p className="quiet">The old and new limits are both saved in the activity log.</p>
        {error && <Problem text={error} />}
        <div className="row-end"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>Approve limits</button></div>
      </form>
    </Dialog>
  )
}

function Composer({ d }: { d: ConversationDetail }) {
  const c = d.conversation
  const mine = c.control === 'investigator' && c.status === 'active'
  const [as, setAs] = useState<'suspect' | 'investigator'>('suspect')
  const [text, setText] = useState('')
  const { busy, error, act } = useAction()
  const role = as === 'investigator' && !mine ? 'suspect' : as
  if (!c.simulated && !mine) return <p className="composer-note quiet">Take over to write a reply yourself.</p>
  const send = async (e: FormEvent) => { e.preventDefault(); if (text.trim() && await act(() => api(`/conversations/${c.id}/messages`, { method: 'POST', body: { text, as: role } }))) setText('') }
  return (
    <form className="composer" onSubmit={send}>
      {c.simulated && <div className="seg" role="radiogroup" aria-label="Write as">
        <button type="button" role="radio" aria-checked={role === 'suspect'} onClick={() => setAs('suspect')}>Write as the suspect</button>
        <button type="button" role="radio" aria-checked={role === 'investigator'} disabled={!mine} title={mine ? undefined : 'Take over first'} onClick={() => setAs('investigator')}>Reply as you</button></div>}
      <div className="composer-row"><textarea aria-label={role === 'suspect' ? 'Test message' : 'Your reply'} rows={1} value={text} placeholder={role === 'suspect' ? 'Try: pay to rk.trade@testupi' : 'Write a reply'} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) void send(e) }} />
        <button className="btn primary" disabled={busy || !text.trim()}>{role === 'suspect' ? 'Add' : 'Send'}</button></div>
      {error && <Problem text={error} />}
    </form>
  )
}

function Messages({ d, focus, hot, pick }: { d: ConversationDetail; focus: number | null; hot: number | null; pick: (id: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const byMessage = useMemo(() => Map.groupBy(d.findings, f => f.messageId), [d.findings])
  const count = d.messages.length
  const opened = useRef(count)
  useLayoutEffect(() => {
    const el = box.current!, mark = focus ? document.getElementById(`w${focus}`) : null
    if (count !== opened.current) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    else if (mark) el.scrollTop += mark.getBoundingClientRect().top - el.getBoundingClientRect().top - el.clientHeight / 2
    else el.scrollTop = el.scrollHeight
  }, [count, focus])
  let day = ''
  return (
    <div className="scroll" ref={box} tabIndex={0} aria-label="Messages"><ol className="messages">{d.messages.map(m => {
      const label = fmtDay(m.sentAt), head = label !== day; day = label
      return <li key={m.id} id={`m${m.id}`} className={m.author}>{head && <div className="day">{label}</div>}<div className="bubble"><p>{marked(m, byMessage.get(m.id) ?? [], hot, pick)}</p><footer title={`SHA-256 ${m.hash}`}>{m.author === 'ai' ? 'AI' : m.author === 'investigator' ? 'You' : d.conversation.account.displayName || 'Them'}, {fmtTime(m.sentAt)}{m.delivery === 'failed' && ', not delivered'}</footer></div></li>
    })}</ol></div>
  )
}

function marked(m: Message, fs: Finding[], hot: number | null, pick: (id: number) => void) {
  const out = []; let at = 0
  for (const f of fs) {
    if (f.start < at) continue
    out.push(m.text.slice(at, f.start), <mark key={f.id} id={`w${f.id}`} className={`${FAMILY[f.kind]} ${f.verification} ${hot === f.id ? 'hot' : ''}`} onClick={() => pick(f.id)}>{m.text.slice(f.start, f.end)}</mark>)
    at = f.end
  }
  return [...out, m.text.slice(at)]
}

function Card({ f, matches, hot, setHot, show }: { f: Finding; matches: Match[]; hot: boolean; setHot: (n: number | null) => void; show: () => void }) {
  const [editing, setEditing] = useState(false)
  const { busy, error, act } = useAction()
  const patch = (body: object) => act(() => api(`/findings/${f.id}`, { method: 'PATCH', body }))
  const others = [...new Set(matches.map(m => (m.a.conversationId === f.conversationId ? m.b : m.a).account.handle))]
  return (
    <article id={`f${f.id}`} className={`finding ${FAMILY[f.kind]} ${f.verification} ${hot ? 'hot' : ''}`} onMouseEnter={() => setHot(f.id)}>
      <i className="tile"><Icon name={f.kind} size={20} /></i>
      <div className="finding-body">
        {editing ? <form onSubmit={async e => { e.preventDefault(); if (await patch({ correctedValue: String(new FormData(e.currentTarget).get('v')), verification: 'accepted' })) setEditing(false) }}><input name="v" defaultValue={f.correctedValue ?? f.value} aria-label="Corrected value" autoFocus onKeyDown={e => { if (e.key === 'Escape') setEditing(false) }} /><button className="btn small primary" disabled={busy}>Save</button></form>
          : <button className="value" onClick={show} title="Show in the chat">{f.correctedValue ?? f.value}</button>}
        <small>{KIND[f.kind]}{f.basis !== 'observed' && `, ${BASIS[f.basis].toLowerCase()}`}{f.verification !== 'pending' && `. ${VERDICT[f.verification]}`}{f.correctedValue && `. Was ${f.value}`}</small>
        {others.length > 0 && f.verification !== 'rejected' && <Link to={`/matches?m=${matches[0].id}`} className="also" title={others.join(', ')}><Icon name="matches" size={16} />{others.length === 1 ? `Also given by ${others[0]}` : `Also given by ${plural(others.length, 'other account')}`}</Link>}
        {error && <Problem text={error} />}
      </div>
      <span className="acts">
        <button aria-pressed={f.verification === 'accepted'} aria-label={`Confirm ${f.value}`} title="Confirm" disabled={busy} onClick={() => patch({ verification: f.verification === 'accepted' ? 'pending' : 'accepted' })}><Icon name="check" size={17} /></button>
        <button aria-pressed={f.verification === 'rejected'} aria-label={`Mark ${f.value} as wrong`} title="Wrong" disabled={busy} onClick={() => patch({ verification: f.verification === 'rejected' ? 'pending' : 'rejected' })}><Icon name="cross" size={17} /></button>
        <button aria-label={`Correct ${f.value}`} title="Correct it" onClick={() => setEditing(true)}><Icon name="edit" size={17} /></button></span>
    </article>
  )
}
