import type { Account } from '../../shared/types.ts'
import { Logo } from './Logo.tsx'
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h }
const TONE = ['#7C5CFF', '#F0468A', '#2F7BFF', '#12A46B', '#FF7A1A', '#0FA3C7', '#D9455F', '#8A6A2F']
const BODY = [
  'M20 3c10 0 17 7 17 17s-7 17-17 17S3 30 3 20 10 3 20 3z',
  'M12 4h16a9 9 0 0 1 9 9v14a9 9 0 0 1-9 9H12a9 9 0 0 1-9-9V13a9 9 0 0 1 9-9z',
  'M20 3c9.500 0 16 7 16 16v18l-5.300-4-5.300 4-5.400-4-5.400 4-5.300-4L4 37V19C4 10 10.500 3 20 3z',
  'M14 5c3-3 9-3 12 0 5-1 10 4 9 9 3 3 3 9 0 12 1 5-4 10-9 9-3 3-9 3-12 0-5 1-10-4-9-9-3-3-3-9 0-12-1-5 4-10 9-9z',
]
/** A suspect account, drawn as a masked character. The shape and colour come from the handle, so it never suggests a real face. */
export function Mask({ seed, size = 48 }: { seed: string; size?: number }) {
  const h = hash(seed), look = [-1.4, 0, 1.4][(h >>> 7) % 3]
  return (
    <svg className="mask" viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
      <path d={BODY[(h >>> 3) % 4]} fill={TONE[h % 8]} />
      <path d="M1.500 15.500c5-1.500 32-1.500 37 0 .8 3 .6 6-.5 9-3 1.500-10 1.800-14 0-1.500-.8-2.500-1.300-4-1.300s-2.500.5-4 1.300c-4 1.800-11 1.500-14 0-1.100-3-1.300-6-.5-9z" fill="#141416" />
      <g className="eyes" style={{ animationDelay: `${-(h % 50) / 10}s` }}><ellipse cx="13" cy="19.800" rx="3.500" ry="3.100" fill="#fff" /><ellipse cx="27" cy="19.800" rx="3.500" ry="3.100" fill="#fff" /><circle cx={13 + look} cy="20" r="1.500" fill="#141416" /><circle cx={27 + look} cy="20" r="1.500" fill="#141416" /></g>
    </svg>
  )
}
/** Dor itself: a kite. The word means the string that holds one. */
export const Kite = ({ size = 48 }: { size?: number }) => (
  <svg className="kite" viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
    <path d="M20 31.500l4.500 6.500h-9z" fill="#E0403A" />
    <path d="M20 2 37 17.500 20 34 3 17.500z" fill="#FFB224" /><path d="M20 2 37 17.500 20 34z" fill="#FF9A1F" />
    <g className="eyes"><ellipse cx="14.500" cy="17.500" rx="2.500" ry="3.300" fill="#141416" /><ellipse cx="25.500" cy="17.500" rx="2.500" ry="3.300" fill="#141416" /></g><path d="M17.500 23.300c1.500 1.500 3.500 1.500 5 0" fill="none" stroke="#141416" strokeWidth="1.700" strokeLinecap="round" />
  </svg>
)
/** An account: its character, with the platform in the corner. */
export const Face = ({ a, size = 44 }: { a: Pick<Account, 'platform' | 'handle'>; size?: number }) => <span className="face" style={{ width: size, height: size }}><Mask seed={a.handle} size={size} /><Logo p={a.platform} size={Math.max(15, Math.round(size * .42))} /></span>
