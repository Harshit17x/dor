import { useEffect, useRef } from 'react'
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
export const ease = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3)
export const spring = (t: number) => t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(9 * t)

/** Thread colours come from CSS so canvas drawings follow the theme. */
export type Ink = Record<'money' | 'contact' | 'identity' | 'ink' | 'soft' | 'string' | 'bg' | 'warp' | 'weft', string>
export function readInk(): Ink {
  const s = getComputedStyle(document.documentElement), v = (n: string) => s.getPropertyValue('--' + n).trim()
  return { money: v('money'), contact: v('contact'), identity: v('identity'), ink: v('ink'), soft: v('ink-3'), string: v('string'), bg: v('bg'), warp: v('warp'), weft: v('weft') }
}
export function onTheme(fn: () => void) {
  const o = new MutationObserver(fn); o.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  return () => o.disconnect()
}
/** Sizes a canvas for the screen's pixel density and returns a context drawing in CSS pixels. */
export function fit(c: HTMLCanvasElement, w: number, h: number) {
  const d = Math.min(devicePixelRatio || 1, 2)
  if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d) }
  const g = c.getContext('2d')!; g.setTransform(d, 0, 0, d, 0, 0); return g
}
/** Runs a frame loop only while the element is on screen and the tab is visible. The callback returns false to rest. */
export function useFrames(ref: React.RefObject<Element | null>, frame: (t: number, dt: number) => boolean | void, deps: unknown[]) {
  const wake = useRef(() => {})
  const fn = useRef(frame); fn.current = frame
  useEffect(() => {
    let id = 0, last = 0, seen = true
    const step = (t: number) => { id = 0; const dt = Math.min(40, last ? t - last : 16); last = t; if (fn.current(t, dt) !== false) go() }
    const go = () => { if (!id && seen && !document.hidden) id = requestAnimationFrame(step) }
    wake.current = go
    const o = new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) { last = 0; go() } })
    if (ref.current) o.observe(ref.current)
    const vis = () => { last = 0; go() }
    document.addEventListener('visibilitychange', vis); go()
    return () => { cancelAnimationFrame(id); id = -1; o.disconnect(); document.removeEventListener('visibilitychange', vis); wake.current = () => {} }
    // eslint-disable-next-line
  }, deps)
  return wake
}
