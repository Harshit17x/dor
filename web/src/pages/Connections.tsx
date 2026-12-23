import { useRef, useState } from 'react'
import type { Connection, Overview } from '../../../shared/types.ts'
import { useData } from '../api.ts'
import { Icon } from '../icons.tsx'
import { still, useFrames } from '../motion.ts'
import { Loading, Problem } from '../ui.tsx'
const S = { connected: 'Connected', restricted: 'Restricted', pending: 'Not connected', error: 'Error' }
const F = { ready: 'Working', planned: 'Not built yet', not_supported: 'Not offered by this platform' }
const LEN = [150, 230, 120, 200, 140, 250]

/** Platforms that are not connected are loose ends: they hang and swing. A connected one is tied down. */
export function Connections() {
  const { data, error } = useData<Overview>('/overview')
  const [open, setOpen] = useState('telegram')
  const box = useRef<HTMLDivElement>(null)
  const sw = useRef(LEN.map(() => ({ a: .22, v: 0 })))
  const wake = useFrames(box, t => {
    if (!box.current || still()) return false
    box.current.querySelectorAll<HTMLElement>('.hang').forEach((el, i) => {
      const s = sw.current[i]; if (!s) return
      s.v += -s.a * (.9 / LEN[i % 6]) - s.v * .012 + Math.sin(t * .0011 + i * 1.9) * .00006; s.a += s.v
      el.style.transform = `rotate(${el.dataset.tied ? 0 : s.a}rad)`
    })
  }, [!!data])
  if (!data) return error ? <Problem text={error} /> : <Loading />
  const c: Connection = data.connections.find(x => x.platform === open) ?? data.connections[0]
  const live = data.connections.filter(x => x.status === 'connected').length
  return (
    <>
      <header className="page-head"><div><h1>{live ? `${live} of ${data.connections.length} platforms tied in` : 'Six loose ends'}</h1><p>A platform is tied in only after it has received and answered a real message.</p></div></header>
      <div className="rail" ref={box} role="group" aria-label="Platforms">{data.connections.map((x, i) => (
        <div key={x.platform} className="hang" data-tied={x.status === 'connected' || undefined} style={{ ['--len' as string]: `${LEN[i % 6]}px` }}>
          <i /><button aria-pressed={x.platform === c.platform} onPointerEnter={e => { sw.current[i].v += (e.movementX >= 0 ? 1 : -1) * .012; wake.current() }} onClick={() => { sw.current[i].v += .02; setOpen(x.platform) }}><Icon name={x.platform} size={30} /><span>{x.name}</span></button></div>))}</div>
      <section className="plat" key={c.platform} aria-live="polite">
        <div><h2>{c.name}</h2><p className={`plug ${c.status}`}><i />{S[c.status]}</p><p>{c.summary}</p></div>
        <div><h3>Needed to connect</h3><ul className="plain">{c.needs.map(n => <li key={n}>{n}</li>)}</ul></div>
        <div><h3>What it can do</h3><dl>{c.functions.map(f => <div key={f.name}><dt>{f.name}</dt><dd>{F[f.state]}</dd></div>)}<div><dt>Start a conversation</dt><dd>{c.canStart ? 'Allowed by the platform' : 'They must write first'}</dd></div></dl></div>
      </section>
    </>
  )
}
