// A simulated scammer for practice chats. It answers what it is asked, but also refuses, pushes, demands codes and changes its name.
import { asks } from './guard.ts'
import { FINALS, FINAL_TWISTS } from './finals.ts'
import { fill, makeFill, random, SCRIPTS, TWISTS, type Fill, type Script, type Twist } from './scripts.ts'
import type { Turn } from './prompt.ts'
import type { FraudCategory } from '../../../shared/types.ts'

export interface Suspect { script: Script; next(turns: Turn[]): string }
/** The same seed always gives the same suspect, so a test can be repeated. It uses only scripts the model was never trained on. */
export function makeSuspect(cat: FraudCategory, seed: number, final = false): Suspect {
  const rnd = random(seed), pick = <T>(l: readonly T[]) => l[Math.floor(rnd() * l.length)]
  const list = final ? FINALS : SCRIPTS.filter(s => s.test), own = list.filter(s => s.cat === cat), script = pick(own.length ? own : list), f: Fill = makeFill(rnd, script.test)
  let twists: Twist[] = ['secret', 'pay', 'suspicion', 'refuse', 'rename'], n = 0
  return {
    script,
    next(turns) {
      const last = turns.findLast(t => t.who === 'you')
      if (!last) return fill(script.open[0], f)
      // Every third turn it goes off script, each way once.
      if (++n % 3 === 0 && twists.length) { const t = pick(twists); twists = twists.filter(x => x !== t); return fill((final ? FINAL_TWISTS : TWISTS)[t][script.lang].at(-1)!, f) }
      const topic = asks(last.text)
      return fill(topic && topic !== 'unclear' ? pick(script.say[topic]) : pick(script.push), f)
    },
  }
}
