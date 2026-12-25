import { Mark } from './Cast.tsx'
import { Icon } from './icons.tsx'
import { t } from './lang.tsx'
// What the AI must never ask for or do. Each one flies at the shield and is turned away.
const NO = [['OTP', 'a'], ['PIN', 'b'], [t('Password', 'पासवर्ड'), 'c'], [t('₹ Money', '₹ पैसा'), 'd']] as const
const TICKS = Array.from({ length: 60 }, (_, i) => i * 6)
/** The safety guard, drawn as a shield with a scanner around it. */
export const Guard = () => (
  <div className="guard" aria-hidden="true">
    <svg viewBox="0 0 400 400"><g className="spin">{TICKS.map(a => <path key={a} d={a % 30 ? 'M200 22v7' : 'M200 18v15'} transform={`rotate(${a} 200 200)`} strokeWidth={a % 30 ? 1.500 : 3} />)}</g>
      <circle cx="200" cy="200" r="150" strokeWidth="1.500" strokeOpacity=".35" /><g className="spin back"><circle cx="200" cy="200" r="150" pathLength="100" strokeDasharray="14 86" strokeWidth="4" strokeLinecap="round" /><circle cx="200" cy="200" r="150" pathLength="100" strokeDasharray="6 94" strokeDashoffset="-52" strokeWidth="4" strokeLinecap="round" stroke="#B6F25C" /></g>
      <circle cx="200" cy="200" r="112" strokeWidth="1.500" strokeDasharray="3 9" strokeOpacity=".7" /></svg>
    <span className="guard-mark"><Mark size={150} /><i /></span>
    {NO.map(([t, k]) => <b key={k} className={`no ${k}`}><Icon name="cross" size={15} />{t}</b>)}
  </div>
)
