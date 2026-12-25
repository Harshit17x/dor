import { useState } from 'react'
import type { Match, MatchSide, Verification } from '../../shared/types.ts'
import { api } from './api.ts'
import { FAMILY, fmtFull, KIND, PLATFORM } from './labels.ts'
import { Face } from './Cast.tsx'
import { Icon } from './icons.tsx'
import { still } from './motion.ts'
import { useCan } from './me.tsx'
import { Link } from './router.tsx'
import { Problem, Quote, useAction } from './ui.tsx'
import { t } from './lang.tsx'

const Side = ({ s }: { s: MatchSide }) => (
  <div className="side-a"><p className="side-who"><Face a={s.account} size={40} /><span><Link to={`/accounts/${s.account.id}`}>{s.account.handle}</Link><small>{PLATFORM[s.account.platform]}</small></span></p>
    <Quote text={s.quote} start={s.start} end={s.end} /><Link className="src" to={`/conversations/${s.conversationId}?f=${s.findingId}`}>{t(`See it in the chat, ${fmtFull(s.at)}`, `Chat mein dekhein, ${fmtFull(s.at)}`)}</Link></div>
)
/** One question: are these two accounts connected? Yes joins the halves, no pushes them apart. */
export function Review({ m, onDone, stay }: { m: Match; onDone?: () => void; stay?: boolean }) {
  const [to, setTo] = useState<Verification | null>(null)
  const { error, act } = useAction(), can = useCan()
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
      <header><small><Icon name={m.kind} size={18} />{m.strength === 'exact' ? t(`${KIND[m.kind]}: both accounts gave this`, `${KIND[m.kind]}: dono accounts ne yahi diya`) : t(`${KIND[m.kind]}: similar, not the same`, `${KIND[m.kind]}: milta-julta hai, same nahi`)}</small><h3>{m.value}</h3></header>
      <div className="halves"><Side s={m.a} /><span className="join" aria-hidden="true"><Icon name={state === 'rejected' ? 'cross' : state === 'accepted' ? 'check' : 'matches'} size={20} /></span><Side s={m.b} /></div>
      <footer>{!can ? <p>{m.status === 'accepted' ? t('An investigator linked these accounts.', 'Investigator ne in accounts ko joda.') : m.status === 'rejected' ? t('An investigator marked these as separate.', 'Investigator ne inhe alag bataya.') : t("Waiting for an investigator's decision.", 'Investigator ka faisla baaki hai.')}</p> : m.status === 'pending'
        ? <><p>{t('Are these accounts linked?', 'Kya ye accounts jude hue hain?')}</p><button className="opt yes" disabled={!!to} onClick={() => choose('accepted')}><i><Icon name="matches" size={17} /></i>{t('Yes, link them', 'Haan, jodein')}</button><button className="opt" disabled={!!to} onClick={() => choose('rejected')}><i><Icon name="cross" size={17} /></i>{t('No, separate', 'Nahi, alag hain')}</button></>
        : <><p>{m.status === 'accepted' ? t('These accounts are linked.', 'Ye accounts jude hue hain.') : t('These accounts are separate.', 'Ye accounts alag hain.')}</p><button className="btn" disabled={!!to} onClick={() => choose('pending')}>{t('Undo', 'Wapas lein')}</button></>}</footer>
      {error && <Problem text={error} />}
    </article>
  )
}
