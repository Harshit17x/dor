import type { Overview } from '../../../shared/types.ts'
import { useData } from '../api.ts'
import { Icon } from '../icons.tsx'
import { Loading, Problem } from '../ui.tsx'
const S = { connected: 'Connected', restricted: 'Restricted', pending: 'Not connected', error: 'Error' }
const F = { ready: 'Working', planned: 'Not built yet', not_supported: 'Not offered by this platform' }
export function Connections() {
  const { data, error } = useData<Overview>('/overview')
  if (!data) return error ? <Problem text={error} /> : <Loading />
  return (
    <>
      <header className="page-head"><div><h1>Platforms</h1><p>A platform is marked connected only after it has received and answered a real message.</p></div></header>
      <ul className="platforms">{data.connections.map(c => (
        <li key={c.platform} className="card"><div className="plat-head"><span className="plat-icon"><Icon name={c.platform} size={24} /></span><h2>{c.name}</h2><span className={`plug ${c.status}`}><i />{S[c.status]}</span></div>
          <p>{c.summary}</p>
          <h3>Needed to connect</h3><ul className="plain">{c.needs.map(n => <li key={n}>{n}</li>)}</ul>
          <details><summary>Functions</summary><dl>{c.functions.map(f => <div key={f.name}><dt>{f.name}</dt><dd>{F[f.state]}</dd></div>)}<div><dt>Start a conversation</dt><dd>{c.canStart ? 'Allowed by the platform' : 'They must write first'}</dd></div></dl></details></li>))}</ul>
    </>
  )
}
