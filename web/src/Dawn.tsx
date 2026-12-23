import { useEffect, useRef } from 'react'
/** Dawn over the rooftops, where the rising sun is a radar. It sits on the section's gradient, stays pale and moves slowly, so the text in front leads. */
function roofs(seed: number, base: number, tall: number) {
  let x = -20, h = seed, d = '', lit: [number, number][] = []
  const rnd = () => (h = (h * 16807) % 2147483647) / 2147483647
  while (x < 1460) {
    const w = 70 + rnd() * 100, y = Math.round(base - rnd() * tall), t = rnd()
    d += `M${x} 900V${y}h${w}V900z`
    if (t < .35) d += `M${x + w * .2} ${y}v-18h26v18z`                                                                                     // water tank
    else if (t < .55) d += `M${x + w * .5} ${y}v-42h3v42zM${x + w * .5 - 12} ${y - 37}h27v3h-27zM${x + w * .5 - 8} ${y - 28}h19v3h-19z` // aerial
    else if (t < .75) d += `M${x + 12} ${y}a18 20 0 0 1 36 0z`                                                                           // dome
    if (rnd() > .4) lit.push([x + 18 + rnd() * (w - 44), y + 20 + rnd() * 24])
    x += w - 1
  }
  return { d, lit }
}
const FAR = roofs(77, 800, 50), NEAR = roofs(4211, 862, 46)
// Real words, one per column, at the edges only: evidence, beware, careful, 1930 (the cybercrime helpline), guard, scam.
const WORDS: [number, string[]][] = [[52, ['स', 'बू', 'त']], [132, ['ख', 'ब', 'र', 'दा', 'र']], [212, ['सा', 'व', 'धा', 'न']], [1228, ['१', '९', '३', '०']], [1308, ['प', 'ह', 'रा']], [1388, ['ठ', 'गी']]]
const KITES = [[196, 560, .8, '#2E2460', '#10054D', '#99FFF9', -12], [1262, 540, .86, '#FF7A45', '#FF5A1F', '#10054D', 12], [318, 404, .5, '#FFF6C4', '#FFEF99', '#10054D', 14]] as const
export function Dawn({ kites = false }: { kites?: boolean }) {
  const ref = useRef<SVGSVGElement>(null)
  // Nothing moves while it is off the screen.
  useEffect(() => { const v = new IntersectionObserver(([e]) => ref.current?.classList.toggle('resting', !e.isIntersecting)); v.observe(ref.current!); return () => v.disconnect() }, [])
  return (
    <svg ref={ref} className="dawn resting" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs><radialGradient id="glow"><stop offset="0" stopColor="#FFEF99" stopOpacity=".95" /><stop offset=".45" stopColor="#FFEF99" stopOpacity=".45" /><stop offset="1" stopColor="#FFEF99" stopOpacity="0" /></radialGradient>
        <linearGradient id="beam" x1="1" y1="0" x2="0" y2=".7"><stop offset="0" stopColor="#fff" stopOpacity=".5" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient></defs>
      <g className="words">{WORDS.map(([x, w], i) => <g key={x} style={{ animationDelay: `${-i * 9}s` }}>{w.map((l, k) => <text key={k} x={x} y={k * 44} textAnchor="middle">{l}</text>)}</g>)}</g>
      <g transform="translate(720 800)"><circle r="430" fill="url(#glow)" /><path className="beam" d="M0 0V-430A430 430 0 0 1 430 0z" fill="url(#beam)" />
        <g fill="none" stroke="#fff"><circle r="150" strokeWidth="2" strokeOpacity=".9" /><circle r="245" strokeWidth="2" strokeOpacity=".7" /><circle r="340" strokeWidth="1.500" strokeOpacity=".55" /><circle r="430" strokeWidth="1.500" strokeOpacity=".4" /><circle r="446" strokeWidth="9" strokeOpacity=".45" strokeDasharray="1.500 14.070" /></g></g>
      <path d={FAR.d} fill="#FF8C78" /><path d={NEAR.d} fill="#F2502B" />
      <g fill="#FFEF99">{NEAR.lit.map(([x, y], i) => <rect key={i} x={x} y={y} width="9" height="13" rx="1.500" />)}</g>
      {kites && KITES.map(([x, y, s, a, b, c, r], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}><g className="drift" style={{ animationDelay: `${-i * 4}s` }}><path d="M0 48l12 20h-24z" fill={b} /><path d="M0-52 46-14C38 18 24 38 0 54-24 38-38 18-46-14z" fill={a} /><path d="M0-52 46-14C38 18 24 38 0 54z" fill={b} /><path d="M-9-6v-7a9 9 0 0 1 18 0v7m-22 0h26v20h-26z" fill="none" stroke={c} strokeWidth="4" strokeLinejoin="round" /></g></g>)}
    </svg>
  )
}
