import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ConversationSummary, LoomKnot, Match } from '../../shared/types.ts'
import { FAMILY, FAMILY_NAME, fmtDay, fmtFull, KIND, PLATFORM, STATUS, type Family } from './labels.ts'
import { Icon, Strand } from './icons.tsx'
import { clamp, ease, fit, onTheme, readInk, spring, still, useFrames } from './motion.ts'
import { go, Link } from './router.tsx'

const DAY = 86400_000, N = 72
interface Str { u: Float32Array; v: Float32Array }
type Pt = [number, number]

/**
 * The living loom. Every conversation is a real string: a chain of points under tension that can be plucked.
 * Knots are things the account disclosed. Threads weave between strings that share an identifier.
 */
export function Loom({ conversations, knots, matches, title, note }: { conversations: ConversationSummary[]; knots: LoomKnot[]; matches: Match[]; title: string; note: string }) {
  const stage = useRef<HTMLElement>(null), canvas = useRef<HTMLCanvasElement>(null), head = useRef<HTMLElement>(null)
  const [headH, setHeadH] = useState(200)
  const [w, setW] = useState(0)
  const [hot, setHot] = useState<LoomKnot | null>(null)
  const [hotMatch, setHotMatch] = useState<Match | null>(null)
  const [table, setTable] = useState(false)
  const rows = useMemo(() => conversations.filter(c => c.messageCount > 0).sort((a, b) => a.caseRef.localeCompare(b.caseRef) || a.id - b.id), [conversations])
  const shown = useMemo(() => matches.filter(m => m.status !== 'rejected'), [matches])
  const small = w < 760, rowH = small ? 74 : 82, top = headH + (small ? 34 : 52)
  const H = top + rows.length * rowH + 34
  const now = useMemo(() => Date.now(), [knots])
  const t0 = useMemo(() => Math.min(...knots.map(k => Date.parse(k.at)), now - DAY), [knots, now])
  const left = small ? 24 : Math.max(250, w * .24), right = w - (small ? 24 : Math.max(56, w * .05))
  const X = (at: string | number) => left + ((typeof at === 'number' ? at : Date.parse(at)) - t0) / (now - t0) * (right - left)
  const Y = (cid: number) => top + rows.findIndex(r => r.id === cid) * rowH + (small ? 34 : 20)

  const sim = useRef(new Map<number, Str>())
  const born = useRef(new Map<string, number>())
  const started = useRef(0)
  const ink = useRef(readInk())
  const mouse = useRef<{ x: number; y: number; on: boolean }>({ x: 0, y: 0, on: false })
  const curves = useRef<{ m: Match; pts: Pt[] }[]>([])

  useLayoutEffect(() => { const o = new ResizeObserver(() => { setW(stage.current!.clientWidth); setHeadH(head.current!.offsetHeight) }); o.observe(stage.current!); o.observe(head.current!); return () => o.disconnect() }, [])
  const pluck = (cid: number, x: number, force: number) => {
    const s = sim.current.get(cid); if (!s) return
    const c = clamp(x / w, .02, .98) * (N - 1)
    for (let i = 1; i < N - 1; i++) s.v[i] += force * Math.exp(-((i - c) ** 2) / 7)
  }

  const wake = useFrames(stage, (t, dt) => {
    if (!canvas.current || !w || table) return false
    const quiet = still()
    if (!started.current) started.current = t
    const age = quiet ? 1e6 : t - started.current
    const g = fit(canvas.current, w, H), c = ink.current
    g.clearRect(0, 0, w, H); g.lineCap = 'round'
    // --- strings
    const at = (cid: number, x: number) => {
      const s = sim.current.get(cid); if (!s) return 0
      const p = clamp(x / w, 0, 1) * (N - 1), i = Math.min(N - 2, Math.floor(p))
      return s.u[i] + (s.u[i + 1] - s.u[i]) * (p - i)
    }
    rows.forEach((r, ri) => {
      let s = sim.current.get(r.id); if (!s) sim.current.set(r.id, s = { u: new Float32Array(N), v: new Float32Array(N) })
      const y = Y(r.id), m = mouse.current
      if (!quiet) for (let k = 0; k < (dt > 20 ? 4 : 2); k++) {
        for (let i = 1; i < N - 1; i++) s.v[i] = (s.v[i] + (s.u[i - 1] - 2 * s.u[i] + s.u[i + 1]) * .36 - s.u[i] * .0016) * .991
        if (m.on && Math.abs(m.y - y) < 20) { const ci = m.x / w * (N - 1); for (let i = 1; i < N - 1; i++) s.v[i] += (m.y - y - s.u[i]) * .012 * Math.exp(-((i - ci) ** 2) / 5) }
        for (let i = 1; i < N - 1; i++) s.u[i] = clamp(s.u[i] + s.v[i], -26, 26)
      }
      const grow = ease((age - ri * 90) / 1100); if (grow <= 0) return
      const live = r.status === 'active'
      // Three strands twisted round each other make one string.
      for (let k = 0; k < 3; k++) {
        g.beginPath()
        for (let i = 0; i <= (N - 1) * grow; i++) {
          const px = i / (N - 1) * w, py = y + s.u[i] + Math.sin(i * .9 + k * 2.09 + (quiet || !live ? 0 : t * .0016)) * 2.4
          i ? g.lineTo(px, py) : g.moveTo(px, py)
        }
        g.strokeStyle = c.string; g.globalAlpha = r.status === 'completed' ? .35 : k === 1 ? .95 : .6; g.lineWidth = k === 1 ? 2.2 : 1.5; g.stroke()
      }
      // A light travels along strings whose conversation is active.
      if (live && !quiet && age > 1500) {
        const p = ((t * .00009 + ri * .31) % 1) * w, gr = g.createLinearGradient(p - 90, 0, p, 0)
        gr.addColorStop(0, 'transparent'); gr.addColorStop(1, c.ink)
        g.beginPath(); for (let q = 0; q <= 12; q++) { const px = p - 90 + q * 7.5; g[q ? 'lineTo' : 'moveTo'](px, y + at(r.id, px)) }
        g.globalAlpha = .7; g.strokeStyle = gr; g.lineWidth = 3; g.stroke()
      }
    })
    // --- threads between strings
    const list: typeof curves.current = []
    const focus = hotMatch ? shown.filter(m => m.kind === hotMatch.kind && m.value === hotMatch.value) : hot ? shown.filter(m => m.a.findingId === hot.findingId || m.b.findingId === hot.findingId || (m.kind === hot.kind && m.value === hot.normalized)) : []
    shown.forEach((m, mi) => {
      const ax = X(m.a.at), bx = X(m.b.at), ay = Y(m.a.conversationId) + at(m.a.conversationId, ax), by = Y(m.b.conversationId) + at(m.b.conversationId, bx)
      const key = 'm' + m.id; if (!born.current.has(key)) born.current.set(key, age < 1400 ? started.current + 1100 + mi * 160 : t)
      const p = quiet ? 1 : ease((t - born.current.get(key)!) / 1100); if (p <= 0) return
      const on = focus.includes(m), faded = focus.length > 0 && !on, col = c[FAMILY[m.kind]]
      const sway = quiet ? 0 : Math.sin(t * .0009 + mi * 1.7) * 7, bulge = 26 + (mi % 3) * 16
      const pt = (q: number, off: number): Pt => {
        const mid = (ay + by) / 2, i = 1 - q, twist = Math.sin(q * Math.PI * 5 + off * 2.1) * (on ? 4 : 3) * Math.sin(q * Math.PI)
        return [i ** 3 * ax + 3 * i * i * q * (ax + bulge + sway) + 3 * i * q * q * (bx + bulge * .4 + sway) + q ** 3 * bx + twist, i ** 3 * ay + 3 * i * i * q * mid + 3 * i * q * q * mid + q ** 3 * by]
      }
      g.setLineDash(m.strength === 'similar' ? [5, 7] : [])
      for (let k = 0; k < (m.strength === 'similar' ? 1 : 3); k++) {
        g.beginPath(); for (let q = 0; q <= 40; q++) { const [x, y] = pt(q / 40 * p, k); q ? g.lineTo(x, y) : g.moveTo(x, y) }
        g.strokeStyle = col; g.globalAlpha = faded ? .12 : k === 1 ? 1 : .62; g.lineWidth = (k === 1 ? 2.4 : 1.5) * (on || m.status === 'accepted' ? 1.6 : 1); g.stroke()
      }
      g.setLineDash([])
      if (p >= 1 && !faded && !quiet) { // a bead slides from the earlier disclosure to the later one
        const q = (t * (on ? .0007 : .00022) + mi * .37) % 1, fwd = m.a.at <= m.b.at
        for (let k = 0; k < 7; k++) { const z = q - k * .018; if (z < 0) continue; const [x, y] = pt(fwd ? z : 1 - z, 1); g.beginPath(); g.arc(x, y, 4.6 - k * .5, 0, 7); g.globalAlpha = (1 - k / 7) * .9; g.fillStyle = col; g.fill() }
      }
      list.push({ m, pts: Array.from({ length: 21 }, (_, q) => pt(q / 20, 1)) })
    })
    curves.current = list
    // --- knots
    for (const k of knots) {
      const ri = rows.findIndex(r => r.id === k.conversationId); if (ri < 0) continue
      const x = X(k.at), y = Y(k.conversationId) + at(k.conversationId, x), key = 'k' + k.findingId
      if (!born.current.has(key)) { const early = age < 1400; born.current.set(key, early ? started.current + ri * 90 + 1000 * (1 - Math.cbrt(1 - x / w)) + 60 : t); if (!early) pluck(k.conversationId, x, 9) }
      const p = quiet ? 1 : spring((t - born.current.get(key)!) / 900); if (p <= 0) continue
      const lit = hot?.findingId === k.findingId || focus.some(m => m.a.findingId === k.findingId || m.b.findingId === k.findingId), faded = focus.length > 0 && !lit
      const R = (lit ? 11 : 7.5) * p
      g.globalAlpha = faded ? .3 : 1
      g.fillStyle = c.bg; g.beginPath(); g.arc(x, y, R + 3, 0, 7); g.fill()
      g.fillStyle = c[FAMILY[k.kind]]; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill()
      g.strokeStyle = c.bg; g.globalAlpha *= .75; g.lineWidth = 1.2; g.beginPath(); g.arc(x - R * .2, y - R * .9, R, .7, 2.1); g.stroke(); g.beginPath(); g.arc(x + R * .3, y + R * .9, R, 3.9, 5.2); g.stroke()
    }
    g.globalAlpha = 1
    return !quiet
  }, [w, rows, table, H])
  useEffect(() => { wake.current() }, [hot, hotMatch, knots, shown, wake])
  useEffect(() => onTheme(() => { ink.current = readInk(); wake.current() }), [wake])

  const move = (e: React.PointerEvent) => {
    const b = canvas.current?.getBoundingClientRect(); if (!b) return
    const x = e.clientX - b.left, y = e.clientY - b.top, old = mouse.current
    if (old.on) for (const r of rows) { const sy = Y(r.id); if ((old.y - sy) * (y - sy) < 0) pluck(r.id, x, clamp((y - old.y) * .3, -9, 9)) }
    mouse.current = { x, y, on: true }
    const near = curves.current.find(k => k.pts.some((p, i) => { const q = k.pts[i + 1]; if (!q) return false; const dx = q[0] - p[0], dy = q[1] - p[1], u = clamp(((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(p[0] + dx * u - x, p[1] + dy * u - y) < 9 }))
    setHotMatch(near?.m ?? null)
  }
  const step = Math.max(1, Math.ceil((now - t0) / DAY / Math.max(2, Math.floor((right - left) / 110))))
  const ticks: number[] = []
  for (const d = new Date(now); d.setHours(0, 0, 0, 0), d.getTime() > t0; d.setDate(d.getDate() - step)) ticks.push(d.getTime())
  const tip = hot ? { x: X(hot.at), y: Y(hot.conversationId), big: hot.value, sub: `${KIND[hot.kind]}, ${fmtFull(hot.at)}` }
    : hotMatch ? { x: mouse.current.x, y: mouse.current.y, big: hotMatch.value, sub: `${hotMatch.a.account.handle} and ${hotMatch.b.account.handle}` } : null

  return (
    <section className="stage" ref={stage} style={{ minHeight: table ? undefined : H, cursor: hotMatch && !hot ? 'pointer' : undefined }} onPointerMove={move} onPointerLeave={() => { mouse.current.on = false; setHotMatch(null) }}
      onClick={e => { if (hotMatch && !(e.target as Element).closest('a,button')) go(`/matches?m=${hotMatch.id}`) }}>
      <header className="stage-head" ref={head}><div><h1>{title}</h1><p>{note}</p></div>
        <div className="stage-tools"><div className="legend">{(['money', 'contact', 'identity'] as Family[]).map(f => <span key={f}><i className={f} />{FAMILY_NAME[f]}</span>)}<span><Strand basis="claim" />Similar only</span></div><button className="btn small ghost" onClick={() => { started.current = 0; setTable(!table) }}>{table ? 'Show the loom' : 'Show as table'}</button></div></header>
      {table ? <div className="stage-table"><table><thead><tr><th>Shared identifier</th><th>First account</th><th>Second account</th><th>Match</th></tr></thead><tbody>{shown.map(m => <tr key={m.id}><td><Link to={`/matches?m=${m.id}`}>{m.value}</Link></td><td>{m.a.account.handle}</td><td>{m.b.account.handle}</td><td>{m.strength === 'exact' ? 'Exact' : 'Similar only'}</td></tr>)}</tbody></table></div>
        : w > 0 && <>
          <canvas ref={canvas} style={{ width: w, height: H }} aria-hidden="true" />
          {rows.map((r, i) => <Link key={r.id} to={`/conversations/${r.id}`} className="string-name" style={{ top: Y(r.id) - (small ? 32 : 40), animationDelay: `${300 + i * 90}ms` }} onPointerEnter={() => pluck(r.id, w * .12, 7)}><Icon name={r.account.platform} size={17} /><b>{r.account.handle}</b><span className="sr">{PLATFORM[r.account.platform]}, {STATUS[r.status]}</span></Link>)}
          {knots.map(k => rows.some(r => r.id === k.conversationId) && <Link key={k.findingId} to={`/conversations/${k.conversationId}?f=${k.findingId}`} className="knot-hit" style={{ left: X(k.at), top: Y(k.conversationId) }} aria-label={`${KIND[k.kind]} ${k.value}, ${fmtFull(k.at)}`} onPointerEnter={() => { setHot(k); pluck(k.conversationId, X(k.at), 5) }} onPointerLeave={() => setHot(null)} onFocus={() => setHot(k)} onBlur={() => setHot(null)} />)}
          {ticks.map(d => <span key={d} className="tick" style={{ left: X(d) }}>{fmtDay(d)}</span>)}
          {tip && <div className="tip" style={{ left: clamp(tip.x, 130, w - 130), top: tip.y }}><b>{tip.big}</b><span>{tip.sub}</span></div>}
        </>}
    </section>
  )
}
