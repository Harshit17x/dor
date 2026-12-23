import { useEffect, useState } from 'react'
import type { Match, Verification } from '../../../shared/types.ts'
import { useData } from '../api.ts'
import { still } from '../motion.ts'
import { decide, Pair } from '../Pair.tsx'
import { Icon } from '../icons.tsx'
import { usePath } from '../router.tsx'
import { Empty, Loading, Problem, useAction } from '../ui.tsx'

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
        <div className="seg" role="group" aria-label="Show">{(['pending', 'accepted', 'rejected'] as Verification[]).map(s => <button key={s} aria-pressed={view === s} onClick={() => setTab(s)}>{s === 'pending' ? 'To review' : s === 'accepted' ? 'Tied' : 'Cut'} {n(s)}</button>)}</div></header>
      {error && <Problem text={error} />}
      {!list.length && <Empty title={view === 'pending' ? 'No matches to review' : `Nothing ${view === 'accepted' ? 'tied' : 'cut'} yet`}>{view === 'pending' && <p>New ones appear when two accounts share an identifier.</p>}</Empty>}
      <ul className="matches">{list.map(m => <Item key={m.id} m={m} on={m.id === wanted} />)}</ul>
    </>
  )
}
export function Item({ m, on }: { m: Match; on?: boolean }) {
  const [to, setTo] = useState<Verification | null>(null)
  const { error, act } = useAction()
  const choose = async (status: Verification) => {
    if (to) return
    setTo(status)
    // Let the thread finish tying or parting before the row moves to its new list.
    await new Promise(r => setTimeout(r, status === 'pending' || still() ? 0 : 900))
    await act(() => decide(m.id, status)); setTo(null)
  }
  return (
    <li id={`match${m.id}`} className={`match ${on ? 'on' : ''}`}>
      <Pair m={m} state={to ?? m.status} />
      <div className="match-foot"><p>{m.reason}</p>
        {m.status === 'pending' ? <><button className="btn" disabled={!!to} onClick={() => choose('rejected')}><Icon name="cut" />Cut</button><button className="btn primary" disabled={!!to} onClick={() => choose('accepted')}><Icon name="knot" />Tie</button></>
          : <button className="btn ghost" disabled={!!to} onClick={() => choose('pending')}>Undo</button>}</div>
      {error && <Problem text={error} />}
    </li>
  )
}
