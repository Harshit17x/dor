import { useState } from 'react'
import { flushSync } from 'react-dom'
import { still } from './motion.ts'
type Theme = 'light' | 'dark'

const BANDS = 14
/** One frame of the change: bands of the new theme pass in from alternate sides, like a shuttle laying weft. */
function woven(p: number): string {
  const left = ['0% 0%'], right: string[] = []
  for (let i = 0; i < BANDS; i++) {
    const a = i / BANDS * 100, b = (i + 1) / BANDS * 100 + .15, q = Math.min(1, Math.max(0, p * 1.7 - i / BANDS * .7)), x = (1 - (1 - q) ** 3) * 100
    if (i % 2) right.push(`100% ${a}%`, `${100 - x}% ${a}%`, `${100 - x}% ${b}%`, `100% ${b}%`)
    else left.push(`0% ${a}%`, `${x}% ${a}%`, `${x}% ${b}%`, `0% ${b}%`)
  }
  return `polygon(${[...left, '0% 100%', '100% 100%', ...right.reverse(), '100% 100%', '0% 100%'].join(',')})`
}
export function ThemeToggle() {
  const [theme, set] = useState<Theme>(() => document.documentElement.dataset.theme as Theme)
  const next: Theme = theme === 'dark' ? 'light' : 'dark'
  const toggle = () => {
    const root = document.documentElement
    const apply = () => { root.dataset.theme = next; try { localStorage.setItem('dor-theme', next) } catch { /* private mode: keep it for this visit */ } flushSync(() => set(next)) }
    if (!document.startViewTransition || still()) return apply()
    root.classList.add('theme-changing')
    const t = document.startViewTransition(apply)
    t.ready.then(() => root.animate({ clipPath: Array.from({ length: 41 }, (_, i) => woven(i / 40)) }, { duration: 1000, easing: 'linear', pseudoElement: '::view-transition-new(root)' })).catch(() => {})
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
