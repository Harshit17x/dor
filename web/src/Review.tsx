import { useState } from 'react'
import type { Match, MatchSide, Verification } from '../../shared/types.ts'
import { api } from './api.ts'
import { FAMILY, fmtFull, KIND, PLATFORM } from './labels.ts'
import { Face } from './Cast.tsx'
import { Icon } from './icons.tsx'
import { still } from './motion.ts'
import { Link } from './router.tsx'
import { Problem, Quote, useAction } from './ui.tsx'

const Side = ({ s }: { s: MatchSide }) => (
  <div className="side-a"><p className="side-who"><Face a={s.account} size={40} /><span><Link to={`/accounts/${s.account.id}`}>{s.account.handle}</Link><small>{PLATFORM[s.account.platform]}</small></span></p>
    <Quote text={s.quote} start={s.start} end={s.end} /><Link className="src" to={`/conversations/${s.conversationId}?f=${s.findingId}`}>Chat mein dekhein, {fmtFull(s.at)}</Link></div>
)
/** One question: are these two accounts connected? Yes joins the halves, no pushes them apart. */
export function Review({ m, onDone, stay }: { m: Match; onDone?: () => void; stay?: boolean }) {
  const [to, setTo] = useState<Verification | null>(null)
  const { error, act } = useAction()
  const choose = async (status: Verification) => {
    if (to) return
    setTo(status)
    // Show the answer before the card moves on.
    await new Promise(r => setTimeout(r, status === 'pending' || still() ? 0 : 950))
    const ok = await act(() => api(`/matches/${m.id}`, { method: 'PATCH', body: { status } }))
    setTo(null); if (ok) onDone?.()
  }
  const state = to ?? m.status
  return (
    <article id={`match${m.id}`} className={`review ${FAMILY[m.kind]} is-${state} ${to && !stay ? 'going' : ''}`}>
      <header><small><Icon name={m.kind} size={18} />{m.strength === 'exact' ? `${KIND[m.kind]}: dono accounts ne yahi diya` : `${KIND[m.kind]}: milta-julta hai, same nahi`}</small><h3>{m.value}</h3></header>
      <div className="halves"><Side s={m.a} /><span className="join" aria-hidden="true"><Icon name={state === 'rejected' ? 'cross' : state === 'accepted' ? 'check' : 'matches'} size={20} /></span><Side s={m.b} /></div>
      <footer>{m.status === 'pending'
        ? <><p>Kya ye accounts jude hue hain?</p><button className="opt yes" disabled={!!to} onClick={() => choose('accepted')}><i><Icon name="matches" size={17} /></i>Haan, jodein</button><button className="opt" disabled={!!to} onClick={() => choose('rejected')}><i><Icon name="cross" size={17} /></i>Nahi, alag hain</button></>
        : <><p>{m.status === 'accepted' ? 'Aapne in accounts ko joda.' : 'Aapne inhe alag bataya.'}</p><button className="btn" disabled={!!to} onClick={() => choose('pending')}>Wapas lein</button></>}</footer>
      {error && <Problem text={error} />}
    </article>
  )
}
