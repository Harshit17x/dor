import type { Account, FindingKind, Overview } from '../../../shared/types.ts'
import { Review } from '../Review.tsx'
import { Link } from '../router.tsx'
import { ago, FAMILY, KIND, plural } from '../labels.ts'
import { Badge, Icon } from '../icons.tsx'
import { Count, Empty, Loading, Problem, Status } from '../ui.tsx'

interface Repeat { kind: FindingKind; value: string; matchId: number; accounts: Map<number, Account> }

export function Dashboard({ o, error }: { o: Overview | null; error: string | null }) {
  if (!o) return error ? <Problem text={error} /> : <Loading />
  if (!o.conversations.length) return <Empty title="No cases yet"><p>Create a case to name a suspect account, set the limits and approve the chat.</p><Link to="/cases/new" className="btn primary">New case</Link></Empty>
  const waiting = o.conversations.filter(c => c.status === 'awaiting_approval' || c.status === 'paused')
  const review = o.matches.filter(m => m.status === 'pending')
  const talked = o.conversations.filter(c => c.messageCount > 0).length
  const repeats = new Map<string, Repeat>()
  for (const m of o.matches) if (m.status !== 'rejected' && m.strength === 'exact') {
    const r = repeats.get(m.kind + m.value) ?? { kind: m.kind, value: m.value, matchId: m.id, accounts: new Map() }
    r.accounts.set(m.a.account.id, m.a.account).set(m.b.account.id, m.b.account); repeats.set(m.kind + m.value, r)
  }
  const list = [...repeats.values()].sort((a, b) => b.accounts.size - a.accounts.size)
  return (
    <>
      {error && <Problem text={error} />}
      <header className="page-head"><div><h1>Dashboard</h1><p>Everything here is test data with invented accounts. {o.model.note}</p></div></header>
      <ul className="flow">
        <li><b><Count to={talked} /></b><span>suspect accounts chatted with</span></li>
        <li><b><Count to={o.counts.findings} /></b><span>details they gave away</span></li>
        <li><b><Count to={list.length} /></b><span>details used by more than one account</span></li>
      </ul>
      <div className="dash">
        <section><div className="sec-head"><h2>Needs your decision</h2>{review.length > 1 && <Link to="/matches">See all {review.length}</Link>}</div>
          {review.length ? <Review key={review[0].id} m={review[0]} /> : <div className="done"><Icon name="check" size={30} /><h3>Nothing to decide</h3><p>You will see a card here when two accounts give the same detail.</p></div>}
        </section>
        <aside>
          <section><h2>Details that keep repeating</h2>
            {list.length ? <ul className="repeats">{list.map(r => <li key={r.kind + r.value}><Link to={`/matches?m=${r.matchId}`} className={FAMILY[r.kind]}><i className="tile"><Icon name={r.kind} size={20} /></i><span><b>{r.value}</b><small>{KIND[r.kind]}, given by {plural(r.accounts.size, 'account')}</small></span><span className="stackd">{[...r.accounts.values()].map(a => <Badge key={a.id} p={a.platform} size={30} />)}</span></Link></li>)}</ul> : <p className="quiet">No detail has come up twice yet.</p>}</section>
          <section><h2>Chats waiting for you</h2>
            {waiting.length ? <ul className="repeats">{waiting.map(c => <li key={c.id}><Link to={`/conversations/${c.id}`}><Badge p={c.account.platform} /><span><b>{c.account.handle}</b><small>{c.status === 'paused' ? 'Paused. Resume when you are ready' : 'Approve it to begin'}</small></span><Icon name="arrow" size={18} /></Link></li>)}</ul> : <p className="quiet">No chat is waiting.</p>}</section>
        </aside>
      </div>
      <section className="chats"><h2>All chats</h2>
        <ul>{o.conversations.map(c => (
          <li key={c.id}><Link to={`/conversations/${c.id}`}><Badge p={c.account.platform} />
            <span className="who"><b>{c.account.handle}</b><small>{c.caseTitle}</small></span>
            <span className="last">{c.lastMessage ? c.lastMessage.text : 'No messages yet'}</span>
            <span className="num">{plural(c.findingCount, 'detail')}</span><Status s={c.status} /><time>{c.lastMessage ? ago(c.lastMessage.at) : ''}</time></Link></li>))}</ul></section>
    </>
  )
}
