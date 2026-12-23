import { useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { ConversationDetail, Finding, Match, Message, Scope } from '../../../shared/types.ts'
import { api, useData } from '../api.ts'
import { BASIS, CATEGORY, FAMILY, FAMILY_NAME, fmtDay, fmtTime, KIND, plural, VERDICT, type Family } from '../labels.ts'
import { bring } from '../motion.ts'
import { Face } from '../Cast.tsx'
import { Icon } from '../icons.tsx'
import { Link, usePath } from '../router.tsx'
import { Split, useShell, wide } from '../Shell.tsx'
import { Dialog, Loading, Pattern, Problem, Status, Switch, useAction } from '../ui.tsx'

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
  const control = (action: string) => act(() => api(`/conversations/${c.id}/control`, { method: 'POST', body: { action, consent: agreed } }))
  const [agreed, setAgreed] = useState(false)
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
  const { o, setPanel } = useShell()
  // On a small screen the details cover the chat, so they step aside to show the message.
  const show = (el: string) => { if (!wide()) setPanel(false); requestAnimationFrame(() => bring(document.getElementById(el))) }
  const ended = c.status === 'completed' || c.status === 'failed'
  const side = <>
    <div className="tabs" role="group" aria-label="Show">{([['details', 'Details'], ['signs', 'Signs of fraud'], ['limits', 'Limits']] as const).map(([k, l]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
    <div className="side-body" key={tab}>
      {tab === 'details' && <>
        {d.ai.summary && <><h3>So far</h3><p className="group pad">{d.ai.summary}</p></>}
        {open && <><h3>Controls</h3><div className="group">
          <Switch label="Chat running" note={c.status === 'active' ? 'Turn off to pause it' : d.ai.finished ? 'The AI finished asking and paused it' : 'Paused'} on={c.status === 'active'} disabled={busy} onChange={() => control(c.status === 'active' ? 'pause' : 'resume')} />
          <Switch label="AI replies" note={c.control !== 'ai' ? 'You are replying' : o && !o.model.ready ? 'Model not installed' : d.ai.blocked ? d.ai.blocked : 'Turn off to reply yourself'} on={c.control === 'ai'} disabled={busy} onChange={() => control(c.control === 'ai' ? 'takeover' : 'release')} /></div></>}
        {!d.findings.length && <p className="quiet">Phone numbers, UPI IDs, websites and names appear here as the suspect gives them away.</p>}
        {d.contradictions.map(k => <p className="conflict" key={k.kind}><b>Two different answers for {KIND[k.kind].toLowerCase()}:</b> {k.findings.map(f => f.correctedValue ?? f.value).join(', ')}</p>)}
        {(['money', 'contact', 'identity'] as Family[]).map(fam => { const list = d.findings.filter(f => FAMILY[f.kind] === fam); return list.length > 0 && <section key={fam}><h3>{FAMILY_NAME[fam]}</h3><div className="group">{list.map(f => <Card key={f.id} f={f} matches={matchesOf.get(f.id) ?? []} hot={hot === f.id} setHot={setHot} show={() => { setHot(f.id); show(`w${f.id}`) }} />)}</div></section> })}</>}
      {tab === 'signs' && d.ai.type && <p className="quiet">The AI model read this chat as: <b>{CATEGORY[d.ai.type].toLowerCase()}</b>. This is a suggestion.</p>}
      {tab === 'signs' && d.ai.type && d.ai.type !== 'other' && !d.suggestions.length ? <p className="quiet">None of the usual scam phrases were found, so read the chat before you rely on this.</p> : tab === 'signs' && <Pattern list={d.suggestions} messages={d.messages} onPick={mid => show(`m${mid}`)} />}
      {tab === 'limits' && <><h3>Goal</h3><p className="group pad">{c.scope.objective}</p>
        <h3>Replies used</h3><div className="group pad"><p className="between"><span>{c.repliesUsed} of {c.scope.maxReplies}</span><small>Stops on {fmtDay(c.scope.expiresAt)}</small></p><div className="meter" role="meter" aria-valuemin={0} aria-valuemax={c.scope.maxReplies} aria-valuenow={c.repliesUsed} aria-label="AI replies used"><i className="main" style={{ width: `${Math.min(100, c.repliesUsed / c.scope.maxReplies * 100)}%` }} /></div></div>
        {c.scope.topics.length > 0 && <><h3>Allowed topics</h3><ul className="group pad plain">{c.scope.topics.map(t => <li key={t}>{t}</li>)}</ul></>}
        {!ended && <div className="col"><button className="btn" onClick={() => setScoping(true)}>Change limits</button>{open && <button className="btn danger" disabled={busy} onClick={() => setStopping(true)}>Stop chat</button>}</div>}</>}
    </div></>
  return (
    <Split name={c.account.handle} face={s => <Face a={c.account} size={s} />} note={<p><Status s={c.status} /><Link to={`/cases/${c.caseId}`}>{c.caseTitle}</Link></p>}
      end={<Link to={`/accounts/${c.accountId}`} className="circle" aria-label="Account profile" title="Account profile"><Icon name="user" size={19} /></Link>} side={side}>
      {d.messages.length ? <Messages d={d} focus={focus} hot={hot} pick={id => { setTab('details'); setHot(id); setPanel(true); setTimeout(() => bring(document.getElementById(`f${id}`)), 60) }} />
        : c.status === 'awaiting_approval' ? <div className="empty small"><h2>Start this chat?</h2><p>{c.scope.objective}</p><p className="quiet">Up to {c.scope.maxReplies} replies, until {fmtDay(c.scope.expiresAt)}. {c.simulated ? 'Nothing is sent before you approve.' : 'Dor waits for their first message, and only answers.'}</p>{!c.simulated && <label className="check"><input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} />This is a test account, or the person agreed to take part</label>}<button className="btn primary big" disabled={busy || (!c.simulated && !agreed)} onClick={() => control('approve')}>Approve chat</button></div>
          : <div className="empty small"><h2>No messages yet</h2><p>{c.simulated ? 'Messages appear here as they arrive.' : d.ai.blocked ?? 'Messages appear here as they arrive.'}</p></div>}
      {(error || loadError) && <Problem text={(error ?? loadError)!} />}
      {d.ai.held.length > 0 && open && c.control === 'ai' && <p className="held" role="status"><Icon name="shield" size={18} /><span><b>The AI's reply was held back.</b> It {list(d.ai.held)}. Turn off "AI replies" to answer yourself.</span></p>}
      {d.ai.problem && open && <Problem text={`The AI could not reply. ${d.ai.problem}`} />}
      {open && <Composer d={d} ready={!!o?.model.ready} />}
      {stopping && <Dialog title="Stop this chat?" onClose={() => setStopping(false)}><p>No more replies will be sent, and it cannot be restarted. The messages are kept.</p><div className="row-end"><button className="btn" onClick={() => setStopping(false)}>Keep going</button><button className="btn danger" disabled={busy} onClick={async () => { await control('stop'); setStopping(false) }}>Stop chat</button></div></Dialog>}
      {scoping && <ScopeDialog id={c.id} scope={c.scope} onClose={() => setScoping(false)} />}
    </Split>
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

const list = (l: string[]) => l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`
function Composer({ d, ready }: { d: ConversationDetail; ready: boolean }) {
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
      {c.simulated && c.control === 'ai' && c.status === 'active' && ready && <button type="button" className={`btn small ${d.ai.practising ? '' : 'primary'}`} disabled={busy} onClick={() => act(() => api(`/conversations/${c.id}/practice`, { method: 'POST', body: { stop: d.ai.practising } }))}>{d.ai.practising ? 'Stop practice' : 'Practise with a test scammer'}</button>}
      {c.simulated && mine && <div className="seg" role="group" aria-label="Write as"><button type="button" aria-pressed={role === 'suspect'} onClick={() => setAs('suspect')}>As the suspect</button><button type="button" aria-pressed={role === 'investigator'} onClick={() => setAs('investigator')}>As you</button></div>}
      <div className="field"><textarea aria-label={role === 'suspect' ? 'Test message, written as the suspect' : 'Your reply'} rows={1} value={text} placeholder={role === 'suspect' ? 'Write as the suspect to test it' : 'Write a reply'} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) void send(e) }} />
        <button className="send" disabled={busy || !text.trim()} aria-label={role === 'suspect' ? 'Add test message' : 'Send reply'}><Icon name="send" size={20} /></button></div>
      {error && <Problem text={error} />}
    </form>
  )
}

function Messages({ d, focus, hot, pick }: { d: ConversationDetail; focus: number | null; hot: number | null; pick: (id: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const byMessage = useMemo(() => Map.groupBy(d.findings, f => f.messageId), [d.findings])
  const count = d.messages.length + Number(d.ai.writing) + d.ai.held.length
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
    })}{d.ai.writing && <li className="ai"><div className="bubble typing" role="status" aria-label="The AI is writing"><i /><i /><i /></div></li>}</ol></div>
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
        <small>{KIND[f.kind]}{f.method === 'model' && ', read by the AI'}{f.basis !== 'observed' && `, ${BASIS[f.basis].toLowerCase()}`}{f.verification !== 'pending' && `. ${VERDICT[f.verification]}`}{f.correctedValue && `. Was ${f.value}`}</small>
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
