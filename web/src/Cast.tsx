import type { Account } from '../../shared/types.ts'
import { Logo } from './Logo.tsx'
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h }
const TONE = ['#E2DDFD', '#FFD7F0', '#99FFF9', '#B7EFB2', '#FF5A1F', '#FFEF99', '#B1B1AF']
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
      <path d={BODY[(h >>> 3) % 4]} fill={TONE[h % 7]} className="skin" />
      <path d="M1.500 15.500c5-1.500 32-1.500 37 0 .8 3 .6 6-.5 9-3 1.500-10 1.800-14 0-1.500-.8-2.500-1.300-4-1.300s-2.500.5-4 1.300c-4 1.800-11 1.500-14 0-1.100-3-1.300-6-.5-9z" fill="#141416" />
      <g className="eyes" style={{ animationDelay: `${-(h % 50) / 10}s` }}><ellipse cx="13" cy="19.800" rx="3.500" ry="3.100" fill="#fff" /><ellipse cx="27" cy="19.800" rx="3.500" ry="3.100" fill="#fff" /><circle cx={13 + look} cy="20" r="1.500" fill="#141416" /><circle cx={27 + look} cy="20" r="1.500" fill="#141416" /></g>
    </svg>
  )
}
/** The letter ड from the word डोर. Outline from Anek Devanagari (SIL Open Font License). */
const DA = 'M20.67 11H28.57L28.34 7.6H20.42ZM26.16 9.85H21.72V12.65L26.16 12.65ZM28.87 11 28.62 7.6H11.13L11.37 11ZM21.71 9.96V14.93Q22.01 14.99 22.62 15.12Q23.23 15.24 23.94 15.39Q24.65 15.54 25.26 15.67Q25.87 15.8 26.16 15.85V9.96ZM12.84 21.44 13.13 25.25Q14.52 25.92 16.3 26.26Q18.08 26.6 20.22 26.6Q22.86 26.6 24.41 26.06Q25.96 25.51 26.62 24.46Q27.29 23.42 27.29 21.92V21.73Q27.29 20.34 26.72 19.35Q26.15 18.37 24.92 17.85Q23.69 17.32 21.7 17.32Q20.6 17.32 19.74 17.45Q18.87 17.58 17.96 17.82Q17.73 17.67 17.6 17.45Q17.47 17.24 17.47 16.96V16.9Q17.47 16.5 17.76 16.21Q18.05 15.93 18.8 15.77Q19.56 15.62 20.97 15.62Q22.34 15.62 23.6 15.7Q24.86 15.78 26.16 15.94V13.09Q24.52 12.8 22.92 12.64Q21.31 12.47 19.54 12.47Q17.17 12.47 15.73 12.99Q14.29 13.5 13.63 14.47Q12.97 15.44 12.97 16.82V16.96Q12.97 18.63 13.92 19.73Q14.86 20.84 16.62 21.37Q17.61 21.05 18.59 20.86Q19.57 20.67 20.66 20.67Q21.5 20.67 21.96 20.81Q22.41 20.94 22.59 21.2Q22.76 21.46 22.76 21.82V21.86Q22.76 22.3 22.51 22.57Q22.26 22.85 21.56 22.98Q20.86 23.11 19.51 23.11Q17.79 23.11 16.08 22.66Q14.37 22.21 12.84 21.44Z'
/** Dor itself: a kite that is also a shield. Dor means the line that flies a kite. */
export const Mark = ({ size = 48 }: { size?: number }) => (
  <svg className="mark" viewBox="0 0 40 40" width={size} height={size} aria-hidden="true">
    <path d="M20 33l4.200 6.300h-8.400z" fill="#C93A00" />
    <path d="M18.700 1.500q1.300-1 2.600 0L35.700 12.400q1.700 1.300 1.100 3.300C34.200 24.300 28.600 31 20 35.800 11.400 31 5.800 24.300 3.200 15.700q-.6-2 1.100-3.300z" fill="#FF7A45" />
    <path d="M20 1q.7 0 1.300.5L35.700 12.400q1.700 1.300 1.100 3.300C34.200 24.300 28.600 31 20 35.800z" fill="#FF5A1F" />
    <path d={DA} transform="translate(20 19) scale(.82) translate(-20 -17.100)" fill="#10054D" />
  </svg>
)
/** An account: its character, with the platform in the corner. */
export const Face = ({ a, size = 44 }: { a: Pick<Account, 'platform' | 'handle'>; size?: number }) => <span className="face" style={{ width: size, height: size }}><Mask seed={a.handle} size={size} /><Logo p={a.platform} size={Math.max(15, Math.round(size * .42))} /></span>
