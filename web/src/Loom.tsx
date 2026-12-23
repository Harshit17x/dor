import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ConversationSummary, LoomKnot, Match } from '../../shared/types.ts'
import { FAMILY, FAMILY_NAME, fmtDay, fmtFull, KIND, PLATFORM, STATUS, type Family } from './labels.ts'
import { Icon, Strand } from './icons.tsx'
import { go, Link } from './router.tsx'

const ROW = 46, TOP = 10, AXIS = 26, PAD = 14
const DAY = 86400_000

/** One line per conversation, one knot per finding, and a thread wherever two conversations share an identifier. */
export function Loom({ conversations, knots, matches }: { conversations: ConversationSummary[]; knots: LoomKnot[]; matches: Match[] }) {
  const box = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(700)
  const [hot, setHot] = useState<{ k: LoomKnot; x: number; y: number } | null>(null)
  const [hotMatch, setHotMatch] = useState<string | null>(null)
  const [table, setTable] = useState(false)
  useLayoutEffect(() => {
    if (!box.current) return
    const o = new ResizeObserver(([e]) => setW(e.contentRect.width)); o.observe(box.current)
    return () => o.disconnect()
  }, [table])
  const rows = useMemo(() => conversations.filter(c => c.messageCount > 0).sort((a, b) => a.caseRef.localeCompare(b.caseRef) || a.id - b.id), [conversations])
  const shown = matches.filter(m => m.status !== 'rejected')
  if (!rows.length) return <p className="quiet">Findings appear here once a conversation has messages.</p>

  const now = Date.now()
  const t0 = Math.min(...knots.map(k => Date.parse(k.at)), now - DAY)
  const x = (t: string | number) => PAD + ((typeof t === 'number' ? t : Date.parse(t)) - t0) / (now - t0) * (w - PAD * 2)
  const y = (id: number) => TOP + rows.findIndex(r => r.id === id) * ROW + ROW / 2
  const H = TOP + rows.length * ROW + AXIS
  const step = Math.max(1, Math.ceil((now - t0) / DAY / Math.max(2, Math.floor(w / 90))))
  const ticks: number[] = []
  for (const d = new Date(now); d.setHours(0, 0, 0, 0), d.getTime() > t0; d.setDate(d.getDate() - step)) ticks.push(d.getTime())
  const linked = hot && shown.filter(m => m.a.findingId === hot.k.findingId || m.b.findingId === hot.k.findingId || (m.strength === 'exact' && m.value === hot.k.normalized && m.kind === hot.k.kind))
  const active = (m: Match) => hotMatch === m.value || !!linked?.includes(m)
  const dim = !!hotMatch || !!linked?.length

  return (
    <figure className="loom">
      <figcaption>
        <div><h2>How the conversations connect</h2><p>Each line is a conversation. Each knot is something they disclosed. Threads join matching identifiers.</p></div>
        <button className="btn small ghost" onClick={() => setTable(!table)}>{table ? 'Show chart' : 'Show as table'}</button>
      </figcaption>
      {table ? (
        <div className="scroll-x"><table><thead><tr><th>Identifier</th><th>First account</th><th>Second account</th><th>Match</th></tr></thead>
          <tbody>{shown.map(m => <tr key={m.id}><td className="mono">{m.value}</td><td>{m.a.account.handle}</td><td>{m.b.account.handle}</td><td>{m.strength === 'exact' ? 'Exact' : 'Similar only'}</td></tr>)}</tbody></table></div>
      ) : (
        <div className="loom-body">
          <ul className="loom-rows" style={{ paddingTop: TOP }}>{rows.map(r => <li key={r.id} style={{ height: ROW }}><Link to={`/conversations/${r.id}`} title={`${PLATFORM[r.account.platform]}, ${STATUS[r.status]}`}><Icon name={r.account.platform} size={16} /><span><b>{r.account.handle}</b><small>{r.caseTitle}</small></span></Link></li>)}</ul>
          <div className="loom-plot" ref={box}>
            <svg width={w} height={H} role="img" aria-label={`${rows.length} conversations with ${shown.length} links between them. Use Show as table for the full list.`}>
              {ticks.map(t => <g key={t}><path d={`M${x(t)} ${TOP}V${H - AXIS}`} className="grid" /><text x={x(t)} y={H - 7} textAnchor="middle">{fmtDay(t)}</text></g>)}
              {rows.map(r => <path key={r.id} d={`M${PAD} ${y(r.id)}H${w - PAD}`} className="warp" />)}
              {shown.map((m, i) => {
                const ax = x(m.a.at), ay = y(m.a.conversationId), bx = x(m.b.at), by = y(m.b.conversationId)
                if (ay < TOP || by < TOP) return null
                const d = `M${ax} ${ay}C${ax} ${(ay + by) / 2} ${bx} ${(ay + by) / 2} ${bx} ${by}`
                return <g key={m.id} className={`weft ${FAMILY[m.kind]} ${m.strength} ${dim ? (active(m) ? 'hot' : 'dim') : ''}`} style={{ animationDelay: `${150 + i * 90}ms` }}
                  onMouseEnter={() => setHotMatch(m.value)} onMouseLeave={() => setHotMatch(null)} onClick={() => go(`/matches?m=${m.id}`)}>
                  <path d={d} className="hit" /><path d={d} className="line" pathLength={m.strength === 'exact' ? 1 : undefined} /></g>
              })}
              {rows.flatMap(r => knots.filter(k => k.conversationId === r.id).map(k => (
                <g key={k.findingId} className={`knot ${FAMILY[k.kind]}`} tabIndex={0} role="link" aria-label={`${KIND[k.kind]} ${k.value}, ${r.account.handle}, ${fmtFull(k.at)}`}
                  onMouseEnter={() => setHot({ k, x: x(k.at), y: y(r.id) })} onMouseLeave={() => setHot(null)} onFocus={() => setHot({ k, x: x(k.at), y: y(r.id) })} onBlur={() => setHot(null)}
                  onClick={() => go(`/conversations/${r.id}?f=${k.findingId}`)} onKeyDown={e => { if (e.key === 'Enter') go(`/conversations/${r.id}?f=${k.findingId}`) }}>
                  <circle cx={x(k.at)} cy={y(r.id)} r="11" fill="transparent" /><circle className="dot" cx={x(k.at)} cy={y(r.id)} r="4.500" /></g>)))}
            </svg>
            {hot && <div className="tip" style={{ left: Math.min(Math.max(hot.x, 110), w - 110), top: hot.y }}><b className="mono">{hot.k.value}</b><span>{KIND[hot.k.kind]}, {fmtFull(hot.k.at)}</span></div>}
          </div>
        </div>
      )}
      <div className="legend">{(['money', 'contact', 'identity'] as Family[]).map(f => <span key={f}><i className={f} />{FAMILY_NAME[f]}</span>)}<span><Strand basis="observed" />Exact match</span><span><Strand basis="claim" />Similar only</span></div>
    </figure>
  )
}
