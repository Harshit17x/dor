import { useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { ConversationDetail, Finding, Match, Message, Scope } from '../../../shared/types.ts'
import { api, useData } from '../api.ts'
import { BASIS, FAMILY, fmtDay, fmtTime, KIND, plural } from '../labels.ts'
import { Icon, Strand, Weave } from '../icons.tsx'
import { Link, usePath } from '../router.tsx'
import { Dialog, Loading, On, Pattern, Problem, Status, TestTag, useAction } from '../ui.tsx'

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
  const showMessage = (mid: number) => document.getElementById(`m${mid}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  return (
    <div className="conv">
      <header className="conv-head">
        <Weave seed={c.account.handle} size={56} />
        <div className="conv-title">
          <h1>{c.account.handle}</h1>
          <p><On p={c.account.platform} /><Link to={`/cases/${c.caseId}`}>{c.caseTitle}</Link><Status s={c.status} />{c.simulated && <TestTag />}</p>
        </div>
        <div className="controls">
          <Link to={`/accounts/${c.accountId}`} className="btn ghost">Profile</Link>
          {c.status === 'awaiting_approval' && <button className="btn primary" disabled={busy} onClick={() => control('approve')}><Icon name="check" />Approve</button>}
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
        <section className="talk">
          {d.messages.length ? <Threads d={d} focus={focus} />
            : <div className="empty small"><h2>{c.status === 'awaiting_approval' ? 'Waiting for your approval' : 'No messages yet'}</h2><p>{c.status === 'awaiting_approval' ? 'Check the objective and limits on the right. Nothing is sent before you approve.' : 'Messages appear here as they arrive.'}</p></div>}
          {open && <Composer d={d} />}
        </section>
        <aside className="about">
          <section className="block"><div className="card-head"><h2>Approved scope</h2>{c.status !== 'completed' && c.status !== 'failed' && <button className="btn small ghost" onClick={() => setScoping(true)}>Change</button>}</div>
            <p>{c.scope.objective}</p>
            <div className="meter" role="meter" aria-valuemin={0} aria-valuemax={c.scope.maxReplies} aria-valuenow={c.repliesUsed} aria-label="AI replies used"><i style={{ width: `${Math.min(100, c.repliesUsed / c.scope.maxReplies * 100)}%` }} /></div>
            <p className="quiet">{c.repliesUsed} of {c.scope.maxReplies} AI replies used. Ends {fmtDay(c.scope.expiresAt)}.</p>
            {c.scope.topics.length > 0 && <ul className="topics">{c.scope.topics.map(t => <li key={t}>{t}</li>)}</ul>}
          </section>
          <section className="block"><h2>Fraud pattern</h2><Pattern list={d.suggestions} messages={d.messages} onPick={showMessage} /></section>
          {d.contradictions.map(k => <section className="block conflict" key={k.kind}><h2>Conflicting {KIND[k.kind].toLowerCase()}</h2><ul>{k.findings.map(f => <li key={f.id}><button className="reason" onClick={() => showMessage(f.messageId)}>{f.correctedValue ?? f.value}</button></li>)}</ul></section>)}
        </aside>
      </div>
      {stopping && <Dialog title="Stop this conversation?" onClose={() => setStopping(false)}><p>No more replies will be sent, and it cannot be restarted. The record is kept.</p><div className="row-end"><button className="btn" onClick={() => setStopping(false)}>Keep going</button><button className="btn danger" disabled={busy} onClick={async () => { await control('stop'); setStopping(false) }}>Stop conversation</button></div></Dialog>}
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
    <Dialog title="Authorize a new scope" onClose={onClose}>
      <form onSubmit={save} className="form">
        <label>Objective<textarea name="objective" defaultValue={scope.objective} rows={3} required /></label>
        <div className="two"><label>AI reply limit<input name="max" type="number" min={1} max={200} defaultValue={scope.maxReplies} required /></label><label>Approval ends<input name="until" type="date" defaultValue={scope.expiresAt.slice(0, 10)} required /></label></div>
        <label>Permitted topics, one per line<textarea name="topics" defaultValue={scope.topics.join('\n')} rows={3} /></label>
        <p className="quiet">The old and new limits are both written to the record.</p>
        {error && <Problem text={error} />}
        <div className="row-end"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn primary" disabled={busy}>Authorize</button></div>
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
        <button type="button" role="radio" aria-checked={role === 'suspect'} onClick={() => setAs('suspect')}>Test message from them</button>
        <button type="button" role="radio" aria-checked={role === 'investigator'} disabled={!mine} title={mine ? undefined : 'Take over first'} onClick={() => setAs('investigator')}>Your reply</button></div>}
      <div className="composer-row"><textarea aria-label={role === 'suspect' ? 'Test message' : 'Your reply'} rows={1} value={text} placeholder={role === 'suspect' ? 'Try: pay to rk.trade@testupi' : 'Write a reply'} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) void send(e) }} />
        <button className="btn primary" disabled={busy || !text.trim()}>{role === 'suspect' ? 'Add' : 'Send'}</button></div>
      {error && <Problem text={error} />}
    </form>
  )
}

interface Strung { id: number; d: string; f: Finding }

/** Messages and findings share one scroll area. Each finding sits as near its source line as it can, and a thread joins the two. */
function Threads({ d, focus }: { d: ConversationDetail; focus: number | null }) {
  const area = useRef<HTMLDivElement>(null)
  const col = useRef<HTMLOListElement>(null)
  const cards = useRef(new Map<number, HTMLElement>())
  const marks = useRef(new Map<number, HTMLElement>())
  const [tops, setTops] = useState<Record<number, number>>({})
  const [lines, setLines] = useState<Strung[]>([])
  const [height, setHeight] = useState(0)
  const [hot, setHot] = useState<number | null>(focus)
  const known = useRef(new Set<number>())
  const byMessage = useMemo(() => Map.groupBy(d.findings, f => f.messageId), [d.findings])
  const matchesOf = useMemo(() => {
    const m = new Map<number, Match[]>()
    for (const x of d.matches) if (x.status !== 'rejected') for (const f of d.findings) {
      const s = x.a.conversationId === f.conversationId ? x.a : x.b
      if (s.findingId === f.id || (x.strength === 'exact' && x.kind === f.kind && x.value === f.normalized)) m.set(f.id, [...(m.get(f.id) ?? []), x])
    }
    return m
  }, [d.matches, d.findings])

  useLayoutEffect(() => {
    const el = area.current!, list = col.current!
    const measure = () => {
      const base = el.getBoundingClientRect(), lr = list.getBoundingClientRect()
      const edge = lr.right - base.left
      const next: Record<number, number> = {}, out: Strung[] = []
      let bottom = 0
      for (const f of d.findings) {
        const mark = marks.current.get(f.id), card = cards.current.get(f.id)
        if (!mark || !card) continue
        const rects = mark.getClientRects(), r = rects[rects.length - 1]
        if (!r) continue
        // Messages slide in, so measure inside the message and add its resting place.
        const li = mark.closest('li')!, y = r.bottom - li.getBoundingClientRect().top + li.offsetTop + 1.5, h = card.offsetHeight
        const top = Math.max(bottom, y - h / 2); bottom = top + h + 8
        next[f.id] = top - (card.offsetParent as HTMLElement).offsetTop // cards are placed inside their own column
        const left = card.getBoundingClientRect().left - base.left, cy = top + Math.min(20, h / 2)
        if (left > edge) out.push({ id: f.id, f, d: `M${r.left - base.left} ${y}H${edge}C${edge + (left - edge) * .55} ${y} ${left - (left - edge) * .55} ${cy} ${left} ${cy}` })
      }
      setTops(next); setLines(out); setHeight(bottom)
    }
    measure()
    const o = new ResizeObserver(measure); o.observe(el); o.observe(list); cards.current.forEach(c => o.observe(c))
    document.fonts.ready.then(measure)
    return () => o.disconnect()
  }, [d.findings, d.messages])

  const count = d.messages.length
  const opened = useRef(count)
  useLayoutEffect(() => {
    const el = area.current!.parentElement!, mark = focus ? marks.current.get(focus) : null
    if (count !== opened.current) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
    else if (mark) el.scrollTop = mark.getBoundingClientRect().top - area.current!.getBoundingClientRect().top - el.clientHeight / 2
    else el.scrollTop = el.scrollHeight
  }, [count, focus])

  let day = ''
  return (
    <div className="threads-scroll" tabIndex={0} aria-label="Messages and findings">
      <div className="threads" ref={area} style={{ minHeight: height }}>
        <svg className="threads-svg" aria-hidden="true">{lines.map((l, i) => {
          const fresh = !known.current.has(l.id); if (fresh) setTimeout(() => known.current.add(l.id), 2600)
          const lit = hot === l.id
          return <g key={l.id}><path d={l.d} pathLength={l.f.basis === 'observed' && fresh ? 1 : undefined} className={`thread ${FAMILY[l.f.kind]} ${l.f.basis} ${l.f.verification} ${fresh ? 'fresh' : ''} ${hot === l.id ? 'hot' : hot ? 'dim' : ''}`} style={fresh ? { animationDelay: `${250 + Math.min(i, 12) * 70}ms` } : undefined} />
            {(lit || fresh) && <path d={l.d} pathLength={100} className={`comet ${FAMILY[l.f.kind]} ${lit ? 'loop' : ''}`} style={lit ? undefined : { animationDelay: `${900 + Math.min(i, 12) * 70}ms` }} />}</g>
        })}</svg>
        <ol className="messages" ref={col}>{d.messages.map(m => {
          const label = fmtDay(m.sentAt), head = label !== day; day = label
          return <li key={m.id} id={`m${m.id}`} className={m.author}>{head && <div className="day">{label}</div>}<div className="bubble"><p>{marked(m, byMessage.get(m.id) ?? [], marks.current, hot, setHot)}</p><footer title={`SHA-256 ${m.hash}`}>{m.author === 'ai' ? 'AI' : m.author === 'investigator' ? 'You' : d.conversation.account.displayName || 'Them'}, {fmtTime(m.sentAt)}{m.delivery === 'failed' && ', not delivered'}</footer></div></li>
        })}</ol>
        <div className="findings">{d.findings.map(f => <Card key={f.id} f={f} matches={matchesOf.get(f.id) ?? []} top={tops[f.id]} hot={hot === f.id} setHot={setHot} bind={el => { if (el) cards.current.set(f.id, el); else cards.current.delete(f.id) }} />)}</div>
      </div>
    </div>
  )
}

function marked(m: Message, fs: Finding[], refs: Map<number, HTMLElement>, hot: number | null, setHot: (n: number | null) => void) {
  const out = []; let at = 0
  for (const f of fs) {
    if (f.start < at) continue
    out.push(m.text.slice(at, f.start), <mark key={f.id} ref={el => { if (el) refs.set(f.id, el); else refs.delete(f.id) }} className={`${FAMILY[f.kind]} ${f.verification} ${hot === f.id ? 'hot' : ''}`} onMouseEnter={() => setHot(f.id)} onMouseLeave={() => setHot(null)}>{m.text.slice(f.start, f.end)}</mark>)
    at = f.end
  }
  return [...out, m.text.slice(at)]
}

function Card({ f, matches, top, hot, setHot, bind }: { f: Finding; matches: Match[]; top?: number; hot: boolean; setHot: (n: number | null) => void; bind: (el: HTMLElement | null) => void }) {
  const [editing, setEditing] = useState(false)
  const { busy, error, act } = useAction()
  const patch = (body: object) => act(() => api(`/findings/${f.id}`, { method: 'PATCH', body }))
  const others = [...new Set(matches.map(m => (m.a.conversationId === f.conversationId ? m.b : m.a).account.handle))]
  return (
    <article ref={bind} className={`finding ${FAMILY[f.kind]} ${f.verification} ${hot ? 'hot' : ''}`} style={{ top: top ?? 0, visibility: top === undefined ? 'hidden' : undefined }} onMouseEnter={() => setHot(f.id)} onMouseLeave={() => setHot(null)}>
      <div className="finding-top"><span className="kind"><i />{KIND[f.kind]}</span><span className="basis"><Strand basis={f.basis} />{BASIS[f.basis]}</span></div>
      {editing ? <form onSubmit={async e => { e.preventDefault(); if (await patch({ correctedValue: String(new FormData(e.currentTarget).get('v')), verification: 'accepted' })) setEditing(false) }}><input name="v" defaultValue={f.correctedValue ?? f.value} aria-label="Corrected value" autoFocus onKeyDown={e => { if (e.key === 'Escape') setEditing(false) }} /><button className="btn small primary" disabled={busy}>Save</button></form>
        : <div className="finding-main"><span className="value">{f.correctedValue ?? f.value}</span>
          <span className="acts">
            <button aria-pressed={f.verification === 'accepted'} aria-label={`Accept ${f.value}`} title="Accept" disabled={busy} onClick={() => patch({ verification: f.verification === 'accepted' ? 'pending' : 'accepted' })}><Icon name="check" size={15} /></button>
            <button aria-pressed={f.verification === 'rejected'} aria-label={`Reject ${f.value}`} title="Reject" disabled={busy} onClick={() => patch({ verification: f.verification === 'rejected' ? 'pending' : 'rejected' })}><Icon name="cross" size={15} /></button>
            <button aria-label={`Correct ${f.value}`} title="Correct" onClick={() => setEditing(true)}><Icon name="edit" size={15} /></button></span></div>}
      {f.correctedValue && <small className="was">Originally {f.value}</small>}
      {others.length > 0 && f.verification !== 'rejected' && <Link to={`/matches?m=${matches[0].id}`} className="also" title={others.join(', ')}><Icon name="matches" size={14} />{others.length === 1 ? `Also from ${others[0]}` : `Also from ${plural(others.length, 'other account')}`}</Link>}
      {error && <Problem text={error} />}
    </article>
  )
}
