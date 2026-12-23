import type { Overview } from '../../../shared/types.ts'
import { useData } from '../api.ts'
import { say } from '../labels.ts'
import { Icon } from '../icons.tsx'
import { Logo } from '../Logo.tsx'
import { Loading, Problem } from '../ui.tsx'
const S = { connected: 'Connected', restricted: 'Limited', pending: 'Connected nahi', error: 'Error' }
const F = { ready: 'Chal raha hai', built: 'Bana hai, live nahi chala', planned: 'Abhi bana nahi', not_supported: 'Platform ye nahi deta' }

export function Connections() {
  const { data, error } = useData<Overview>('/overview')
  if (!data) return error ? <Problem text={error} /> : <Loading />
  const live = data.connections.filter(x => x.status === 'connected').length
  return (
    <>
      <header className="page-head"><div><h1>Platforms</h1><p>{data.connections.length} mein se {live} connected. Platform tabhi connected maana jaata hai jab usne asli message lekar uska jawab diya ho.</p></div></header>
      <ul className="plats">{data.connections.map(c => (
        <li key={c.platform}><details><summary><Logo p={c.platform} size={46} /><span><b>{c.name}</b><small>{say(c.summary)}</small></span><span className={`plug ${c.status}`}><i />{S[c.status]}</span><Icon name="down" size={20} /></summary>
          <div className="plat"><div><h3>Kya chahiye</h3><ul className="plain">{c.needs.map(n => <li key={n}>{n}</li>)}</ul></div>
            <div><h3>Kya kar sakta hai</h3><dl>{c.functions.map(f => <div key={f.name}><dt>{say(f.name)}</dt><dd>{F[f.state]}</dd></div>)}<div><dt>Pehla message bhejna</dt><dd>{c.canStart ? 'Platform allow karta hai' : 'Nahi, pehle wo likhenge'}</dd></div></dl></div></div></details></li>))}</ul>
    </>
  )
}
