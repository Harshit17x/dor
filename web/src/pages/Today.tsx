import type { Overview } from '../../../shared/types.ts'
import { Loom } from '../Loom.tsx'
import { Link } from '../router.tsx'
import { ago, plural } from '../labels.ts'
import { Icon } from '../icons.tsx'
import { Empty, Loading, On, Problem, Status, TestTag } from '../ui.tsx'

export function Today({ o, error }: { o: Overview | null; error: string | null }) {
  if (!o) return error ? <Problem text={error} /> : <Loading />
  if (!o.conversations.length) return <Empty title="No cases yet"><p>Create a case to name an account, set the limits and approve a conversation.</p><Link to="/cases/new" className="btn primary">New case</Link></Empty>
  const waiting = o.conversations.filter(c => c.status === 'awaiting_approval')
  const paused = o.conversations.filter(c => c.status === 'paused')
  const pending = o.matches.filter(m => m.status === 'pending')
  const live = o.connections.filter(c => c.status === 'connected').length
  const todo = waiting.length + pending.length + paused.length
  return (
    <>
      <header className="hero">
        <img src="/photos/skyline.jpg" alt="" />
        <div className="hero-text">
          <h1>{todo ? `${plural(todo, 'item')} ${todo === 1 ? 'needs' : 'need'} your decision` : 'Nothing needs a decision'}</h1>
          <p>{plural(o.counts.active, 'conversation')} active, {plural(o.counts.findings, 'finding')} recorded, {o.counts.unverified} not checked yet.</p>
        </div>
        <Link to="/cases/new" className="btn on-photo"><Icon name="plus" />New case</Link>
      </header>
      {error && <Problem text={error} />}
      <div className="today">
        <div className="stack">
        <section className="card"><Loom conversations={o.conversations} knots={o.knots} matches={o.matches} /></section>
        <section className="card talks">
          <h2>Conversations</h2>
          <ul>{o.conversations.map(c => (
            <li key={c.id}><Link to={`/conversations/${c.id}`}>
              <span className="who"><b>{c.account.handle}</b><small><On p={c.account.platform} /></small></span>
              <span className="last">{c.lastMessage ? <>{c.lastMessage.author !== 'suspect' && <em>{c.lastMessage.author === 'ai' ? 'AI: ' : 'You: '}</em>}{c.lastMessage.text}</> : 'No messages yet'}</span>
              <span className="nums">{c.findingCount ? plural(c.findingCount, 'finding') : ''}</span>
              <Status s={c.status} /><time>{c.lastMessage ? ago(c.lastMessage.at) : ''}</time>
            </Link></li>))}
          </ul>
        </section>
        </div>
        <aside className="stack">
        <section className="card needs">
          <h2>Needs you</h2>
          {todo === 0 && <p className="quiet">New approvals and matches will show here.</p>}
          <ul>
            {waiting.map(c => <li key={'w' + c.id}><Link to={`/conversations/${c.id}`}><Icon name="shield" /><span><b>Approve {c.account.handle}</b><small>{c.caseTitle}</small></span><Icon name="arrow" size={15} /></Link></li>)}
            {paused.map(c => <li key={'p' + c.id}><Link to={`/conversations/${c.id}`}><Icon name="pause" /><span><b>{c.account.handle} is paused</b><small>{c.caseTitle}</small></span><Icon name="arrow" size={15} /></Link></li>)}
            {pending.slice(0, 5).map(m => <li key={'m' + m.id}><Link to={`/matches?m=${m.id}`}><Icon name="matches" /><span><b className="mono">{m.strength === 'exact' ? m.a.quote.slice(m.a.start, m.a.end) : m.value}</b><small>{m.a.account.handle} and {m.b.account.handle}</small></span><Icon name="arrow" size={15} /></Link></li>)}
          </ul>
          {pending.length > 5 && <Link to="/matches" className="more">See all {pending.length} matches</Link>}
        </section>
        <section className="card system">
          <h2>System</h2>
          <dl>
            <div><dt>Platforms</dt><dd>{live ? `${live} of ${o.connections.length} live` : 'None live yet'}</dd></div>
            <div><dt>AI replies</dt><dd>{o.model.ready ? 'On' : 'Off'}</dd></div>
            <div><dt>Case records</dt><dd><TestTag /></dd></div>
          </dl>
          <p className="quiet">{o.model.note}</p>
          <Link to="/connections" className="more">See what each platform needs</Link>
        </section>
        </aside>
      </div>
    </>
  )
}
