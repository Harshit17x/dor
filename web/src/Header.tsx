import { useLayoutEffect, useRef, useState } from 'react'
import { Icon } from './icons.tsx'
import { Link } from './router.tsx'
import { ThemeToggle } from './theme.tsx'

const NAV = [
  { to: '/dashboard', icon: 'today', label: 'Dashboard', short: 'Home', also: '/conversations' }, { to: '/cases', icon: 'cases', label: 'Cases', short: 'Cases', also: '' },
  { to: '/matches', icon: 'matches', label: 'Linked accounts', short: 'Links', also: '/accounts' }, { to: '/connections', icon: 'connections', label: 'Platforms', short: 'Platforms', also: '' },
  { to: '/record', icon: 'record', label: 'Activity log', short: 'Log', also: '' },
]
export const Brand = ({ to }: { to: string }) => <Link to={to} className="brand" aria-label="Dor, first page"><span lang="hi" aria-hidden="true">डोर</span><b>Dor</b></Link>

export function Header({ path, pending }: { path: string; pending: number }) {
  const list = useRef<HTMLUListElement>(null)
  const [pill, setPill] = useState<{ left: number; width: number } | null>(null)
  const on = NAV.findIndex(n => path.startsWith(n.to) || (n.also && path.startsWith(n.also)))
  useLayoutEffect(() => {
    const place = () => { const li = list.current?.children[on] as HTMLElement | undefined; setPill(li ? { left: li.offsetLeft, width: li.offsetWidth } : null) }
    place(); const o = new ResizeObserver(place); o.observe(list.current!); void document.fonts.ready.then(place)
    return () => o.disconnect()
  }, [on, pending])
  return (
    <header className="top">
      <Brand to="/" />
      <nav aria-label="Main">{pill && <i className="pill" style={pill} />}<ul ref={list}>{NAV.map((n, i) => (
        <li key={n.to}><Link to={n.to} aria-current={i === on ? 'page' : undefined}><Icon name={n.icon} size={20} /><span className="long">{n.label}</span><span className="short" aria-hidden="true">{n.short}</span>{n.to === '/matches' && pending > 0 && <b key={pending} className="count" aria-label={`${pending} to review`}>{pending}</b>}</Link></li>))}</ul></nav>
      <div className="top-end"><ThemeToggle /><Link to="/cases/new" className="btn primary"><Icon name="plus" size={18} /><span>New case</span></Link></div>
    </header>
  )
}
