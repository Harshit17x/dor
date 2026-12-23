import { useState } from 'react'
import type { Account, FindingKind, Overview } from '../../../shared/types.ts'
import { Face, Mark } from '../Cast.tsx'
import { Icon } from '../icons.tsx'
import { FAMILY, KIND, PLATFORM, plural, say } from '../labels.ts'
import { Logo } from '../Logo.tsx'
import { Review } from '../Review.tsx'
import { useCan } from '../me.tsx'
import { go, Link } from '../router.tsx'
import { Split, waits } from '../Shell.tsx'
import { Empty, Loading, Problem } from '../ui.tsx'

interface Repeat { kind: FindingKind; value: string; matchId: number; accounts: Map<number, Account> }

/** Dor reports like a colleague would: what happened, who needs you, and one decision at a time. */
export function Dashboard({ o, error }: { o: Overview | null; error: string | null }) {
  const can = useCan()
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
    <h3>Ek se zyada accounts ne diya</h3>
    {list.length ? <ul className="group">{list.map(r => <li key={r.kind + r.value}><Link to={`/matches?m=${r.matchId}`} className={`item ${FAMILY[r.kind]}`}><i className="tile"><Icon name={r.kind} size={19} /></i><span><b>{r.value}</b><small>{KIND[r.kind]}, {plural(r.accounts.size, 'account')}</small></span></Link></li>)}</ul> : <p className="quiet">Abhi koi detail do baar nahi mili.</p>}
    <h3>Platforms</h3>
    <Link to="/connections" className="group item"><span><b>{o.connections.length} mein se {live} connected</b><small>Kise kya chahiye, dekhein</small></span><Icon name="arrow" size={18} /></Link>
  </div>
  return (
    <Split name="Dor" face={s => <Mark size={s} />} note={<p>Saari chats ka haal</p>} side={side}>
      <div className="scroll" tabIndex={0} aria-label="Summary">
        {error && <Problem text={error} />}
        {!o.conversations.length ? <Empty title="Abhi koi case nahi"><p>Case banayein, suspect account jodein, limit set karein aur chat approve karein.</p>{can && <Link to="/cases/new" className="btn primary">Naya case</Link>}</Empty> : <div className="report">
          <p className="day">Test data hai, accounts banaye hue hain. {say(o.model.note)}</p>
          <p className="say-it">Ab tak {plural(talked, 'suspect account')} se chat hui, aur <b>{plural(o.counts.findings, 'detail')}</b> mili.{list.length > 0 && <> Inmein se {list.length} ek se zyada accounts ne di.</>}</p>
          <div className="say-it table"><table><thead><tr><th>Account</th><th>Kya mila</th><th>Aapka kaam</th></tr></thead><tbody>{o.conversations.map(c => (
            <tr key={c.id} onClick={() => go(`/conversations/${c.id}`)}><td><span><Face a={c.account} size={30} /><Link to={`/conversations/${c.id}`} onClick={e => e.stopPropagation()}>{c.account.handle}</Link></span></td><td>{c.findingCount}{c.findingCount > 0 && <em className="unit"> detail</em>}</td><td className={waits(c) ? 'wait' : ''}>{c.status === 'awaiting_approval' ? 'Approve' : c.status === 'paused' ? 'Chalu karein' : c.held ? 'Khud reply' : 'Nahi'}</td></tr>))}</tbody></table></div>
          {review.length ? <><p className="say-it">{review.length === 1 ? 'Accounts ki ek jodi ne same detail di. Faisla karein:' : <>Accounts ki {review.length} jodiyon ne same detail di. Pehli ye hai. <Link to="/matches">Saari {review.length} dekhein</Link></>}</p><Review key={review[0].id} m={review[0]} /></>
            : <p className="say-it">{waiting.length ? `Jodne ko kuch nahi. ${plural(waiting.length, 'chat')} aapke intezaar mein.` : 'Abhi aapke liye koi kaam nahi.'}</p>}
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
        {details.map(k => <Link key={k.findingId} to={`/conversations/${k.conversationId}?f=${k.findingId}`} className={`item ${FAMILY[k.kind]}`}><i className="tile"><Icon name={k.kind} size={18} /></i><span><b>{k.value}</b><small>{KIND[k.kind]}, {PLATFORM[of(k.conversationId).account.platform]} par {of(k.conversationId).account.handle} se</small></span></Link>)}
        {!people.length && !details.length && <p>“{q}” kisi chat mein nahi mila.</p>}</div>}
      <div className="field"><Icon name="search" size={20} /><input id="find" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setQ('') }} placeholder="Phone number, UPI ID ya account khojein" aria-label="Phone number, UPI ID ya account khojein" autoComplete="off" /></div>
    </form>
  )
}
