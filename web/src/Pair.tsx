import { useState } from 'react'
import type { Match, MatchSide, Verification } from '../../shared/types.ts'
import { api } from './api.ts'
import { FAMILY, fmtFull, KIND } from './labels.ts'
import { Icon } from './icons.tsx'
import { still } from './motion.ts'
import { Link } from './router.tsx'
import { On, Problem, Quote, useAction } from './ui.tsx'

function Side({ s }: { s: MatchSide }) {
  return <div className="side-a"><p className="side-who"><Link to={`/accounts/${s.account.id}`}>{s.account.handle}</Link><On p={s.account.platform} /></p><Quote text={s.quote} start={s.start} end={s.end} /><Link className="src" to={`/conversations/${s.conversationId}?f=${s.findingId}`}>{fmtFull(s.at)}, {s.caseRef}</Link></div>
}
/** Two quotes and the thread between them. Accepting ties the thread; rejecting cuts it. */
export function Pair({ m, state }: { m: Match; state: Verification }) {
  return (
    <div className={`pair ${FAMILY[m.kind]} ${m.strength} is-${state}`}>
      <Side s={m.a} />
      <div className="tie"><span>{KIND[m.kind]}</span>
        <svg viewBox="0 0 180 90" aria-hidden="true">
          <g className="slack"><path d="M4 30C50 74 130 74 176 30" /></g>
          <path className="taut" pathLength="1" d="M4 40H74C98 40 108 22 92 18S72 34 88 48s34-2 18-8H176" />
          <g className="cut l"><path d="M4 30C30 50 56 62 80 62" /><path d="M80 62l7-5M80 62l8 1M80 62l6 6" /></g>
          <g className="cut r"><path d="M176 30C150 50 124 62 100 62" /><path d="M100 62l-7-5M100 62l-8 1M100 62l-6 6" /></g>
        </svg><b>{m.strength === 'exact' ? 'Exact match' : 'Similar only'}</b></div>
      <Side s={m.b} />
    </div>
  )
}
export const decide = (id: number, status: Verification) => api(`/matches/${id}`, { method: 'PATCH', body: { status } })

/** Undecided matches as a stack: read one, decide, and the next comes up. */
export function Deck({ list }: { list: Match[] }) {
  const [leaving, setLeaving] = useState<{ m: Match; to: Verification } | null>(null)
  const { error, act } = useAction()
  const queue = list.filter(m => m.id !== leaving?.m.id)
  const top = leaving?.m ?? queue[0]
  const choose = async (to: Verification) => {
    if (leaving || !top) return
    setLeaving({ m: top, to })
    const [ok] = await Promise.all([act(() => decide(top.id, to)), new Promise(r => setTimeout(r, still() ? 0 : 1050))])
    setLeaving(null)
    return ok
  }
  if (!top) return <div className="deck-done"><svg viewBox="0 0 220 60" aria-hidden="true"><path pathLength="1" d="M2 34H92C120 34 130 12 110 8S88 26 106 42s42-2 22-8H218" /></svg><h2>Every match is reviewed</h2><p>New ones appear when two accounts share an identifier.</p></div>
  const behind = queue.filter(m => m.id !== top.id).length
  return (
    <div className="deck">
      <div className="deck-head"><h2>Same person, or a coincidence?</h2><p>{list.length} to review. A shared identifier is a lead, not proof.</p></div>
      <div className="deck-stack">
        {behind > 1 && <i className="under two" />}{behind > 0 && <i className="under" />}
        <article key={top.id} className={`deck-card ${leaving ? 'go-' + leaving.to : ''}`}>
          <Pair m={top} state={leaving?.to ?? 'pending'} />
          <p className="reasoning">{top.reason}</p>
          <div className="deck-acts"><button className="btn big" disabled={!!leaving} onClick={() => choose('rejected')}><Icon name="cut" size={20} />Cut the link</button><button className="btn big primary" disabled={!!leaving} onClick={() => choose('accepted')}><Icon name="knot" size={20} />Tie them together</button></div>
        </article>
      </div>
      {error && <Problem text={error} />}
    </div>
  )
}
