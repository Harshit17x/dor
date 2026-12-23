import { useEffect, useState } from 'react'
import type { Match, MatchSide, Verification } from '../../../shared/types.ts'
import { api, useData } from '../api.ts'
import { FAMILY, fmtFull, KIND } from '../labels.ts'
import { Icon } from '../icons.tsx'
import { Link, usePath } from '../router.tsx'
import { Empty, Loading, On, Problem, Quote, useAction } from '../ui.tsx'

export function Matches() {
  const { data, error } = useData<Match[]>('/matches')
  const wanted = Number(new URLSearchParams(usePath().split('?')[1]).get('m')) || null
  const [tab, setTab] = useState<Verification | null>(null)
  const ready = !!data
  useEffect(() => { if (ready && wanted) document.getElementById(`match${wanted}`)?.scrollIntoView({ block: 'center' }) }, [ready, wanted])
  if (!data) return error ? <Problem text={error} /> : <Loading />
  const view = tab ?? data.find(m => m.id === wanted)?.status ?? 'pending'
  const n = (s: Verification) => data.filter(m => m.status === s).length
  const list = data.filter(m => m.status === view)
  return (
    <>
      <header className="page-head"><div><h1>Matches</h1><p>A shared identifier is a lead. It does not prove that one person runs both accounts.</p></div>
        <div className="seg" role="group" aria-label="Show">{(['pending', 'accepted', 'rejected'] as Verification[]).map(s => <button key={s} aria-pressed={view === s} onClick={() => setTab(s)}>{s === 'pending' ? 'To review' : s === 'accepted' ? 'Accepted' : 'Rejected'} {n(s)}</button>)}</div></header>
      {error && <Problem text={error} />}
      {!list.length && <Empty title={view === 'pending' ? 'No matches to review' : `Nothing ${view} yet`}>{view === 'pending' && <p>New ones appear when two accounts share an identifier.</p>}</Empty>}
      <ul className="matches">{list.map(m => <Item key={m.id} m={m} on={m.id === wanted} />)}</ul>
    </>
  )
}
function Side({ s }: { s: MatchSide }) {
  return <div className="match-side"><p><Link to={`/accounts/${s.account.id}`}><b>{s.account.handle}</b></Link><On p={s.account.platform} /></p><Quote text={s.quote} start={s.start} end={s.end} /><Link className="src" to={`/conversations/${s.conversationId}?f=${s.findingId}`}>{fmtFull(s.at)}, {s.caseRef}</Link></div>
}
export function Item({ m, on }: { m: Match; on?: boolean }) {
  const { busy, error, act } = useAction()
  const decide = (status: Verification) => act(() => api(`/matches/${m.id}`, { method: 'PATCH', body: { status } }))
  return (
    <li id={`match${m.id}`} className={`card match ${FAMILY[m.kind]} ${m.strength} ${on ? 'on' : ''}`}>
      <div className="match-pair"><Side s={m.a} />
        <div className="match-link"><svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 20C30 2 70 38 100 20" vectorEffect="non-scaling-stroke" /></svg><span>{KIND[m.kind]}</span><b>{m.strength === 'exact' ? 'Exact match' : 'Similar only'}</b></div>
        <Side s={m.b} /></div>
      <div className="match-foot"><p>{m.reason}</p>
        {m.status === 'pending' ? <><button className="btn small" disabled={busy} onClick={() => decide('rejected')}><Icon name="cross" size={15} />Reject</button><button className="btn small primary" disabled={busy} onClick={() => decide('accepted')}><Icon name="check" size={15} />Accept link</button></>
          : <button className="btn small ghost" disabled={busy} onClick={() => decide('pending')}>Undo</button>}</div>
      {error && <Problem text={error} />}
    </li>
  )
}
