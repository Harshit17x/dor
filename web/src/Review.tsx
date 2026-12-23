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
    <Quote text={s.quote} start={s.start} end={s.end} /><Link className="src" to={`/conversations/${s.conversationId}?f=${s.findingId}`}>See it in the chat, {fmtFull(s.at)}</Link></div>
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
      <header><small><Icon name={m.kind} size={18} />{m.strength === 'exact' ? `Both accounts gave this ${KIND[m.kind] === 'UPI ID' ? 'UPI ID' : KIND[m.kind].toLowerCase()}` : `These accounts gave a similar ${KIND[m.kind] === 'UPI ID' ? 'UPI ID' : KIND[m.kind].toLowerCase()}, not the same one`}</small><h3>{m.value}</h3></header>
      <div className="halves"><Side s={m.a} /><span className="join" aria-hidden="true"><Icon name={state === 'rejected' ? 'cross' : state === 'accepted' ? 'check' : 'matches'} size={20} /></span><Side s={m.b} /></div>
      <footer>{m.status === 'pending'
        ? <><p>Are these accounts connected?</p><button className="opt yes" disabled={!!to} onClick={() => choose('accepted')}><i><Icon name="matches" size={17} /></i>Yes, link them</button><button className="opt" disabled={!!to} onClick={() => choose('rejected')}><i><Icon name="cross" size={17} /></i>No, not related</button></>
        : <><p>{m.status === 'accepted' ? 'You linked these accounts.' : 'You marked these as not related.'}</p><button className="btn" disabled={!!to} onClick={() => choose('pending')}>Undo</button></>}</footer>
      {error && <Problem text={error} />}
    </article>
  )
}
