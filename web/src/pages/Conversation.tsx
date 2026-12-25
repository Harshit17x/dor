import { useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import type { ConversationDetail, Finding, Match, Message, Scope } from '../../../shared/types.ts'
import { api, useData } from '../api.ts'
import { BASIS, CATEGORY, FAMILY, FAMILY_NAME, fmtDay, fmtTime, KIND, plural, say, VERDICT, type Family } from '../labels.ts'
import { bring } from '../motion.ts'
import { Face } from '../Cast.tsx'
import { Icon } from '../icons.tsx'
import { useCan } from '../me.tsx'
import { Link, usePath } from '../router.tsx'
import { MenuButton, Split, useShell, wide } from '../Shell.tsx'
import { Dialog, Loading, Pattern, Problem, Status, Switch, useAction } from '../ui.tsx'
import { t } from '../lang.tsx'

export function ConversationPage({ id }: { id: number }) {
  const { data: d, error } = useData<ConversationDetail>(`/conversations/${id}`)
  const focus = Number(new URLSearchParams(usePath().split('?')[1]).get('f')) || null
  if (!d) return error ? <div className="pane"><MenuButton /><div className="page"><Problem text={error} /></div></div> : <Loading />
  return <View d={d} focus={focus} loadError={error} />
}

function View({ d, focus, loadError }: { d: ConversationDetail; focus: number | null; loadError: string | null }) {
  const c = d.conversation
  const { busy, error, act } = useAction(), can = useCan()
  const [stopping, setStopping] = useState(false)
  const [scoping, setScoping] = useState(false)
  const control = (action: string) => act(() => api(`/conversations/${c.id}/control`, { method: 'POST', body: { action, consent: agreed } }))
  const [agreed, setAgreed] = useState(false)
  const open = c.status === 'active' || c.status === 'paused'
  const [tab, setTab] = useState<'details' | 'signs' | 'limits' | 'web'>('details')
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
    <div className="tabs" role="group" aria-label={t('Show', 'Dikhayein')}>{([['details', 'Details'], ['signs', c.account.platform === 'web' ? t('Signs', 'Nishaan') : t('Fraud signs', 'Fraud ke nishaan')], ['limits', 'Limits'], ...(d.web.length || (c.account.platform === 'web' && !c.simulated) ? [['web', 'Website']] : [])] as ['details' | 'signs' | 'limits' | 'web', string][]).map(([k, l]) => <button key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}</div>
    <div className="side-body" key={tab}>
      {tab === 'details' && <>
        {d.ai.summary && <><h3>{t('So far', 'Ab tak (English record)')}</h3><p className="group pad">{d.ai.summary}</p></>}
        {open && <><h3>Control</h3><div className="group">
          <Switch label={t('Chat running', 'Chat chalu')} note={c.status === 'active' ? t('Switch off to pause', 'Band karein to rukegi') : d.ai.finished ? t('The AI asked everything it needed and paused', 'AI ne sab poochh kar chat rok di') : t('Paused', 'Ruki hui hai')} on={c.status === 'active'} disabled={busy || !can} onChange={() => control(c.status === 'active' ? 'pause' : 'resume')} />
          <Switch label="AI replies" note={c.control !== 'ai' ? t('You are replying', 'Aap reply kar rahe hain') : o && !o.model.ready ? t('The model is not installed', 'Model install nahi hai') : d.ai.blocked ? say(d.ai.blocked) : t('Switch off to reply yourself', 'Band karke khud likhein')} on={c.control === 'ai'} disabled={busy || !can} onChange={() => control(c.control === 'ai' ? 'takeover' : 'release')} /></div></>}
        {!d.findings.length && <p className="quiet">{t('Phone numbers, UPI IDs, websites and names the suspect gives will show here.', 'Suspect jo phone number, UPI ID, website ya naam dega, wo yahan dikhega.')}</p>}
        {d.contradictions.map(k => <p className="conflict" key={k.kind}><b>{t(`${KIND[k.kind]}, two different answers:`, `${KIND[k.kind]} ke do alag jawab:`)}</b> {k.findings.map(f => f.correctedValue ?? f.value).join(', ')}</p>)}
        {(['money', 'contact', 'identity'] as Family[]).map(fam => { const list = d.findings.filter(f => FAMILY[f.kind] === fam); return list.length > 0 && <section key={fam}><h3>{FAMILY_NAME[fam]}</h3><div className="group">{list.map(f => <Card key={f.id} f={f} matches={matchesOf.get(f.id) ?? []} hot={hot === f.id} setHot={setHot} show={() => { setHot(f.id); show(`w${f.id}`) }} />)}</div></section> })}</>}
      {tab === 'signs' && d.ai.type && <p className="quiet">{t('The AI model thinks this is:', 'AI model ke hisaab se ye hai:')} <b>{d.ai.type === 'other' ? t('no clear fraud', 'koi saaf fraud nahi') : CATEGORY[d.ai.type]}</b>{t('. This is only a suggestion.', '. Ye sirf suggestion hai.')}</p>}
      {tab === 'signs' && d.ai.type && d.ai.type !== 'other' && !d.suggestions.length ? <p className="quiet">{t('No common scam words were found, so read the chat before relying on this.', 'Scam wale aam shabd nahi mile, isliye bharosa karne se pehle chat padhein.')}</p> : tab === 'signs' && <Pattern list={d.suggestions} messages={d.messages} onPick={mid => show(`m${mid}`)} />}
      {tab === 'web' && <Website d={d} busy={busy} open={() => act(() => api(`/conversations/${c.id}/visit`, { method: 'POST' }))} />}
      {tab === 'limits' && <><h3>{t('What to find out', 'Kya pata karna hai')}</h3><p className="group pad">{c.scope.objective}</p>
        <h3>{t('Replies sent', 'Kitne reply gaye')}</h3><div className="group pad"><p className="between"><span>{t(`${c.repliesUsed} of ${c.scope.maxReplies}`, `${c.scope.maxReplies} mein se ${c.repliesUsed}`)}</span><small>{t(`ends ${fmtDay(c.scope.expiresAt)}`, `${fmtDay(c.scope.expiresAt)} ko band`)}</small></p><div className="meter" role="meter" aria-valuemin={0} aria-valuemax={c.scope.maxReplies} aria-valuenow={c.repliesUsed} aria-label="AI replies used"><i className="main" style={{ width: `${Math.min(100, c.repliesUsed / c.scope.maxReplies * 100)}%` }} /></div></div>
        {c.scope.topics.length > 0 && <><h3>{t('Allowed topics', 'In baaton ki ijazat hai')}</h3><ul className="group pad plain">{c.scope.topics.map(t => <li key={t}>{t}</li>)}</ul></>}
        {!ended && can && <div className="col"><button className="btn" onClick={() => setScoping(true)}>{t('Change limits', 'Limits badlein')}</button>{open && <button className="btn danger" disabled={busy} onClick={() => setStopping(true)}>{t('End chat', 'Chat band karein')}</button>}</div>}</>}
    </div></>
  return (
    <Split name={c.account.handle} face={s => <Face a={c.account} size={s} />} note={<p><Status s={c.status} /><Link to={`/cases/${c.caseId}`}>{c.caseTitle}</Link></p>}
      end={<Link to={`/accounts/${c.accountId}`} className="circle" aria-label={t('Account profile', 'Account ki profile')} title={t('Account profile', 'Account ki profile')}><Icon name="user" size={19} /></Link>} side={side}>
      {d.messages.length ? <Messages d={d} focus={focus} hot={hot} pick={id => { setTab('details'); setHot(id); setPanel(true); setTimeout(() => bring(document.getElementById(`f${id}`)), 60) }} />
        : c.status === 'awaiting_approval' ? <div className="empty small"><h2>{can ? t('Start this chat?', 'Ye chat shuru karein?') : t('Waiting for approval', 'Approval baaki hai')}</h2><p>{c.scope.objective}</p><p className="quiet">{t(`Up to ${plural(c.scope.maxReplies, 'reply', 'replies')}, until ${fmtDay(c.scope.expiresAt)}.`, `Zyada se zyada ${c.scope.maxReplies} reply, ${fmtDay(c.scope.expiresAt)} tak.`)} {c.simulated ? t('Nothing is sent before you approve.', 'Aapke approve karne se pehle kuch nahi jaata.') : c.account.platform === 'web' ? t('The browser opens this website as soon as you approve.', 'Approve karte hi browser ye website kholega.') : t('They send the first message. Dor only answers.', 'Pehla message wo bhejenge, Dor sirf jawab dega.')}</p>{!c.simulated && can && <label className="check"><input type="checkbox" checked={agreed} onChange={e => setAgreed(e.target.checked)} />{c.account.platform === 'web' ? t('This is a test website, or there is written permission for it', 'Ye test website hai, ya iske liye likhit ijazat hai') : t('This is a test account, or this person agreed to take part', 'Ye test account hai, ya is insaan ne hissa lene ki haan ki hai')}</label>}{can && <button className="btn primary big" disabled={busy || (!c.simulated && !agreed)} onClick={() => control('approve')}>{t('Approve chat', 'Chat approve karein')}</button>}</div>
          : <div className="empty small"><h2>{t('No messages yet', 'Abhi koi message nahi')}</h2><p>{c.simulated || !d.ai.blocked ? t('Messages will show here as they arrive.', 'Message aate hi yahan dikhenge.') : say(d.ai.blocked)}</p></div>}
      {(error || loadError) && <Problem text={(error ?? loadError)!} />}
      {d.ai.held.length > 0 && open && c.control === 'ai' && <p className="held" role="status"><Icon name="shield" size={18} /><span><b>{t('An AI reply was held back.', 'AI ka reply roka gaya.')}</b> {t(`Reason: it ${list(d.ai.held)}. To answer yourself, switch off "AI replies".`, `Wajah: it ${list(d.ai.held)}. Khud jawab dene ke liye "AI replies" band karein.`)}</span></p>}
      {c.status === 'active' && c.account.platform === 'web' && !c.simulated && (d.ai.browsing ? <p className="held" role="status"><Icon name="web" size={18} /><span>{t(`The browser is on the website: ${d.web.at(-1)?.detail ?? 'opening it'}`, `Browser website dekh raha hai: ${d.web.at(-1)?.detail ?? 'khul rahi hai'}`)}</span></p> : d.ai.blocked && <p className="held" role="status"><Icon name="web" size={18} /><span><b>{say(d.ai.blocked)}</b> {d.web.at(-1)?.action === 'stopped' && d.web.at(-1)!.detail} {can && <button className="btn small" disabled={busy} onClick={() => act(() => api(`/conversations/${c.id}/visit`, { method: 'POST' }))}>{t('Open website', 'Website kholein')}</button>}</span></p>)}
      {d.ai.problem && open && <Problem text={t(`The AI could not reply. ${d.ai.problem}`, `AI reply nahi kar paya. ${d.ai.problem}`)} />}
      {open && can && <Composer d={d} ready={!!o?.model.ready} />}
      {stopping && <Dialog title={t('End this chat?', 'Ye chat band karein?')} onClose={() => setStopping(false)}><p>{t('No more replies will be sent and the chat cannot be started again. The messages stay saved.', 'Iske baad koi reply nahi jayega aur chat dobara shuru nahi hogi. Messages save rahenge.')}</p><div className="row-end"><button className="btn" onClick={() => setStopping(false)}>{t('Keep it running', 'Chalne dein')}</button><button className="btn danger" disabled={busy} onClick={async () => { await control('stop'); setStopping(false) }}>{t('End chat', 'Chat band karein')}</button></div></Dialog>}
      {scoping && <ScopeDialog id={c.id} scope={c.scope} onClose={() => setScoping(false)} />}
    </Split>
  )
}

/** What the controlled browser did, step by step, with a picture of the page at that moment. */
function Website({ d, busy, open }: { d: ConversationDetail; busy: boolean; open: () => void }) {
  return <><div className="between"><h3>{t('What the browser did', 'Browser ne kya kiya')}</h3>{useCan() && d.conversation.status === 'active' && !d.ai.browsing && <button className="btn small" disabled={busy} onClick={open}>{d.web.length ? t('Open again', 'Dobara kholein') : t('Open website', 'Website kholein')}</button>}</div>
    {!d.web.length && <p className="quiet">{t('The website has not been opened yet.', 'Abhi website kholi nahi gayi.')}</p>}
    <ol className="websteps">{d.web.map(w => <li key={w.id} className={`step-${w.action}`}><p>{w.detail}</p><small>{fmtTime(w.at)}, <span className="mono">{w.url.replace(/^https?:\/\//, '')}</span></small>{w.photo && <a href={`/api/photos/${w.photo}`} target="_blank" rel="noreferrer" title={`SHA-256 ${w.photo}`}><img src={`/api/photos/${w.photo}`} alt={t(`Screenshot of the page: ${w.detail}`, `Page ka screenshot: ${w.detail}`)} loading="lazy" /></a>}</li>)}</ol></>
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
    <Dialog title={t('Change limits', 'Limits badlein')} onClose={onClose}>
      <form onSubmit={save} className="form">
        <label>{t('What should Dor find out?', 'Kya pata karna hai?')}<textarea name="objective" defaultValue={scope.objective} rows={3} required /></label>
        <div className="two"><label>{t('Maximum replies', 'Zyada se zyada kitne reply')}<input name="max" type="number" min={1} max={200} defaultValue={scope.maxReplies} required /></label><label>{t('End date', 'Kis din band ho')}<input name="until" type="date" defaultValue={scope.expiresAt.slice(0, 10)} required /></label></div>
        <label>{t('Allowed topics, one per line', 'Kin baaton par bol sakta hai, har line mein ek')}<textarea name="topics" defaultValue={scope.topics.join('\n')} rows={3} /></label>
        <p className="quiet">{t('Both the old and the new limits are saved in the activity log.', 'Purani aur nayi, dono limits activity log mein save hoti hain.')}</p>
        {error && <Problem text={error} />}
        <div className="row-end"><button type="button" className="btn" onClick={onClose}>{t('Cancel', 'Rehne dein')}</button><button className="btn primary" disabled={busy}>{t('Approve limits', 'Limits approve karein')}</button></div>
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
  if (!c.simulated && !mine) return <p className="composer-note quiet">{t('To reply yourself, switch off "AI replies".', 'Khud reply karne ke liye "AI replies" band karein.')}</p>
  const send = async (e: FormEvent) => { e.preventDefault(); if (text.trim() && await act(() => api(`/conversations/${c.id}/messages`, { method: 'POST', body: { text, as: role } }))) setText('') }
  return (
    <form className="composer" onSubmit={send}>
      {c.simulated && c.control === 'ai' && c.status === 'active' && ready && <button type="button" className={`btn small ${d.ai.practising ? '' : 'primary'}`} disabled={busy} onClick={() => act(() => api(`/conversations/${c.id}/practice`, { method: 'POST', body: { stop: d.ai.practising } }))}>{d.ai.practising ? t('Stop practice', 'Practice rokein') : t('Practise with a test scammer', 'Test scammer ke saath practice')}</button>}
      {c.simulated && mine && <div className="seg" role="group" aria-label="Write as"><button type="button" aria-pressed={role === 'suspect'} onClick={() => setAs('suspect')}>{t('As the suspect', 'Suspect bankar')}</button><button type="button" aria-pressed={role === 'investigator'} onClick={() => setAs('investigator')}>{t('As yourself', 'Khud')}</button></div>}
      <div className="field"><textarea aria-label={role === 'suspect' ? t('Test message, from the suspect', 'Test message, suspect ki taraf se') : t('Your reply', 'Aapka reply')} rows={1} value={text} placeholder={role === 'suspect' ? t('Write as the suspect, for testing', 'Test ke liye suspect bankar likhein') : t('Write a reply', 'Reply likhein')} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) void send(e) }} />
        <button className="send" disabled={busy || !text.trim()} aria-label={role === 'suspect' ? t('Add test message', 'Test message jodein') : t('Send reply', 'Reply bhejein')}><Icon name="send" size={20} /></button></div>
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
  // The reply box can grow after the chat has opened. If the newest message was in view, it stays in view.
  useLayoutEffect(() => {
    const el = box.current!; let end = !focus
    const seen = () => { end = el.scrollHeight - el.scrollTop - el.clientHeight < 40 }, ro = new ResizeObserver(() => { if (end) el.scrollTop = el.scrollHeight })
    ro.observe(el); el.addEventListener('scroll', seen, { passive: true }); return () => { ro.disconnect(); el.removeEventListener('scroll', seen) }
  }, [focus])
  let day = ''
  return (
    <div className="scroll" ref={box} tabIndex={0} aria-label="Messages"><ol className="messages">{d.messages.map(m => {
      const label = fmtDay(m.sentAt), head = label !== day; day = label
      return <li key={m.id} id={`m${m.id}`} className={m.author}>{head && <div className="day">{label}</div>}<div className="bubble"><p>{marked(m, byMessage.get(m.id) ?? [], hot, pick)}</p><footer title={`SHA-256 ${m.hash}`}>{m.author === 'ai' ? 'AI' : m.author === 'investigator' ? 'Investigator' : d.conversation.account.displayName || 'Suspect'}, {fmtTime(m.sentAt)}{m.delivery === 'failed' && t(', not delivered', ', nahi pahuncha')}</footer></div></li>
    })}{d.ai.writing && <li className="ai"><div className="bubble typing" role="status" aria-label={t('The AI is writing', 'AI likh raha hai')}><i /><i /><i /></div></li>}</ol></div>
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
  const [editing, setEditing] = useState(false), can = useCan()
  const { busy, error, act } = useAction()
  const patch = (body: object) => act(() => api(`/findings/${f.id}`, { method: 'PATCH', body }))
  const others = [...new Set(matches.map(m => (m.a.conversationId === f.conversationId ? m.b : m.a).account.handle))]
  return (
    <article id={`f${f.id}`} className={`finding ${FAMILY[f.kind]} ${f.verification} ${hot ? 'hot' : ''}`} onMouseEnter={() => setHot(f.id)}>
      <i className="tile"><Icon name={f.kind} size={20} /></i>
      <div className="finding-body">
        {editing ? <form onSubmit={async e => { e.preventDefault(); if (await patch({ correctedValue: String(new FormData(e.currentTarget).get('v')), verification: 'accepted' })) setEditing(false) }}><input name="v" defaultValue={f.correctedValue ?? f.value} aria-label="Corrected value" autoFocus onKeyDown={e => { if (e.key === 'Escape') setEditing(false) }} /><button className="btn small primary" disabled={busy}>{t('Save', 'Save karein')}</button></form>
          : <button className="value" onClick={show} title={t('Show in the chat', 'Chat mein dikhayein')}>{f.correctedValue ?? f.value}</button>}
        <small>{KIND[f.kind]}{f.method === 'model' && t(', read by the AI', ', AI ne padha')}{f.basis !== 'observed' && `, ${BASIS[f.basis]}`}{f.verification !== 'pending' && `. ${VERDICT[f.verification]}`}{f.correctedValue && t(`. Before: ${f.value}`, `. Pehle: ${f.value}`)}</small>
        {others.length > 0 && f.verification !== 'rejected' && <Link to={`/matches?m=${matches[0].id}`} className="also" title={others.join(', ')}><Icon name="matches" size={16} />{others.length === 1 ? t(`Also given by ${others[0]}`, `${others[0]} ne bhi diya`) : t(`Also given by ${plural(others.length, 'other account')}`, `${plural(others.length, 'aur account')} ne bhi diya`)}</Link>}
        {error && <Problem text={error} />}
      </div>
      {can && <span className="acts">
        <button aria-pressed={f.verification === 'accepted'} aria-label={`Confirm ${f.value}`} title={t('Correct', 'Sahi hai')} disabled={busy} onClick={() => patch({ verification: f.verification === 'accepted' ? 'pending' : 'accepted' })}><Icon name="check" size={17} /></button>
        <button aria-pressed={f.verification === 'rejected'} aria-label={`Mark ${f.value} as wrong`} title={t('Wrong', 'Galat hai')} disabled={busy} onClick={() => patch({ verification: f.verification === 'rejected' ? 'pending' : 'rejected' })}><Icon name="cross" size={17} /></button>
        <button aria-label={`Correct ${f.value}`} title={t('Edit', 'Theek karein')} onClick={() => setEditing(true)}><Icon name="edit" size={17} /></button></span>}
    </article>
  )
}
