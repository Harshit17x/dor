import { useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { still } from './motion.ts'
type Theme = 'light' | 'dark'

export function ThemeToggle() {
  const [theme, set] = useState<Theme>(() => document.documentElement.dataset.theme as Theme)
  const next: Theme = theme === 'dark' ? 'light' : 'dark'
  const toggle = (e: MouseEvent) => {
    const root = document.documentElement
    const apply = () => { root.dataset.theme = next; try { localStorage.setItem('dor-theme', next) } catch { /* private mode: keep it for this visit */ } flushSync(() => set(next)) }
    if (!document.startViewTransition || still()) return apply()
    root.classList.add('theme-changing')
    const t = document.startViewTransition(apply)
    // The new theme opens as a circle from the button.
    const b = e.currentTarget.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    t.ready.then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] }, { duration: 650, easing: 'cubic-bezier(.4,0,.1,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {})
    t.finished.finally(() => root.classList.remove('theme-changing'))
  }
  return (
    <button className="theme" onClick={toggle} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className={theme}>
        <mask id="bite"><rect width="24" height="24" fill="#fff" /><circle className="bite" cx="17" cy="8" r="6.500" fill="#000" /></mask>
        <circle className="body" cx="12" cy="12" r="5" fill="currentColor" mask="url(#bite)" />
        <g className="rays" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map(a => <path key={a} d="M12 3.200v1.600" transform={`rotate(${a} 12 12)`} />)}</g>
      </svg>
    </button>
  )
}
