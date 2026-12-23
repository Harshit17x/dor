import { useState } from 'react'
import type { Account, FindingKind, Overview } from '../../../shared/types.ts'
import { Face, Kite } from '../Cast.tsx'
import { Icon } from '../icons.tsx'
import { FAMILY, KIND, PLATFORM, plural } from '../labels.ts'
import { Logo } from '../Logo.tsx'
import { Review } from '../Review.tsx'
import { go, Link } from '../router.tsx'
import { Split, waits } from '../Shell.tsx'
import { Empty, Loading, Problem } from '../ui.tsx'

interface Repeat { kind: FindingKind; value: string; matchId: number; accounts: Map<number, Account> }

/** Dor reports like a colleague would: what happened, who needs you, and one decision at a time. */
export function Dashboard({ o, error }: { o: Overview | null; error: string | null }) {
  if (!o) return error ? <Problem text={error} /> : <Loading />
  const review = o.matches.filter(m => m.status === 'pending'), waiting = o.conversations.filter(waits)
  const talked = o.conversations.filter(c => c.messageCount > 0).length
  const repeats = new Map<string, Repeat>()
  for (const m of o.matches) if (m.status !== 'rejected' && m.strength === 'exact') {
    const r = repeats.get(m.kind + m.value) ?? { kind: m.kind, value: m.value, matchId: m.id, accounts: new Map() }
    r.accounts.set(m.a.account.id, m.a.account).set(m.b.account.id, m.b.account); repeats.set(m.kind + m.value, r)
  }
  const list = [...repeats.values()].sort((a, b) => b.accounts.size - a.accounts.size)
  const live = o.connections.filter(c => c.status === 'connected').length
  const side = <div className="side-body">
    <h3>Given by more than one account</h3>
    {list.length ? <ul className="group">{list.map(r => <li key={r.kind + r.value}><Link to={`/matches?m=${r.matchId}`} className={`item ${FAMILY[r.kind]}`}><i className="tile"><Icon name={r.kind} size={19} /></i><span><b>{r.value}</b><small>{KIND[r.kind]}, {plural(r.accounts.size, 'account')}</small></span></Link></li>)}</ul> : <p className="quiet">No detail has come up twice yet.</p>}
    <h3>Platforms</h3>
    <Link to="/connections" className="group item"><span><b>{live} of {o.connections.length} connected</b><small>See what each one needs</small></span><Icon name="arrow" size={18} /></Link>
  </div>
  return (
    <Split name="Dor" face={s => <Kite size={s} />} note={<p>Summary of all chats</p>} side={side}>
      <div className="scroll" tabIndex={0} aria-label="Summary">
        {error && <Problem text={error} />}
        {!o.conversations.length ? <Empty title="No cases yet"><p>Create a case to name a suspect account, set the limits and approve the chat.</p><Link to="/cases/new" className="btn primary">New case</Link></Empty> : <div className="report">
          <p className="day">Test data with invented accounts. {o.model.note}</p>
          <p className="say-it">{plural(talked, 'suspect account')} {talked === 1 ? 'has' : 'have'} chatted so far and gave away <b>{plural(o.counts.findings, 'detail')}</b>.{list.length > 0 && <> {list.length === 1 ? 'One' : list.length} of them came from more than one account.</>}</p>
          <div className="say-it table"><table><thead><tr><th>Account</th><th>Gave away</th><th>Needs you</th></tr></thead><tbody>{o.conversations.map(c => (
            <tr key={c.id} onClick={() => go(`/conversations/${c.id}`)}><td><span><Face a={c.account} size={30} /><Link to={`/conversations/${c.id}`} onClick={e => e.stopPropagation()}>{c.account.handle}</Link></span></td><td>{c.findingCount || 'None'}{c.findingCount > 0 && <em className="unit"> {c.findingCount === 1 ? 'detail' : 'details'}</em>}</td><td className={waits(c) ? 'wait' : ''}>{c.status === 'awaiting_approval' ? 'Approve it' : c.status === 'paused' ? 'Resume it' : c.held ? 'Reply yourself' : 'No'}</td></tr>))}</tbody></table></div>
          {review.length ? <><p className="say-it">{review.length === 1 ? 'One pair of accounts gave the same detail. Please decide:' : <>{review.length} pairs of accounts gave the same detail. Here is the first. <Link to="/matches">See all {review.length}</Link></>}</p><Review key={review[0].id} m={review[0]} /></>
            : <p className="say-it">{waiting.length ? `Nothing to link. ${plural(waiting.length, 'chat')} ${waiting.length === 1 ? 'is' : 'are'} waiting for you.` : 'Nothing needs you right now.'}</p>}
        </div>}
      </div>
      <Finder o={o} />
    </Split>
  )
}

/** Looks through every account and every detail already found. */
function Finder({ o }: { o: Overview }) {
  const [q, setQ] = useState('')
  const plain = (s: string) => s.toLowerCase().replace(/[\s-]/g, ''), w = plain(q)
  const people = w ? o.conversations.filter(c => plain(c.account.handle + ' ' + c.account.displayName + ' ' + c.caseTitle).includes(w)).slice(0, 4) : []
  const details = w ? o.knots.filter(k => plain(k.value).includes(w)).slice(0, 6) : []
  const of = (id: number) => o.conversations.find(c => c.id === id)!
  return (
    <form className="composer" role="search" onSubmit={e => { e.preventDefault(); if (details[0]) go(`/conversations/${details[0].conversationId}?f=${details[0].findingId}`); else if (people[0]) go(`/conversations/${people[0].id}`) }}>
      {w && <div className="found" role="status">
        {people.map(c => <Link key={c.id} to={`/conversations/${c.id}`} className="item"><Face a={c.account} size={34} /><span><b>{c.account.handle}</b><small>{c.caseTitle}</small></span><Logo p={c.account.platform} size={24} /></Link>)}
        {details.map(k => <Link key={k.findingId} to={`/conversations/${k.conversationId}?f=${k.findingId}`} className={`item ${FAMILY[k.kind]}`}><i className="tile"><Icon name={k.kind} size={18} /></i><span><b>{k.value}</b><small>{KIND[k.kind]} from {of(k.conversationId).account.handle} on {PLATFORM[of(k.conversationId).account.platform]}</small></span></Link>)}
        {!people.length && !details.length && <p>No chat contains “{q}”.</p>}</div>}
      <div className="field"><Icon name="search" size={20} /><input id="find" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setQ('') }} placeholder="Find a phone number, UPI ID or account" aria-label="Find a phone number, UPI ID or account" autoComplete="off" /></div>
    </form>
  )
}
