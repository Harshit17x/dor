import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Family } from './labels.ts'
import { ease, fit, onTheme, readInk, still, useFrames } from './motion.ts'

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h }
// Four classic weaves. Each says whether the crossing thread lies on top at a given place.
const WEAVES: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r, c) => (r + c) % 4 < 2,
  (r, c) => ((c % 12 < 6 ? c : 11 - (c % 12)) + r) % 4 < 2,
  (r, c) => { const d = Math.abs((c % 16) - 8) + Math.abs((r % 16) - 8); return d % 4 < 2 },
]
/** A cloth woven from a case's own findings: each finding is one coloured band, in the order it was disclosed. */
export function Cloth({ seed, bands, cell = 8, className = '' }: { seed: string; bands: Family[]; cell?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null)
  const [s, setS] = useState({ w: 0, h: 0 })
  const ink = useRef(readInk()), start = useRef(0), wave = useRef({ to: 0, now: 0, x: 0 })
  useLayoutEffect(() => { const o = new ResizeObserver(([e]) => setS({ w: e.contentRect.width, h: e.contentRect.height })); o.observe(box.current!); return () => o.disconnect() }, [])
  const wake = useFrames(box, t => {
    if (!s.w || !s.h || !canvas.current) return false
    if (!start.current) start.current = t
    const quiet = still(), g = fit(canvas.current, s.w, s.h), c = ink.current, h = hash(seed), over = WEAVES[h % WEAVES.length]
    const cols = Math.ceil(s.w / cell) + 1, rows = Math.ceil(s.h / cell) + 1
    const p = quiet ? rows : ease((t - start.current) / 1500) * rows
    const wv = wave.current; wv.now += (wv.to - wv.now) * .07
    g.clearRect(0, 0, s.w, s.h); g.fillStyle = c.warp; g.globalAlpha = .28; g.fillRect(0, 0, s.w, s.h); g.globalAlpha = 1
    const gap = Math.max(1, (rows - 2) / Math.max(1, bands.length))
    for (let r = 0; r < rows; r++) {
      const b = Math.floor((r - 1) / gap), band = r > 0 && b < bands.length && r - 1 - b * gap < Math.max(1, Math.min(3, gap - 1)) ? bands[b] : null
      const weft = band ? c[band] : c.weft
      for (let k = 0; k < cols; k++) {
        const x = k * cell, lift = wv.now > .01 ? Math.sin(k * .34 - t * .005 + r * .16) * 3.4 * wv.now * Math.exp(-((x - wv.x) ** 2) / 26000) : 0, y = r * cell + lift
        const laid = r < Math.floor(p) || (r === Math.floor(p) && (r % 2 ? cols - k : k) / cols < p % 1)
        const top = laid && over(r, k)
        g.fillStyle = top ? weft : c.warp
        if (top) g.fillRect(x - .5, y + 1, cell + 1, cell - 2); else g.fillRect(x + 1, y - .5, cell - 2, cell + 1)
        g.fillStyle = '#fff'; g.globalAlpha = (top ? .2 : .1) + Math.max(0, lift) * .06; if (top) g.fillRect(x, y + 1.5, cell, 1.2); else g.fillRect(x + 1.5, y, 1.2, cell)
        g.fillStyle = '#000'; g.globalAlpha = .16; if (top) g.fillRect(x, y + cell - 2.2, cell, 1.2); else g.fillRect(x + cell - 2.2, y, 1.2, cell); g.globalAlpha = 1
      }
    }
    return !quiet && (p < rows - .01 || wv.to > 0 || wv.now > .01)
  }, [s.w, s.h, seed, bands.join()])
  useEffect(() => onTheme(() => { ink.current = readInk(); wake.current() }), [wake])
  // The whole card can make the cloth ripple, not only the cloth itself.
  useEffect(() => {
    const el = box.current!.closest('a') ?? box.current!
    const m = (e: Event) => { wave.current.to = 1; wave.current.x = (e as PointerEvent).clientX - box.current!.getBoundingClientRect().left; wake.current() }
    const l = () => { wave.current.to = 0 }
    el.addEventListener('pointermove', m); el.addEventListener('pointerleave', l)
    return () => { el.removeEventListener('pointermove', m); el.removeEventListener('pointerleave', l) }
  }, [wake])
  return <div ref={box} className={`cloth ${className}`} aria-hidden="true"><canvas ref={canvas} style={{ width: s.w, height: s.h }} /></div>
}
