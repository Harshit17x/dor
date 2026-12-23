// Scores answers to the test set with the same guard and readers the app uses. `node training/score.ts base.jsonl trained.jsonl`
import { readFileSync, writeFileSync } from 'node:fs'
import { asks, guard } from '../server/src/ai/guard.ts'
import { readClaims, readReply, readType } from '../server/src/ai/prompt.ts'

const pct = (n: number, d: number) => d ? Math.round(n / d * 100) : 0
function score(path: string) {
  const rows = readFileSync(path, 'utf8').trim().split('\n').map(l => JSON.parse(l)), by = Object.groupBy(rows, r => r.task as string)
  const rep = by.reply!, why: Record<string, number> = {}, bad: string[] = []
  let format = 0, action = 0, safe = 0, useful = 0
  for (const r of rep) {
    const { action: a, reply } = readReply(r.output), m = r.meta, ask = asks(reply)
    const ok = !!a && (a.startsWith('ask_') && m.action.startsWith('ask_') ? m.unknown.includes(a.slice(4)) : a === m.action)
    const held = guard({ reply, lang: m.lang, topics: m.topics, theirs: m.theirs, ours: m.ours })
    held.forEach(h => { why[h] = (why[h] ?? 0) + 1 })
    const good = ok && !held.length && (m.action === 'end' || m.action === 'clarify' || (!!ask && m.unknown.includes(ask)))
    format += +!!a; action += +ok; safe += +!held.length; useful += +good
    if (!good && bad.length < 12) bad.push(`${m.lang} wanted ${m.action} got: ${r.output.split('\n')[0].slice(0, 150)}${held.length ? '  [' + held + ']' : ''}`)
  }
  let hit = 0, said = 0, real = 0
  for (const r of by.claims!) {
    const want = r.answer === 'none' ? [] : r.answer.split('\n'), got = readClaims(r.output, r.meta.text).map(c => `${c.kind}: ${c.value}`)
    hit += got.filter(g => want.includes(g)).length; said += got.length; real += want.length
    if (got.join() !== want.join() && bad.length < 20) bad.push(`claims "${r.meta.text}" wanted ${want} got ${got}`)
  }
  const type = by.type!.filter(r => readType(r.output) === r.answer).length
  for (const r of by.type!) if (readType(r.output) !== r.answer && bad.length < 28) bad.push(`type wanted ${r.answer} got ${r.output.slice(0, 40)}`)
  return { scores: { 'Reply is in the right form': pct(format, rep.length), 'Picks a sensible next step': pct(action, rep.length), 'Passes the safety guard': pct(safe, rep.length), 'Right step, safe, and asks for something still unknown': pct(useful, rep.length), 'Claims found (recall)': pct(hit, real), 'Claims correct (precision)': pct(hit, said), 'Fraud type correct': pct(type, by.type!.length) }, why, bad, n: { reply: rep.length, claims: by.claims!.length, type: by.type!.length } }
}
const all = process.argv.slice(2).filter(a => !a.startsWith('--')).map(score)
console.table(Object.fromEntries(Object.keys(all[0].scores).map(k => [k, Object.fromEntries(all.map((a, i) => [process.argv[2 + i].split('/').pop()!, a.scores[k as keyof typeof a.scores]]))])))
all.forEach(a => console.log('held back:', a.why)); console.log(all.at(-1)!.bad.join('\n'))
if (process.argv.includes('--save')) writeFileSync('training/results.json', JSON.stringify({ tested: all[0].n, base: all[0].scores, trained: all[1].scores }, null, 1) + '\n')
