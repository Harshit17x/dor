import { useState } from 'react'
import { flushSync } from 'react-dom'
type Theme = 'light' | 'dark'

/** The new theme opens as a circle from the button. Without support, or with reduced motion, it changes at once. */
export function ThemeToggle() {
  const [theme, set] = useState<Theme>(() => document.documentElement.dataset.theme as Theme)
  const next: Theme = theme === 'dark' ? 'light' : 'dark'
  const toggle = (e: React.MouseEvent<HTMLButtonElement>) => {
    const root = document.documentElement
    const apply = () => {
      root.dataset.theme = next
      try { localStorage.setItem('dor-theme', next) } catch { /* private mode: keep it for this visit */ }
      flushSync(() => set(next))
    }
    if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return apply()
    const b = e.currentTarget.getBoundingClientRect()
    const x = b.left + b.width / 2, y = b.top + b.height / 2
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    root.classList.add('theme-changing')
    const t = document.startViewTransition(apply)
    t.ready.then(() => root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 620, easing: 'cubic-bezier(.65,0,.2,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {})
    t.finished.finally(() => root.classList.remove('theme-changing'))
  }
  return (
    <button className="theme" onClick={toggle} aria-label={`Switch to ${next} theme`}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className={theme}>
        <mask id="bite"><rect width="24" height="24" fill="#fff" /><circle className="bite" cx="17" cy="8" r="6.500" fill="#000" /></mask>
        <circle className="body" cx="12" cy="12" r="5" fill="currentColor" mask="url(#bite)" />
        <g className="rays" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map(a => <path key={a} d="M12 3.200v1.600" transform={`rotate(${a} 12 12)`} />)}</g>
      </svg>
      <span>{theme === 'dark' ? 'Dark' : 'Light'}</span>
    </button>
  )
}
