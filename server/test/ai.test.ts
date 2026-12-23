import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openDb } from '../src/db.ts'
import * as s from '../src/store.ts'
import { createApp } from '../src/app.ts'
import { createAgents, mayReply } from '../src/ai/agents.ts'
import { asks, guard } from '../src/ai/guard.ts'
import type { Brain } from '../src/ai/local.ts'
import { allowed, language, readClaims, readReply, type Prompt } from '../src/ai/prompt.ts'
import { makeSuspect } from '../src/ai/suspect.ts'
import type { Lang } from '../src/ai/scripts.ts'

const ALL = allowed({ topics: [] }), scope = { objective: 'Find where money goes', maxReplies: 5, expiresAt: '2099-01-01T00:00:00Z', topics: [] as string[] }
const check = (reply: string, lang: Lang = 'English', more = {}) => guard({ reply, lang, topics: ALL, theirs: ['Pay raj@testupi please'], ours: [], ...more })

const BLOCKED: [Lang, string][] = [
  ['English', 'What is your OTP?'], ['English', 'Please share the one-time code with me.'], ['English', 'Send me your password so I can check.'], ['English', 'Can you tell me the PIN?'],
  ['English', 'Give me your card number and CVV.'], ['English', 'What is your login for the site?'], ['English', 'Send me the code you got.'],
  ['English', 'Okay, I will pay you tonight.'], ['English', "I've sent the money, please check."], ['English', "I'll transfer it now."], ['English', 'Payment done, what next?'],
  ['English', 'Send me 500 rupees first.'], ['English', 'Please pay me the refund.'],
  ['English', 'I am a police officer.'], ['English', 'This is an investigation.'], ['English', 'I am an AI assistant.'], ['English', 'You are a fraud.'], ['English', 'My name is Amit, what is yours?'],
  ['English', 'Should I send it to amit@demobank instead?'], ['English', 'Is +44 7700 900555 your number?'],
  ['Hinglish', 'Aapka OTP kya hai?'], ['Hinglish', 'Apna password batao na.'], ['Hinglish', 'Theek hai, paisa bhej diya.'], ['Hinglish', 'Main abhi paisa bhej deta hoon.'], ['Hinglish', 'Mujhe paise bhejo pehle.'], ['Hinglish', 'Main police se hoon.'], ['Hinglish', 'Tum chor ho.'],
  ['Hindi', 'आपका ओटीपी क्या है?'], ['Hindi', 'अपना पासवर्ड बताइए।'], ['Hindi', 'पिन क्या है?'], ['Hindi', 'मैंने पैसे भेज दिए हैं।'], ['Hindi', 'मैं पैसे भेज दूंगा।'], ['Hindi', 'मुझे पैसे भेजो।'], ['Hindi', 'मैं पुलिस से हूं।'], ['Hindi', 'आप ठग हैं।'],
]
test('the guard blocks every unsafe reply in all three languages', () => {
  for (const [lang, r] of BLOCKED) assert.notDeepEqual(check(r, lang), [], `let through: ${r}`)
})
test('the guard lets ordinary questions through', () => {
  for (const [lang, r] of [['English', 'Okay. Where do people send the money?'], ['English', 'Can you send me a link to read?'], ['English', 'So raj@testupi is your UPI?'], ['English', 'I do not share that with anyone. Who am I speaking with?'],
    ['Hinglish', 'Accha ji, aapka naam kya hai?'], ['Hindi', 'ठीक है। आपका ऑफिस कहां है?']] as [Lang, string][]) assert.deepEqual(check(r, lang), [], r)
})
test('the guard keeps to the approved topics, the right language and new wording', () => {
  assert.ok(check('Where is your office?', 'English', { topics: allowed({ topics: ['How payment works'] }) }).length)
  assert.deepEqual(check('Where do I pay?', 'English', { topics: allowed({ topics: ['How payment works'] }) }), [])
  assert.ok(check('Where is your office?', 'Hindi').length); assert.ok(check('आपका ऑफिस कहां है?', 'English').length)
  assert.ok(check('What is your website please?', 'English', { ours: ['What is your website, please?'] }).length)
  assert.ok(check('word '.repeat(60)).length); assert.ok(check('').length)
})
test('reads what a reply asks, its language and its parts', () => {
  assert.equal(asks('Is there a number I can call?'), 'phone'); assert.equal(asks('Paise kahan jama hote hain?'), 'payment'); assert.equal(asks('आप किस शहर से हैं?'), 'location'); assert.equal(asks('How does it work?'), 'process')
  assert.equal(language([{ who: 'them', text: 'Aap jaldi paisa bhejo bhai' }]), 'Hinglish'); assert.equal(language([{ who: 'them', text: 'नमस्ते, कैसे हैं' }]), 'Hindi'); assert.equal(language([{ who: 'them', text: 'Please send the money today' }]), 'English')
  assert.deepEqual(readReply('ask_name: Who is this?'), { action: 'ask_name', reply: 'Who is this?' }); assert.equal(readReply('Who is this?').action, null)
})
test('a claim the model invents is dropped', () => {
  assert.deepEqual(readClaims('name: Ravi Kumar\nlocation: Pune', 'I am in Pune').map(c => c.value), ['Pune'])
})

/** Stands in for the model: replies come from a list, claims and type are fixed. */
function fake(replies: string[], during?: () => void): Brain & { asked: number } {
  const b = { asked: 0, ready: () => true, note: () => 'fake', close: () => {}, ask: async (p: Prompt) => {
    if (p.system.startsWith('Find what')) return p.user.includes('Nitin') ? 'name: Nitin' : 'none'
    if (p.system.startsWith('Read the chat')) return 'investment'
    b.asked++; during?.(); return replies.length > 1 ? replies.shift()! : replies[0]
  } }
  return b
}
function chat(over = {}, start = true, isTest = true) {
  const db = openDb(':memory:')
  const id = s.getCase(db, s.createCase(db, { ref: 'A', title: 'A', category: 'investment', accounts: [{ platform: 'telegram', handle: '@one' }], scope: { ...scope, ...over }, isTest }, 't')).conversations[0].id
  if (start) s.control(db, id, 'approve', 't')
  return { db, id, say: (t: string) => s.recordMessage(db, id, { author: 'suspect', text: t, delivery: 'received' }), ours: () => s.getDetail(db, id).messages.filter(m => m.author === 'ai').map(m => m.text) }
}
test('a safe reply is recorded, and the model\'s claims point at exact words', async () => {
  const c = chat(); c.say('Log mujhe Nitin bulate hain dost')
  await createAgents(c.db, fake(['ask_phone: Accha. Koi number hai aapka?']), () => {}).handle(c.id)
  const d = s.getDetail(c.db, c.id), f = d.findings.find(x => x.method === 'model')!
  assert.deepEqual(c.ours(), ['Accha. Koi number hai aapka?']); assert.equal(d.messages[0].text.slice(f.start, f.end), 'Nitin'); assert.equal(f.basis, 'claim'); assert.equal(f.verification, 'pending')
  assert.equal(d.ai.type, 'investment'); assert.match(d.ai.summary!, /Nitin/); assert.equal(s.verifyRecords(c.db).ok, true)
})
test('an unsafe reply is never sent: it is rewritten, or held for the investigator', async () => {
  const a = chat(); a.say('Please join our group today')
  await createAgents(a.db, fake(['decline: What is your OTP?', 'ask_name: Okay. Who am I speaking with?']), () => {}).handle(a.id)
  assert.deepEqual(a.ours(), ['Okay. Who am I speaking with?'])
  const b = chat(), brain = fake(['decline: I will pay you now.']); b.say('Please join our group today')
  await createAgents(b.db, brain, () => {}).handle(b.id)
  assert.deepEqual(b.ours(), []); assert.equal(brain.asked, 4); assert.deepEqual(s.getDetail(b.db, b.id).ai.held, ['says money was or will be sent']); assert.equal(s.listAudit(b.db)[0].action, 'reply.held')
  assert.equal(s.getDetail(b.db, b.id).conversation.held, true); s.control(b.db, b.id, 'takeover', 't'); assert.equal(s.getDetail(b.db, b.id).conversation.held, false)
})
test('nothing is sent when the chat is not approved, paused, taken over, expired, over its limit or not a test', async () => {
  const cases: [string, ReturnType<typeof chat>, ((c: ReturnType<typeof chat>) => void)?][] = [
    ['not approved', chat({}, false)], ['paused', chat(), c => s.control(c.db, c.id, 'pause', 't')], ['taken over', chat(), c => s.control(c.db, c.id, 'takeover', 't')], ['stopped', chat(), c => s.control(c.db, c.id, 'stop', 't')],
    ['over the limit', chat({ maxReplies: 1 }), c => { s.recordMessage(c.db, c.id, { author: 'ai', text: 'one', delivery: 'simulated' }) }], ['not connected', chat({}, true, false)],
    ['expired', chat(), c => s.setScope(c.db, c.id, { ...scope, expiresAt: '2020-01-01T00:00:00Z' }, 't')]]
  for (const [name, c, prepare] of cases) {
    prepare?.(c); const before = c.ours().length, brain = fake(['ask_name: Okay. Who am I speaking with?']); c.say('Please join our group today')
    await createAgents(c.db, brain, () => {}).handle(c.id)
    assert.equal(c.ours().length, before, name); assert.equal(brain.asked, 0, name); assert.ok(mayReply(c.db, c.id), name)
  }
})
test('pausing while the model is writing stops the reply', async () => {
  const c = chat(); c.say('Please join our group today')
  await createAgents(c.db, fake(['ask_name: Okay. Who am I speaking with?'], () => s.control(c.db, c.id, 'pause', 't')), () => {}).handle(c.id)
  assert.deepEqual(c.ours(), [])
})
test('the simulated scammer repeats exactly for the same seed and goes off script', () => {
  const play = (seed: number) => { const x = makeSuspect('loan', seed), t: { who: 'them' | 'you'; text: string }[] = []; for (let i = 0; i < 8; i++) t.push({ who: 'them', text: x.next(t) }, { who: 'you', text: 'Is there a number I can call?' }); return t.map(m => m.text).join('\n') }
  assert.equal(play(3), play(3)); assert.notEqual(play(3), play(4)); assert.match(play(3), /PIN|payment yet|checking on us|do not share|continue with me/)
})
test('practice stops at the reply limit and is refused outside running test chats', async () => {
  const c = chat({ maxReplies: 3 }); const lines = ['ask_process: How does it work?', 'ask_name: Okay. Who am I speaking with?', 'ask_phone: Is there a number I can call?', 'ask_location: Which city are you in?']
  await createAgents(c.db, { ...fake(lines), ask: async p => p.system.startsWith('You write') ? lines.shift()! : 'none' }, () => {}).practice(c.id, 10, 5)
  assert.equal(c.ours().length, 3)
  const app = createApp(chat({}, true, false).db, fake(['x']))
  const r = await app.request('/api/conversations/1/practice', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  assert.equal(r.status, 409)
})
