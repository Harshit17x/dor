import { useSyncExternalStore, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { still } from './motion.ts'
import { t } from './lang.tsx'
type Theme = 'light' | 'dark'
const root = document.documentElement, subs = new Set<() => void>()
const put = (t: Theme) => { root.dataset.theme = t; flushSync(() => subs.forEach(f => f())) }
// The app window on the first page is its own document, so both follow the saved choice.
addEventListener('storage', e => { if (e.key === 'dor-theme' && (e.newValue === 'dark' || e.newValue === 'light')) put(e.newValue) })
export function useTheme() {
  const theme = useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => root.dataset.theme as Theme)
  const toggle = (e: MouseEvent) => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    const apply = () => { put(next); try { localStorage.setItem('dor-theme', next) } catch { /* private mode: keep it for this visit */ } }
    if (!document.startViewTransition || still()) return apply()
    // The new theme opens as a circle from the button.
    const b = e.currentTarget.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
    root.classList.add('theme-changing')
    const t = document.startViewTransition(apply)
    t.ready.then(() => root.animate({ clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] }, { duration: 650, easing: 'cubic-bezier(.4,0,.1,1)', pseudoElement: '::view-transition-new(root)' })).catch(() => {})
    t.finished.finally(() => root.classList.remove('theme-changing'))
  }
  return { theme, toggle }
}
export function ThemeToggle() {
  const { theme, toggle } = useTheme(), next = theme === 'dark' ? 'light' : 'dark'
  return (
    <button className="circle theme" onClick={toggle} aria-label={next === 'dark' ? t('Switch to the dark theme', 'Dark theme lagayein') : t('Switch to the light theme', 'Light theme lagayein')} title={next === 'dark' ? t('Switch to the dark theme', 'Dark theme lagayein') : t('Switch to the light theme', 'Light theme lagayein')}>
      <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" className={theme}>
        <mask id="bite"><rect width="24" height="24" fill="#fff" /><circle className="bite" cx="17" cy="8" r="6.500" fill="#000" /></mask>
        <circle className="body" cx="12" cy="12" r="5" fill="currentColor" mask="url(#bite)" />
        <g className="rays" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map(a => <path key={a} d="M12 3.200v1.600" transform={`rotate(${a} 12 12)`} />)}</g>
      </svg>
    </button>
  )
}
