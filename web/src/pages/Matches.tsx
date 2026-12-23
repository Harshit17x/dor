import { useEffect, useState } from 'react'
import type { Match, Verification } from '../../../shared/types.ts'
import { useData } from '../api.ts'
import { Review } from '../Review.tsx'
import { bring } from '../motion.ts'
import { usePath } from '../router.tsx'
import { Empty, Loading, Problem } from '../ui.tsx'

const TAB: Record<Verification, string> = { pending: 'To review', accepted: 'Linked', rejected: 'Not related' }
export function Matches() {
  const { data, error } = useData<Match[]>('/matches')
  const wanted = Number(new URLSearchParams(usePath().split('?')[1]).get('m')) || null
  const [tab, setTab] = useState<Verification | null>(null)
  const ready = !!data
  useEffect(() => { if (ready && wanted) bring(document.getElementById(`match${wanted}`)) }, [ready, wanted])
  if (!data) return error ? <Problem text={error} /> : <Loading />
  const view = tab ?? data.find(m => m.id === wanted)?.status ?? 'pending'
  const list = data.filter(m => m.status === view)
  return (
    <>
      <header className="page-head"><div><h1>Linked accounts</h1><p>These accounts gave the same detail in different chats. That is a lead, not proof that one person runs both.</p></div></header>
      <div className="seg" role="group" aria-label="Show">{(Object.keys(TAB) as Verification[]).map(s => <button key={s} aria-pressed={view === s} onClick={() => setTab(s)}>{TAB[s]} <span>{data.filter(m => m.status === s).length}</span></button>)}</div>
      {error && <Problem text={error} />}
      {!list.length && <Empty title={view === 'pending' ? 'Nothing to review' : view === 'accepted' ? 'No linked accounts yet' : 'Nothing marked as not related'}>{view === 'pending' && <p>New ones appear when two accounts give the same detail.</p>}</Empty>}
      <div className="reviews">{list.map(m => <Review key={m.id} m={m} />)}</div>
    </>
  )
}
