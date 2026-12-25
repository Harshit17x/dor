import { useEffect, useRef, type ReactNode } from 'react'
import type { Platform } from '../../shared/types.ts'
import { Mark } from './Cast.tsx'
import { PLATFORM } from './labels.ts'
import { Logo } from './Logo.tsx'
import { still } from './motion.ts'
import { t } from './lang.tsx'

const RING: [Platform, string][] = [['telegram', t('40% profit every week, sir', 'Har hafte 40% profit, sir')], ['instagram', t('Sale ends tonight, pay now', 'Sale aaj raat tak, abhi pay karo')], ['whatsapp', t('Rate hotels, ₹50 per task', 'Hotel rate karo, ₹50 per task')], ['x', t('DM me for an IPO slot', 'IPO slot ke liye DM karo')], ['messenger', t('Loan approved, just pay the fee', 'Loan approved, bas fee bhar do')], ['web', t('UPI only, no cash on delivery', 'Sirf UPI, COD nahi milega')]]

/** The platforms circle the headline. Near ones pass in front and larger; now and then one of them rings with a scam message. */
export function Orbit({ children }: { children: ReactNode }) {
  const ring = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ring.current!, items = [...el.querySelectorAll<HTMLElement>('.sat')]
    let id = 0, last = 0, turn = -.35, speed = 1, slow = false, ringing = -1, next = 1500, seen = true
    const draw = () => {
      const w = el.clientWidth, h = el.clientHeight, a = w / 2 - 46, b = h / 2 - 62
      items.forEach((s, i) => {
        const t = turn + i * Math.PI / 3, y = Math.sin(t), near = (y + 1) / 2
        s.style.transform = `translate(${w / 2 + Math.cos(t) * a}px,${h / 2 + y * b}px) translate(-50%,-50%) scale(${(.8 + near * .3).toFixed(3)})`
        s.style.zIndex = near > .5 ? '3' : '1'
        s.classList.toggle('low', y > 0)
      })
    }
    const step = (now: number) => {
      const dt = Math.min(40, last ? now - last : 16); last = now
      speed += ((slow ? 0 : 1) - speed) * .08; turn += dt * .00016 * speed; draw()
      if (now > next) {
        items[ringing]?.classList.remove('calling'); ringing = -1
        // Only ring at the top or bottom of the circle, where the message has room.
        const free = items.map((_, i) => i).filter(i => Math.abs(Math.sin(turn + i * Math.PI / 3)) > .8)
        if (free.length) { ringing = free[Math.floor(Math.random() * free.length)]; items[ringing].classList.add('calling') }
        next = now + 2600
      }
      id = seen ? requestAnimationFrame(step) : 0
    }
    draw(); const size = new ResizeObserver(draw); size.observe(el)
    if (still()) return () => size.disconnect()
    const view = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen && !id) { last = 0; id = requestAnimationFrame(step) } }); view.observe(el)
    const over = (e: Event) => { slow = !!(e.target as Element).closest?.('.sat') }, out = () => { slow = false }
    el.addEventListener('pointerover', over); el.addEventListener('pointerleave', out)
    return () => { cancelAnimationFrame(id); id = -1; seen = false; size.disconnect(); view.disconnect(); el.removeEventListener('pointerover', over); el.removeEventListener('pointerleave', out) }
  }, [])
  return (
    <div className="orbit">
      <div className="ring" ref={ring}><svg className="ring-line" aria-hidden="true"><ellipse cx="50%" cy="50%" rx="calc(50% - 46px)" ry="calc(50% - 62px)" /><ellipse className="pulse" pathLength="100" cx="50%" cy="50%" rx="calc(50% - 46px)" ry="calc(50% - 62px)" /></svg><span className="ring-mid"><Mark size={84} /></span>
        {RING.map(([p, say]) => <div key={p} className="sat"><span className="shake"><Logo p={p} size={62} /></span><b>{PLATFORM[p]}</b><i aria-hidden="true">{say}</i></div>)}</div>
      <div className="orbit-mid">{children}</div>
    </div>
  )
}
