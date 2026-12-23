import type { Platform } from '../../shared/types.ts'
const P: Record<string, string> = {
  today: 'M4 19c4 0 4-12 8-12s4 8 8 8M4 5v14h16',
  cases: 'M4 7.5V18a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 18V9.5A1.5 1.5 0 0 0 18.5 8H12L10 5.5H5.500A1.5 1.5 0 0 0 4 7z',
  matches: 'M7.500 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16.500 20a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM10 8.500c4 1 1 6 4 7',
  connections: 'M9 4v4M15 4v4M7 8h10v3a5 5 0 0 1-10 0zM12 16v4',
  record: 'M8 5h8M8 12h8M8 19h8M12 5v14',
  check: 'M5 12.500 10 17l9-10', cross: 'M6 6l12 12M18 6 6 18', edit: 'M5 19l1-4L16 5l3 3L9 18zM14 7l3 3',
  pause: 'M9 6v12M15 6v12', play: 'M8 5.500v13l10-6.500z', stop: 'M7 7h10v10H7z',
  hand: 'M7 12V7a1.500 1.500 0 0 1 3 0v4V5.500a1.500 1.500 0 0 1 3 0V11V7a1.500 1.500 0 0 1 3 0v7c0 4-2 6-5 6s-4-1-6-4l-2-3c0-1.500 1.500-2 2.500-1z',
  arrow: 'M5 12h14M13 6l6 6-6 6', plus: 'M12 5v14M5 12h14', shield: 'M12 4l7 2.500V12c0 4-3 7-7 8-4-1-7-4-7-8V6.500zM9 12l2 2 4-4',
  cut: 'M7 9.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM7 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM9 8.500 20 18M9 15.500 20 6', knot: 'M2 14h7c5 0 7-5 4-7s-6 1-3 5 7 2 4 2h8',
  telegram: 'M4 11.500 20 5l-3 14-5-4-2.500 3-.5-5L17 8', instagram: 'M8 4.500h8A3.500 3.500 0 0 1 19.500 8v8a3.500 3.500 0 0 1-3.500 3.500H8A3.500 3.500 0 0 1 4.500 16V8A3.500 3.500 0 0 1 8 4.500zM12 15.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM16.500 7.500v.01',
  whatsapp: 'M5 19l1-3.500A7.500 7.500 0 1 1 9 18.300zM9.500 9c0 3 2.500 5.500 5.500 5.500', messenger: 'M12 4.500c4.500 0 8 3 8 7s-3.500 7-8 7c-1 0-1.800-.1-2.600-.4L6.500 20v-3A6.700 6.700 0 0 1 4 11.500c0-4 3.500-7 8-7zM8 13l3-3 2 2 3-2.500',
  x: 'M5 5l14 14M19 5 5 19', web: 'M5 10v9h14v-9M4 10l1.500-5h13L20 10c0 1.500-1 2.500-2.700 2.500S14.700 11.500 14.700 10c0 1.500-1 2.500-2.700 2.500S9.300 11.500 9.300 10c0 1.500-1 2.500-2.700 2.500S4 11.500 4 10zM10 19v-4h4v4',
}
export const Icon = ({ name, size = 18 }: { name: keyof typeof P | Platform; size?: number }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name]} /></svg>
)
/** A woven mark made from the account handle: the same handle always gives the same weave. Never a face. */
export function Weave({ seed, size = 36 }: { seed: string; size?: number }) {
  let h = 2166136261
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0
  const over = (r: number, c: number) => (h >> ((r * 4 + c) % 31)) & 1
  const hue = ['money', 'contact', 'identity'][h % 3]
  const at = [6, 14, 22, 30]
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" className="weave" aria-hidden="true">
      <rect width="36" height="36" rx="9" fill="var(--sunken)" />
      {at.map((x, c) => <path key={'v' + c} d={`M${x} 3v30`} stroke="var(--ink-3)" strokeWidth="3.200" strokeLinecap="round" />)}
      {at.map((y, r) => at.map((x, c) => over(r, c) ? <path key={r + '-' + c} d={`M${x - 4} ${y}h8`} stroke={`var(--${hue})`} strokeWidth="3.600" /> : null))}
    </svg>
  )
}
/** The line style tells how sure a finding is: solid, dashed, dotted. */
export const Strand = ({ basis }: { basis: 'observed' | 'claim' | 'inference' }) => (
  <svg width="22" height="6" aria-hidden="true" className="strand"><path d="M1 3h20" stroke="currentColor" strokeWidth="1.800" strokeLinecap="round" strokeDasharray={basis === 'observed' ? undefined : basis === 'claim' ? '5 4' : '0.1 4'} /></svg>
)
