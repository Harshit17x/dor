import { useEffect, useRef } from 'react'
/** Night watch over the rooftops: a radar sweeps, Hindi letters fall like code, and shield kites keep guard. Every shape is drawn here in code. */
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
    x += w - 1
  }
  return { d, bits }
}
const FAR = roofs(77, 660, 70, 900), NEAR = roofs(4211, 780, 90, 900)
// The falling columns spell real words: evidence, scam, careful, check, thread, guard, 1930 (the cybercrime helpline), beware. The middle ones are faint, to keep text readable.
const WORDS = [['स', 'बू', 'त'], ['ठ', 'गी'], ['सा', 'व', 'धा', 'न'], ['जाँ', 'च'], ['डो', 'र'], ['प', 'ह', 'रा'], ['१', '०', '९', '३', '०'], ['ख', 'ब', 'र', 'दा', 'र']]
const RAIN = Array.from({ length: 18 }, (_, i) => ({ x: 40 + i * 80, letters: [0, 1, 2, 3].flatMap(k => WORDS[(i * 5 + k * 3) % WORDS.length]).slice(0, 13), s: 13 + (i * 7) % 11, d: -(i * 5.3) % 24, o: (.18 + (i * 3 % 5) * .08) * (i > 4 && i < 14 ? .35 : 1) }))
const KITES = [[150, 170, 1.1, '#FF7A45', '#FF5A1F', -14], [420, 88, .66, '#FFFFFF', '#E2DDFD', 12], [905, 70, .72, '#FFD7F0', '#F5B3DC', 16], [1330, 150, 1.05, '#FF7A45', '#FF5A1F', 12], [66, 470, .66, '#FFEF99', '#F2DB66', 14], [1386, 500, .7, '#99FFF9', '#6FE3DC', -12]] as const
const BLIPS = [[-70, -96, 0], [104, -38, 1.3], [48, 112, 2.6], [-128, 52, 3.900]] as const
export function Sky() {
  const ref = useRef<SVGSVGElement>(null)
  // Nothing moves while it is off the screen.
  useEffect(() => { const v = new IntersectionObserver(([e]) => ref.current?.classList.toggle('resting', !e.isIntersecting)); v.observe(ref.current!); return () => v.disconnect() }, [])
  return (
  <svg ref={ref} className="sky resting" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs><linearGradient id="night" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#10054D" /><stop offset=".5" stopColor="#2E2460" /><stop offset=".7" stopColor="#A8437A" /><stop offset=".84" stopColor="#FF5A1F" /></linearGradient>
      <linearGradient id="sweep" x1="1" y1="0" x2="0" y2=".6"><stop offset="0" stopColor="#99FFF9" stopOpacity=".6" /><stop offset="1" stopColor="#99FFF9" stopOpacity="0" /></linearGradient></defs>
    <path fill="url(#night)" d="M0 0h1440v900H0z" />
    <g className="rain" fill="#99FFF9">{RAIN.map(c => <g key={c.x} opacity={c.o} style={{ animationDuration: `${c.s}s`, animationDelay: `${c.d}s` }}>{c.letters.map((l, i) => <text key={i} x={c.x} y={i * 42} textAnchor="middle" fontSize="26" fill={i === c.letters.length - 1 ? '#fff' : undefined}>{l}</text>)}</g>)}</g>
    <g transform="translate(1284 262) scale(.74)"><circle r="196" fill="#10054D" fillOpacity=".72" /><g fill="none" stroke="#99FFF9" strokeOpacity=".42" strokeWidth="1.500"><circle r="196" /><circle r="132" /><circle r="68" /><path d="M-196 0H196M0-196V196" strokeOpacity=".22" /></g>
      <circle r="208" fill="none" stroke="#99FFF9" strokeOpacity=".5" strokeWidth="7" strokeDasharray="1.500 11.660" />
      <path className="sweep" d="M0 0V-196A196 196 0 0 1 196 0z" fill="url(#sweep)" />
      {BLIPS.map(([x, y, d]) => <g key={d} className="blip" style={{ animationDelay: `${d}s` }}><circle cx={x} cy={y} r="6" fill="#FF5A1F" /><circle cx={x} cy={y} r="14" fill="none" stroke="#FF5A1F" strokeWidth="2" /></g>)}</g>
    <path d={FAR.d} fill="#2E2460" /><path d={NEAR.d} fill="#10054D" />
    <g fill="#FFEF99">{NEAR.bits.map(([x, y], i) => <rect key={i} x={x} y={y} width="9" height="13" rx="1.500" fill={i % 5 ? undefined : '#FFD7F0'} className="lamp" style={{ animationDelay: `${(i * 37) % 60 / 10}s` }} />)}</g>
    {KITES.map(([x, y, s, a, b, r], i) => <g key={i} transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}><g className="fly-kite" style={{ animationDelay: `${-i * 1.7}s`, animationDuration: `${6 + i % 3 * 1.4}s` }}><path d="M0 48l12 20h-24z" fill={b} /><path d="M0-52 46-14C38 18 24 38 0 54-24 38-38 18-46-14z" fill={a} /><path d="M0-52 46-14C38 18 24 38 0 54z" fill={b} /><path d="M-9-6v-7a9 9 0 0 1 18 0v7m-22 0h26v20h-26z" fill="none" stroke="#10054D" strokeWidth="4" strokeLinejoin="round" /></g></g>)}
  </svg>
)
}
