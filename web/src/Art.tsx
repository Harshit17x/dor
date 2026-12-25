import { useEffect, useRef } from 'react'
import { Mark } from './Cast.tsx'
import { still } from './motion.ts'
import { EN } from './lang.tsx'
/** The dotted artwork on the main page. Every dot is worked out here: no picture files are used. */
const LIME = '#B6F25C'
type Draw = (g: CanvasRenderingContext2D, w: number, h: number, now: number, at: { x: number; y: number } | null) => void
/** A canvas that fits its box, and only draws while it is on the screen. */
function useCanvas(make: () => Draw, fps: number) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!, draw = make(); let w = 0, h = 0, raf = 0, last = 0, at: { x: number; y: number } | null = null
    const paint = (now: number) => { if (w) draw(g, w, h, now, at) }
    const loop = (now: number) => { raf = requestAnimationFrame(loop); if (now - last > 1000 / fps - 4) { last = now; paint(now) } }
    const size = new ResizeObserver(() => { const d = Math.min(2, devicePixelRatio); w = c.clientWidth; h = c.clientHeight; c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); paint(performance.now()) })
    const seen = new IntersectionObserver(([e]) => { cancelAnimationFrame(raf); if (e.isIntersecting && !still()) raf = requestAnimationFrame(loop) })
    const move = (e: PointerEvent) => { const b = c.getBoundingClientRect(); at = { x: e.clientX - b.left, y: e.clientY - b.top } }
    const theme = new MutationObserver(() => paint(performance.now())); theme.observe(document.documentElement, { attributeFilter: ['data-theme'] })
    size.observe(c); seen.observe(c); addEventListener('pointermove', move, { passive: true })
    return () => { cancelAnimationFrame(raf); size.disconnect(); seen.disconnect(); theme.disconnect(); removeEventListener('pointermove', move) }
  }, [])
  return ref
}
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), step = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21].map(v => (v + .5) / 64)

/** How bright the eye is at a point. The eye is 2 wide; `shut` closes the lid; gx and gy are where it looks. */
function eye(x: number, y: number, shut: number, gx: number, gy: number) {
  const s = Math.max(0, 1 - x * x), low = .3 * s ** .85, open = -.5 * s ** .72 * (1 - .1 * x), top = open + (low - open) * shut
  if (Math.abs(x) < 1 && y > top && y < low) {
    const r = Math.hypot(x - gx, y - gy), shade = step(0, .16, y - top)
    if (r < .17) return 0
    if (r < .4) { const a = Math.atan2(y - gy, x - gx); return (.34 + .3 * step(.17, .3, r) + .16 * Math.sin(a * 23) * Math.sin(a * 7 + 1)) * (1 - .9 * step(.34, .4, r)) * (.35 + .65 * shade) }
    return clamp(1.02 - .5 * Math.abs(x) ** 3) * (.3 + .7 * shade)
  }
  const up = top - y, out = Math.hypot(x * .72, y + .05)
  let b = .5 * (1 - step(.75, 1.5, out)) * (.75 + .25 * Math.sin(x * 2 + 1.2))
  if (Math.abs(x) < 1.04 && up >= 0) {
    b *= step(.018, .06, up) * (1 - .8 * Math.exp(-(((up - .15 * (1 - .5 * shut)) / .03) ** 2)))                                 // lash line and the fold of the lid
    const lean = x * 1.1, lash = Math.abs(((x - up * lean) * 15 % 1 + 1) % 1 - .5); if (up < .15 - .06 * Math.abs(x) && lash < .2 * (1 - up / .15)) b = 0
  } else if (Math.abs(x) < 1) b *= .35 + .65 * step(0, .07, y - low)
  const brow = -.86 + .22 * x * x - .1 * x; if (x > -1.05 && x < 1.2) b *= 1 - .95 * step(.13, .05, Math.abs(y - brow) / (1 - .35 * Math.abs(x))) * (.75 + .25 * Math.sin(x * 60 + y * 40))
  return b
}
/** An eye that looks towards the pointer, with Dor's kite in the pupil. */
export function Eye() {
  const kite = useRef<HTMLSpanElement>(null)
  const ref = useCanvas(() => {
    let gx = 0, gy = -.06, was = ''
    return (g, w, h, now, at) => {
      const cell = w < 600 ? 3 : 4, a = Math.min(w * .4, h * .92), cx = w / 2, cy = h * .6
      const tx = at ? clamp((at.x - cx) / w, -.5, .5) * .5 : Math.sin(now / 2600) * .13, ty = at ? clamp((at.y - cy) / innerHeight, -.5, .5) * .2 - .06 : -.06
      gx += (tx - gx) * .08; gy += (ty - gy) * .08
      const t = now % 7000, shut = still() ? 0 : t < 320 ? Math.sin(t / 320 * Math.PI) : 0, key = `${w} ${gx.toFixed(3)} ${gy.toFixed(3)} ${shut.toFixed(2)}`
      if (key === was) return; was = key
      g.clearRect(0, 0, w, h); g.fillStyle = LIME; g.beginPath()
      for (let j = 0, y = 0; y < h; j++, y += cell) for (let i = 0, x = 0; x < w; i++, x += cell) if (eye((x - cx) / a, (y - cy) / a, shut, gx, gy) > BAYER[(j & 7) * 8 + (i & 7)]) g.rect(x, y, cell - .8, cell - .8)
      g.fill()
      if (kite.current) { kite.current.style.transform = `translate(${cx + gx * a}px,${cy + gy * a}px) translate(-50%,-50%) scale(${a / 330})`; kite.current.style.opacity = shut > .45 ? '0' : '1' }
    }
  }, 30)
  return <div className="eye" aria-hidden="true"><canvas ref={ref} /><span ref={kite}><Mark size={76} /></span></div>
}

// The same made-up test details the app shows, as if Dor were writing them down.
const LINES = EN ? ['new_message("@quickrupee_agent")', '  found.upi_id = "rk.trade@testupi"', '  found.phone  = "+44 7700 900142"', '  evidence.save(message, time)', 'if asked in ["OTP", "PIN", "password"]:', '  stop()', '  # the AI never goes here', 'for account in accounts:', '  if account.upi_id == found.upi_id:', '    leads.link(account, found)', '    # a lead, not proof', 'found.website = "fastgain.example"', '  reply = ai.write(chat, next_step)', '  if guard.allows(reply): send(reply)', '  else: hold(reply)', 'log.write("name changed", 2)', 'case.decision = "investigator"']
  : ['naya_message("@quickrupee_agent")', '  mila.upi_id = "rk.trade@testupi"', '  mila.phone  = "+44 7700 900142"', '  sabut.save(message, samay)', 'if poocha in ["OTP", "PIN", "पासवर्ड"]:', '  roko()', '  # yahan AI kabhi nahi jaata', 'for account in accounts:', '  if account.upi_id == mila.upi_id:', '    suraag.jodo(account, mila)', '    # suraag hai, saboot nahi', 'mila.website = "fastgain.example"', '  jawab = ai.likho(chat, agla_kadam)', '  if guard.theek(jawab): bhejo(jawab)', '  else: roko(jawab)', 'log.likho("naam badla", 2)', 'case.faisla = "investigator karega"']
const WARN = ['......##......', '......##......', '.....#..#.....', '.....#..#.....', '....#.##.#....', '....#.##.#....', '...#..##..#...', '...#..##..#...', '..#...##...#..', '..#........#..', '.#....##....#.', '.#....##....#.', '##############']
/** Quiet lines of code behind the app window. One line lights up at a time. */
export function Code() {
  const ref = useCanvas(() => {
    let was = ''
    return (g, w, h, now) => {
      const on = Math.floor(now / 900), key = `${w} ${h} ${on}`; if (key === was) return; was = key
      g.clearRect(0, 0, w, h); g.font = '500 13px ui-monospace,Menlo,Consolas,monospace'; g.textBaseline = 'top'
      const wide = 330, rows = Math.ceil(h / 21), cols = Math.ceil(w / wide)
      for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { const lit = (on * 7) % rows === r && (on * 3) % cols === c; g.fillStyle = lit ? LIME : (r * 5 + c * 3) % 11 === 0 ? '#C4532E' : (r + c) % 3 ? '#3C5A2C' : '#5C8A3C'; g.fillText(LINES[(r + c * 6) % LINES.length], 18 + c * wide, 10 + r * 21) }
      for (const [x, y, s, k] of [[w * .06, h - 118, 7, '#FF5A1F'], [w * .86, h - 96, 5.500, LIME]] as const) { if (w < 600 && k === LIME) continue; g.fillStyle = '#0A0B09'; g.fillRect(x - 14, y - 12, s * 14 + 28, s * 13 + 24); g.fillStyle = k; WARN.forEach((l, j) => [...l].forEach((p, i) => p === '#' && g.fillRect(x + i * s, y + j * s, s, s))) }
    }
  }, 4)
  return <canvas ref={ref} className="code" aria-hidden="true" />
}
/** Faint dots around the edges of the first screen, in the ink of the current theme. */
export function Dust() {
  const ref = useCanvas(() => {
    let was = ''
    return (g, w, h) => {
      const theme = document.documentElement.dataset.theme, key = `${w} ${h} ${theme}`; if (key === was) return; was = key
      g.clearRect(0, 0, w, h); g.fillStyle = theme === 'dark' ? '#B6F25C52' : '#1111112E'; g.beginPath()
      for (let j = 0, y = 0; y < h; j++, y += 5) for (let i = 0, x = 0; x < w; i++, x += 5) {
        const u = (x - w / 2) / (w / 2), v = (y - h * .46) / (h / 2), b = step(.86, 1.75, Math.hypot(u, v * .95)) * (.62 + .38 * Math.sin(u * 5 + Math.sin(v * 4) * 1.6)) * step(0, 150, y)
        if (b > BAYER[(j & 7) * 8 + (i & 7)]) g.rect(x, y, 3, 3)
      }
      g.fill()
    }
  }, 5)
  return <canvas ref={ref} className="dust" aria-hidden="true" />
}
