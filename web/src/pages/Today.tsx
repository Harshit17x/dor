import type { Overview } from '../../../shared/types.ts'
import { Loom } from '../Loom.tsx'
import { Deck } from '../Pair.tsx'
import { Link } from '../router.tsx'
import { ago, plural } from '../labels.ts'
import { Icon, Weave } from '../icons.tsx'
import { Empty, Loading, On, Problem, Status } from '../ui.tsx'

export function Today({ o, error }: { o: Overview | null; error: string | null }) {
  if (!o) return error ? <Problem text={error} /> : <Loading />
  if (!o.conversations.length) return <Empty title="No cases yet"><p>Create a case to name an account, set the limits and approve a conversation.</p><Link to="/cases/new" className="btn primary">New case</Link></Empty>
  const waiting = o.conversations.filter(c => c.status === 'awaiting_approval' || c.status === 'paused')
  const pending = o.matches.filter(m => m.status === 'pending')
  const shared = new Set(o.matches.filter(m => m.status !== 'rejected' && m.strength === 'exact').map(m => m.kind + m.value)).size
  const talking = o.conversations.filter(c => c.messageCount > 0).length
  return (
    <>
      {error && <Problem text={error} />}
      <Loom conversations={o.conversations} knots={o.knots} matches={o.matches}
        title={shared ? `${plural(shared, 'identifier')} ${shared === 1 ? 'ties' : 'tie'} these accounts together` : 'No accounts are linked yet'}
        note={`${plural(talking, 'conversation')}, ${plural(o.counts.findings, 'disclosure')}. All of it is test data. ${matchMedia('(hover: none)').matches ? 'Touch the strings.' : 'Run your cursor across the strings.'}`} />
      <div className="under-stage">
        <section><Deck list={pending} /></section>
        <aside>
          <h2>Waiting for you</h2>
          {!waiting.length && <p className="quiet">No conversation needs approval.</p>}
          <ul className="waiting">{waiting.map(c => <li key={c.id}><Link to={`/conversations/${c.id}`}><Weave seed={c.account.handle} size={44} /><span><b>{c.account.handle}</b><small>{c.status === 'paused' ? 'Paused, ready to resume' : 'Needs approval to begin'}</small></span><Icon name="arrow" size={20} /></Link></li>)}</ul>
          <p className="ai-note">{o.model.note}</p>
        </aside>
      </div>
      <section className="talks"><h2>All conversations</h2>
        <ul>{o.conversations.map((c, i) => (
          <li key={c.id} style={{ animationDelay: `${i * 50}ms` }}><Link to={`/conversations/${c.id}`}>
            <b>{c.account.handle}</b><On p={c.account.platform} />
            <span className="last">{c.lastMessage ? <>{c.lastMessage.author !== 'suspect' && <em>{c.lastMessage.author === 'ai' ? 'AI: ' : 'You: '}</em>}{c.lastMessage.text}</> : 'No messages yet'}</span>
            <Status s={c.status} /><time>{c.lastMessage ? ago(c.lastMessage.at) : ''}</time>
          </Link></li>))}</ul></section>
    </>
  )
}
