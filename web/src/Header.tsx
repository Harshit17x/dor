import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './icons.tsx'
import { still } from './motion.ts'
import { Link } from './router.tsx'
import { ThemeToggle } from './theme.tsx'

const NAV = [
  { to: '/', icon: 'today', label: 'Today', also: ['/conversations'] }, { to: '/cases', icon: 'cases', label: 'Cases', also: [] },
  { to: '/matches', icon: 'matches', label: 'Matches', also: ['/accounts'] }, { to: '/connections', icon: 'connections', label: 'Platforms', also: [] },
  { to: '/record', icon: 'record', label: 'Record', also: [] },
]
/** Hindi letters hang from a top line. Here that line runs on from the name, becomes the thread, and carries the menu. */
export function Header({ path, pending }: { path: string; pending: number }) {
  const box = useRef<HTMLElement>(null), line = useRef<SVGPathElement>(null), knot = useRef<HTMLSpanElement>(null), list = useRef<HTMLUListElement>(null)
  const st = useRef({ a: 0, v: 0, x: 0, w: 0, id: 0, from: 0 })
  const [ready, setReady] = useState(false)
  const on = NAV.findIndex(n => n.to === '/' ? path === '/' || n.also.some(a => path.startsWith(a)) : path.startsWith(n.to) || n.also.some(a => path.startsWith(a)))
  const draw = () => {
    const s = st.current, W = s.w, x0 = s.from
    let d = `M0 6H${x0}`
    for (let i = 1; i <= 48; i++) { const q = i / 48, x = x0 + (W - x0) * q, c = (s.x - x0) / (W - x0 || 1), tent = q < c ? q / (c || 1) : (1 - q) / (1 - c || 1); d += `L${x.toFixed(1)} ${(6 + s.a * Math.pow(Math.max(0, tent), 1.4)).toFixed(2)}` }
    line.current?.setAttribute('d', d)
    if (knot.current) knot.current.style.setProperty('--dy', `${s.a}px`)
  }
  const pluck = (x: number, force: number) => {
    const s = st.current; if (still()) return
    s.x = x; s.v += force
    if (s.id) return
    const step = () => { s.v += -s.a * .32; s.v *= .93; s.a += s.v; draw(); s.id = Math.abs(s.a) + Math.abs(s.v) > .06 ? requestAnimationFrame(step) : 0; if (!s.id) { s.a = s.v = 0; draw() } }
    s.id = requestAnimationFrame(step)
  }
  const centre = (el: Element) => { const r = el.getBoundingClientRect(); return r.left + r.width / 2 - box.current!.getBoundingClientRect().left }
  useLayoutEffect(() => {
    const place = () => {
      const s = st.current; s.w = box.current!.clientWidth; s.from = box.current!.querySelector('.brand')!.getBoundingClientRect().right
      const li = list.current!.children[on]
      if (li && knot.current) { knot.current.style.left = `${centre(li) - (list.current!.getBoundingClientRect().left - box.current!.getBoundingClientRect().left)}px`; knot.current.style.opacity = '1' } else if (knot.current) knot.current.style.opacity = '0'
      draw(); setReady(true)
    }
    place(); const o = new ResizeObserver(place); o.observe(box.current!); void document.fonts.ready.then(place)
    return () => o.disconnect()
  }, [on])
  useEffect(() => { const li = list.current!.children[on]; if (li) pluck(centre(li), 4.5) }, [on])
  useEffect(() => () => cancelAnimationFrame(st.current.id), [])
  return (
    <header className={`top ${ready ? 'ready' : ''}`} ref={box}>
      <svg className="top-line" aria-hidden="true"><path ref={line} pathLength={1} /></svg>
      <Link to="/" className="brand" aria-label="Dor, go to Today" lang="hi"><span>डोर</span></Link>
      <nav aria-label="Main"><ul ref={list}>{NAV.map((n, i) => <li key={n.to}><Link to={n.to} aria-current={i === on ? 'page' : undefined} onPointerEnter={e => pluck(centre(e.currentTarget), 2.2)}><Icon name={n.icon} size={20} /><span>{n.label}</span>{n.to === '/matches' && pending > 0 && <b key={pending} className="count" aria-label={`${pending} to review`}>{pending}</b>}</Link></li>)}</ul><span className="nav-knot" ref={knot} aria-hidden="true" /></nav>
      <div className="top-end"><ThemeToggle /><Link to="/cases/new" className="btn primary"><Icon name="plus" size={17} /><span>New case</span></Link></div>
    </header>
  )
}
