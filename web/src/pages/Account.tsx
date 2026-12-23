import type { AccountProfile } from '../../../shared/types.ts'
import { useData } from '../api.ts'
import { BASIS, FAMILY, FAMILY_NAME, fmtFull, KIND, say, VERDICT, type Family } from '../labels.ts'
import { Face } from '../Cast.tsx'
import { Icon } from '../icons.tsx'
import { Link } from '../router.tsx'
import { Loading, On, Pattern, Problem, Quote, Status } from '../ui.tsx'
import { Review } from '../Review.tsx'

export function AccountPage({ id }: { id: number }) {
  const { data: p, error } = useData<AccountProfile>(`/accounts/${id}`)
  if (!p) return error ? <Problem text={error} /> : <Loading />
  const kept = p.findings.filter(f => f.verification !== 'rejected')
  return (
    <>
      <header className="page-head"><div className="who-head"><Face a={p.account} size={76} /><div><h1>{p.account.handle}</h1><p><On p={p.account.platform} /><Link to={`/cases/${p.account.caseId}`}>{p.caseTitle}</Link>{p.account.displayName && <span>“{p.account.displayName}” naam dikhta hai</span>}</p></div></div>
        {p.conversations.map(c => <Link key={c.id} to={`/conversations/${c.id}`} className="btn">Chat kholein <Status s={c.status} /></Link>)}</header>
      <p className="caution">Ye account ke baare mein suraag hain. Isse ye saabit nahi hota ki ise kaun chalata hai.</p>
      <div className="two-col">
        <div className="stack">{(['money', 'contact', 'identity'] as Family[]).map(fam => {
          const list = kept.filter(f => FAMILY[f.kind] === fam)
          return <section key={fam} className={`fam ${fam}`}><h2>{FAMILY_NAME[fam]}</h2>{!list.length ? <p className="quiet">Abhi kuch nahi mila.</p> : <ul>{list.map(f => (
            <li key={f.id}><i className="tile"><Icon name={f.kind} size={20} /></i><div><small>{KIND[f.kind]}</small><b className="mono">{f.correctedValue ?? f.value}</b></div><div><Quote text={f.quote} start={f.start} end={f.end} /><Link className="src" to={`/conversations/${f.conversationId}?f=${f.id}`}>{fmtFull(f.at)}</Link></div><div className="how"><span>{BASIS[f.basis]}</span><span>{VERDICT[f.verification]}</span></div></li>))}</ul>}</section>
        })}
          {p.matches.length > 0 && <section><h2 className="loose">Doosre accounts se jod</h2><div className="reviews">{p.matches.map(m => <Review key={m.id} m={m} stay />)}</div></section>}</div>
        <aside className="stack"><section className="block"><h2>Fraud ke nishaan</h2><Pattern list={p.suggestions} /></section>
          <section className="block"><h2>Kya pata karna baaki hai</h2>{p.openQuestions.length ? <ul className="plain">{p.openQuestions.map(q => <li key={q}>{say(q)}</li>)}</ul> : <p className="quiet">Kuch baaki nahi.</p>}</section></aside>
      </div>
    </>
  )
}
