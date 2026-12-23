import type { AccountProfile } from '../../../shared/types.ts'
import { useData } from '../api.ts'
import { BASIS, FAMILY, FAMILY_NAME, fmtFull, KIND, VERDICT, type Family } from '../labels.ts'
import { Cloth } from '../Cloth.tsx'
import { Strand } from '../icons.tsx'
import { Link } from '../router.tsx'
import { Loading, On, Pattern, Problem, Quote, Status } from '../ui.tsx'
import { Item } from './Matches.tsx'

export function AccountPage({ id }: { id: number }) {
  const { data: p, error } = useData<AccountProfile>(`/accounts/${id}`)
  if (!p) return error ? <Problem text={error} /> : <Loading />
  const kept = p.findings.filter(f => f.verification !== 'rejected')
  return (
    <>
      <header className="page-head"><div className="who-head"><Cloth seed={p.account.handle} bands={kept.map(f => FAMILY[f.kind])} cell={7} className="glyph" /><div><h1>{p.account.handle}</h1><p><On p={p.account.platform} /><Link to={`/cases/${p.account.caseId}`}>{p.caseTitle}</Link>{p.account.displayName && <span>Shown as “{p.account.displayName}”</span>}</p></div></div>
        {p.conversations.map(c => <Link key={c.id} to={`/conversations/${c.id}`} className="btn">Open conversation <Status s={c.status} /></Link>)}</header>
      <p className="caution">This profile is a set of leads about an account. It does not identify a person.</p>
      <div className="two-col">
        <div className="stack">{(['money', 'contact', 'identity'] as Family[]).map(fam => {
          const list = kept.filter(f => FAMILY[f.kind] === fam)
          return <section key={fam} className={`fam ${fam}`}><h2><i />{FAMILY_NAME[fam]}</h2>{!list.length ? <p className="quiet">Nothing disclosed yet.</p> : <ul>{list.map(f => (
            <li key={f.id}><div><small>{KIND[f.kind]}</small><b className="mono">{f.correctedValue ?? f.value}</b></div><div><Quote text={f.quote} start={f.start} end={f.end} /><Link className="src" to={`/conversations/${f.conversationId}?f=${f.id}`}>{fmtFull(f.at)}</Link></div><div className="how"><span><Strand basis={f.basis} />{BASIS[f.basis]}</span><span>{VERDICT[f.verification]}</span></div></li>))}</ul>}</section>
        })}
          {p.matches.length > 0 && <section><h2 className="loose">Links to other accounts</h2><ul className="matches">{p.matches.map(m => <Item key={m.id} m={m} />)}</ul></section>}</div>
        <aside className="stack"><section className="block"><h2>Fraud pattern</h2><Pattern list={p.suggestions} /></section>
          <section className="block"><h2>Still unknown</h2>{p.openQuestions.length ? <ul className="plain">{p.openQuestions.map(q => <li key={q}>{q}</li>)}</ul> : <p className="quiet">No open questions.</p>}</section></aside>
      </div>
    </>
  )
}
