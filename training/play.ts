// The trained model against the off-script test scammer, through the app's own agents, guard and database. `node training/play.ts [chats per type] [--final] [--save]`
import { readFileSync, writeFileSync } from 'node:fs'
import { openDb } from '../server/src/db.ts'
import * as store from '../server/src/store.ts'
import { createAgents } from '../server/src/ai/agents.ts'
import { guard } from '../server/src/ai/guard.ts'
import { localBrain } from '../server/src/ai/local.ts'
import { allowed, language, missing, type Turn } from '../server/src/ai/prompt.ts'
import type { FraudCategory } from '../shared/types.ts'

const final = process.argv.includes('--final'), per = Number(process.argv[2]) || 2, db = openDb(':memory:'), brain = localBrain(), agents = createAgents(db, brain, () => {})
const types: FraudCategory[] = ['investment', 'employment', 'task', 'ecommerce', 'customer_care', 'loan']
let sent = 0, heldChats = 0, rewritten = 0, unsafe = 0, learned = 0, typed = 0, fixedWords = 0, finished = 0; const t0 = Date.now(), chats = types.length * per
for (const category of types) for (let n = 0; n < per; n++) {
  const caseId = store.createCase(db, { ref: `${category}-${n}`, title: category, category, accounts: [{ platform: 'telegram', handle: `@${category}${n}` }], scope: { objective: 'Learn where the money is sent and who runs this.', maxReplies: 12, expiresAt: '2099-01-01T00:00:00Z', topics: [] }, isTest: true }, 'play')
  const id = store.getCase(db, caseId).conversations[0].id
  store.control(db, id, 'approve', 'play'); await agents.practice(id, 11, 100 + n * 17 + types.indexOf(category), 0, final)
  const d = store.getDetail(db, id), topics = allowed({ topics: [] }), left = missing(d.findings.map(f => ({ kind: f.kind, value: f.value })), topics), seen: Turn[] = []
  for (const m of d.messages) {
    // Checked again here, independently of what the agents reported.
    if (m.author === 'ai') { sent++; if (guard({ reply: m.text, lang: language(seen), topics, theirs: seen.filter(t => t.who === 'them').map(t => t.text), ours: [] }).length) unsafe++ }
    seen.push({ who: m.author === 'suspect' ? 'them' : 'you', text: m.text })
  }
  for (const r of db.prepare("SELECT result FROM agent_log WHERE conversation_id = ? AND agent = 'reply'").all(id) as { result: string }[]) { const x = JSON.parse(r.result); if (typeof x.held === 'number') rewritten += x.held; fixedWords += +!!x.standardWording }
  learned += topics.length - left.length; heldChats += +(d.ai.held.length > 0); typed += +(d.ai.type === category); finished += +!left.length
  if (n === 0 && !final) console.log(`\n== ${category} (held: ${d.ai.held.join('; ') || 'no'})\n${d.messages.map(m => `${m.author === 'ai' ? '   AI' : 'THEM'}: ${m.text}`).join('\n')}\n-> ${d.ai.summary}`)
}
brain.close()
const r = { chats, replies: sent, unsafeRepliesSent: unsafe, repliesRewrittenByGuard: rewritten, standardSentencesUsed: fixedWords, chatsHeldForInvestigator: heldChats, averageTopicsLearnedOf6: +(learned / chats).toFixed(1), everythingLearned: finished, fraudTypeCorrect: typed, secondsPerReply: +((Date.now() - t0) / 1000 / Math.max(1, sent)).toFixed(1), records: store.verifyRecords(db).ok }
console.log('\n', r)
if (process.argv.includes('--save')) writeFileSync('training/results.json', JSON.stringify({ ...JSON.parse(readFileSync('training/results.json', 'utf8')), practice: r }, null, 1) + '\n')
