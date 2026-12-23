import type { Overview } from '../../../shared/types.ts'
import { useData } from '../api.ts'
import { Icon } from '../icons.tsx'
import { Logo } from '../Logo.tsx'
import { Loading, Problem } from '../ui.tsx'
const S = { connected: 'Connected', restricted: 'Restricted', pending: 'Not connected', error: 'Error' }
const F = { ready: 'Working', built: 'Built, not used live yet', planned: 'Not built yet', not_supported: 'Not offered by this platform' }

export function Connections() {
  const { data, error } = useData<Overview>('/overview')
  if (!data) return error ? <Problem text={error} /> : <Loading />
  const live = data.connections.filter(x => x.status === 'connected').length
  return (
    <>
      <header className="page-head"><div><h1>Platforms</h1><p>{live} of {data.connections.length} connected. A platform counts as connected only after it has received and answered a real message.</p></div></header>
      <ul className="plats">{data.connections.map(c => (
        <li key={c.platform}><details><summary><Logo p={c.platform} size={46} /><span><b>{c.name}</b><small>{c.summary}</small></span><span className={`plug ${c.status}`}><i />{S[c.status]}</span><Icon name="down" size={20} /></summary>
          <div className="plat"><div><h3>What it needs</h3><ul className="plain">{c.needs.map(n => <li key={n}>{n}</li>)}</ul></div>
            <div><h3>What it can do</h3><dl>{c.functions.map(f => <div key={f.name}><dt>{f.name}</dt><dd>{F[f.state]}</dd></div>)}<div><dt>Send the first message</dt><dd>{c.canStart ? 'Allowed by the platform' : 'No, they must write first'}</dd></div></dl></div></div></details></li>))}</ul>
    </>
  )
}
