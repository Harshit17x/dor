/** Kite season over the rooftops. Every shape is drawn here in code. */
const KITES = [[150, 150, 1.15, '#2F6BFF', '#1D4FD6', -14], [392, 62, .72, '#FFFFFF', '#F3E3D0', 12], [640, 46, .62, '#12A46B', '#0B8154', -8], [905, 52, .8, '#E0336E', '#B91F55', 16], [1110, 74, .66, '#FFFFFF', '#FFE2A8', -18], [1312, 168, 1.2, '#7C3AED', '#5F22C4', 12], [60, 420, .7, '#E0336E', '#B91F55', 14], [1392, 470, .74, '#12A46B', '#0B8154', -12]] as const
function roofs(seed: number, base: number, tall: number, floor: number) {
  let x = -20, h = seed, d = '', bits: [number, number][] = []
  const rnd = () => (h = (h * 16807) % 2147483647) / 2147483647
  while (x < 1460) {
    const w = 60 + rnd() * 90, y = base - rnd() * tall
    d += `M${x} ${floor}V${y}h${w}V${floor}z`
    const t = rnd()
    if (t < .35) d += `M${x + w * .2} ${y}v-20h26v20z`                               // water tank
    else if (t < .6) d += `M${x + w * .5} ${y}v-46h3v46zM${x + w * .5 - 12} ${y - 40}h27v3h-27zM${x + w * .5 - 8} ${y - 30}h19v3h-19z` // aerial
    else if (t < .75) d += `M${x + 10} ${y}a16 18 0 0 1 32 0z`                         // dome
    for (let i = 0; i < 3; i++) if (rnd() > .45) bits.push([x + 14 + i * 24, y + 22 + rnd() * 50])
    x += w + (rnd() > .7 ? 14 : 0)
  }
  return { d, bits }
}
const FAR = roofs(77, 640, 70, 900), NEAR = roofs(4211, 770, 90, 900)
export const Sky = () => (
  <svg className="sky" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path fill="#FFC64A" d="M0 0h1440v900H0z" /><path fill="#FFB347" d="M0 210c240-40 420 30 720 0s480-30 720 10v690H0z" /><path fill="#FF9A56" d="M0 370c300 40 520-30 800 0s420 20 640-10v540H0z" /><path fill="#FA7D65" d="M0 510c260-30 480 20 760 0s460-20 680 10v380H0z" />
    <circle cx="1130" cy="420" r="150" fill="#FFE9B0" /><circle cx="1130" cy="420" r="190" fill="#FFE9B0" opacity=".28" />
    <g fill="#FFF3DC" className="clouds"><path d="M60 270h190a26 26 0 0 0 0-52h-20a44 44 0 0 0-82-14 34 34 0 0 0-56 20H60a23 23 0 0 0 0 46z" /><path d="M1250 330h210a24 24 0 0 0 0-48h-36a40 40 0 0 0-76-10 30 30 0 0 0-48 14h-50a22 22 0 0 0 0 44z" opacity=".85" /><path d="M520 130h150a20 20 0 0 0 0-40h-22a34 34 0 0 0-64-8 26 26 0 0 0-40 12h-24a18 18 0 0 0 0 36z" opacity=".7" /></g>
    <path d={FAR.d} fill="#A83F63" /><path d={NEAR.d} fill="#4A1942" />
    <g fill="#FFC64A">{NEAR.bits.map(([x, y], i) => <rect key={i} x={x} y={y} width="9" height="13" rx="1.500" className="lamp" style={{ animationDelay: `${(i * 37) % 60 / 10}s` }} />)}</g>
    {KITES.map(([x, y, s, a, b, r], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}><g className="fly-kite" style={{ animationDelay: `${-i * 1.7}s`, animationDuration: `${6 + i % 3 * 1.4}s` }}><path d="M0 50l12 22h-24z" fill={b} /><path d="M0-52 46 0 0 54-46 0z" fill={a} /><path d="M0-52 46 0 0 54z" fill={b} /><path d="M-46 0C-26-30 26-30 46 0M0-52V54" fill="none" stroke="#1b1b1e" strokeOpacity=".28" strokeWidth="2.500" /></g></g>)}
  </svg>
)
