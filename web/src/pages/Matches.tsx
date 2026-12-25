import { useEffect, useState } from 'react'
import type { Match, Verification } from '../../../shared/types.ts'
import { useData } from '../api.ts'
import { Review } from '../Review.tsx'
import { bring } from '../motion.ts'
import { usePath } from '../router.tsx'
import { Empty, Loading, Problem } from '../ui.tsx'
import { t } from '../lang.tsx'

const TAB: Record<Verification, string> = { pending: t('To decide', 'Faisla baaki'), accepted: t('Linked', 'Jude hue'), rejected: t('Separate', 'Alag') }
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
      <header className="page-head"><div><h1>{t('Linked accounts', 'Jude hue accounts')}</h1><p>{t('These accounts gave the same detail in different chats. This is a lead, not proof that one person runs both.', 'In accounts ne alag chats mein same detail di. Ye ek suraag hai, saboot nahi ki dono ko ek hi insaan chalata hai.')}</p></div></header>
      <div className="seg" role="group" aria-label={t('Show', 'Dikhayein')}>{(Object.keys(TAB) as Verification[]).map(s => <button key={s} aria-pressed={view === s} onClick={() => setTab(s)}>{TAB[s]} <span>{data.filter(m => m.status === s).length}</span></button>)}</div>
      {error && <Problem text={error} />}
      {!list.length && <Empty title={view === 'pending' ? t('Nothing to decide', 'Koi faisla baaki nahi') : view === 'accepted' ? t('No accounts linked yet', 'Abhi koi account nahi joda') : t('None marked as separate', 'Kisi ko alag nahi bataya')}>{view === 'pending' && <p>{t('When two accounts give the same detail, they will show here.', 'Jab do accounts same detail denge, wo yahan dikhenge.')}</p>}</Empty>}
      <div className="reviews">{list.map(m => <Review key={m.id} m={m} />)}</div>
    </>
  )
}
