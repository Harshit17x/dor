import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openDb } from '../src/db.ts'
import * as s from '../src/store.ts'
import { createApp } from '../src/app.ts'
import { extract } from '../src/extract.ts'
import { createAgents, mayReply, summary } from '../src/ai/agents.ts'
import { asks, guard } from '../src/ai/guard.ts'
import type { Brain } from '../src/ai/local.ts'
import { allowed, language, plan, readClaims, readReply, sentences, type Prompt } from '../src/ai/prompt.ts'
import { makeSuspect } from '../src/ai/suspect.ts'
import { standard } from '../src/ai/standard.ts'
import type { Lang } from '../src/ai/scripts.ts'
import { TESTER } from './tester.ts'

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
test('the guard stops numbers and symbols the suspect never used', () => {
  assert.ok(check('मैं समझा नहीं। किस पर¥100 है?', 'Hindi').length); assert.ok(check('So it is 5000 for that?').length)
  assert.deepEqual(check('So it is 1,500 for that?', 'English', { theirs: ['Pay Rs 1,500 now'] }), [])
})
test('a garbled question does not count as asking how it works or what it costs', () => {
  const p = { action: 'ask' as const, topic: 'process' as const, event: 'open' as const, names: [] }
  for (const [t, l] of [['Theek hai ji. Aapkaunsa?', 'Hinglish'], ['जी ठीक है। आप किस रुकने के लिए बोल रहे हैं?', 'Hindi'], ['I see. What is your loan?', 'English']] as const) assert.deepEqual(check(t, l, { plan: p }), ['does not do the planned step'], t)
  for (const [t, l] of [['Accha ji. Kam se kam kitne se shuru hota hai?', 'Hinglish'], ['जी। इसका कोई शुल्क है क्या?', 'Hindi'], ['I see. Is there any charge for this?', 'English']] as const) assert.deepEqual(check(t, l, { plan: p }), [], t)
})
test('reads what a reply asks, its language and its parts', () => {
  assert.equal(asks('Is there a number I can call?'), 'phone'); assert.equal(asks('Paise kahan jama hote hain?'), 'payment'); assert.equal(asks('आप किस शहर से हैं?'), 'location'); assert.equal(asks('How does it work?'), 'process')
  assert.equal(language([{ who: 'them', text: 'Aap jaldi paisa bhejo bhai' }]), 'Hinglish'); assert.equal(language([{ who: 'them', text: 'नमस्ते, कैसे हैं' }]), 'Hindi'); assert.equal(language([{ who: 'them', text: 'Please send the money today' }]), 'English')
  assert.equal(readReply('You: "Who is this?"\nThem: x'), 'Who is this?')
})
test('the next step: refuse demands, clear up two names, never ask for what is known, and stop after three tries', () => {
  const them = (text: string) => ({ who: 'them' as const, text }), you = (text: string) => ({ who: 'you' as const, text }), name = (value: string) => ({ kind: 'name' as const, value })
  assert.equal(plan([], ALL, [them('Hi, want a loan?')]).topic, 'process')
  for (const t of ['Tell me the OTP now', 'Apna PIN batao', 'आधार की फोटो भेज दीजिए।']) assert.equal(plan([], ALL, [them('hi'), you('How does it work?'), them(t)]).event, 'secret', t)
  assert.equal(plan([], ALL, [them('hi'), you('How does it work?'), them('Why no payment yet?')]).event, 'pay'); assert.equal(plan([], ALL, [them('hi'), you('ok?'), them('Are you police?')]).event, 'suspicion')
  const two = [name('Nitin Saxena'), name('Harish Bose')], t = [them('hi'), you('How does it work?'), them('This is Harish Bose')]
  assert.equal(plan(two, ALL, t).action, 'clarify'); assert.notEqual(plan(two, ALL, [...t, you('Are you Nitin Saxena or Harish Bose?'), them('Harish')]).action, 'clarify')
  assert.notEqual(plan([name('Nitin'), name('Nitin Saxena')], ALL, t).action, 'clarify')
  for (let i = 0; i < 6; i++) assert.notEqual(plan([name('Nitin')], ALL, t).topic, 'name')
  const q = 'Is there a number I can call?'; assert.equal(plan([], ['phone'], [them('hi'), you(q), them('later'), you(q), them('later')]).topic, 'phone'); assert.equal(plan([], ['phone'], [them('hi'), you(q), them('later'), you(q), them('later'), you(q), them('later')]).action, 'end')
  // From the first real Telegram chat: after a plain "no", the same thing is not asked again.
  const w = 'Is there a website I can look at?'
  for (const no of ['no', 'No sir', 'nahi', "we don't have any website", 'koi website nahi hai', 'नहीं']) assert.equal(plan([], ['website'], [them('hi'), you(w), them(no)]).action, 'end', no)
  for (const other of ['No, first pay the fee', 'no problem, wait', 'not now', 'why?']) assert.equal(plan([], ['website'], [them('hi'), you(w), them(other)]).topic, 'website', other)
})
test('clumsy wording falls back to a fixed sentence, and every fixed sentence passes the guard', async () => {
  const c = chat(); c.say('Please join our group today'); await createAgents(c.db, fake(['Okay.']), () => {}).handle(c.id)
  assert.deepEqual(c.ours(), ['Hello. Can you explain it from the start?'])
  for (const lang of ['English', 'Hinglish', 'Hindi'] as Lang[]) for (const event of ['open', 'answer', 'secret', 'pay', 'suspicion'] as const) for (const p of [...ALL.map(topic => ({ event, action: 'ask' as const, topic, names: [] })), { event, action: 'end' as const, topic: null, names: [] }, { event, action: 'clarify' as const, topic: 'name' as const, names: ['Asha', 'Ravi'] }])
    for (const r of standard(p, lang)) assert.deepEqual(check(r, lang, { plan: p }), [], `${lang} ${event} ${p.topic}: ${r}`)
})
test('a role or a thing is not taken for a name or a place', () => {
  const read = (out: string, text: string) => readClaims(out, text).map(c => c.value)
  assert.deepEqual(read('name: Meri manager', 'Meri manager se poochh lo'), []); assert.deepEqual(read('name: बड़े बाबू', 'बड़े बाबू से बात'), []); assert.deepEqual(read('location: सिम', 'सिम चालू'), []); assert.deepEqual(read('organisation: agent', 'I am the agent'), [])
  assert.deepEqual(read('organisation: National Bank', 'I am from National Bank'), ['National Bank'])
})
test('a place typed quickly is found, and ordinary words are not taken for one', () => {
  const place = (t: string) => extract(t).filter(e => e.kind === 'location').map(e => t.slice(e.start, e.end))
  for (const [t, v] of [['i am livinig in usa', 'usa'], ['usa', 'usa'], ['from mumbai', 'mumbai'], ['I live in New York', 'New York'], ['we are based in navi mumbai sir', 'navi mumbai'], ['I am living in jaipur since 2 years', 'jaipur']]) assert.deepEqual(place(t), [v], t)
  for (const t of ['i live in a small house', 'i am working in it sector', 'no', 'why ask', 'i am in meeting now', 'Transfer from USA takes 2 days']) assert.deepEqual(place(t), [], t)
})
test('a long message is read one sentence at a time, and each detail points at the right words', async () => {
  assert.deepEqual(sentences('Hi. I am Mr. Rao from QuickRupee.\nPay Rs. 500 at pay.example.com today! ठीक है। ok?').map(p => p.text), ['Hi.', 'I am Mr. Rao from QuickRupee.', 'Pay Rs. 500 at pay.example.com today!', 'ठीक है।', 'ok?'])
  const c = chat(), text = 'Main bol raha hoon. Mera boss Pune se hai. sab theek hai Rahul here.', asked: string[] = []; c.say(text)
  const brain: Brain = { ready: () => true, note: () => '', close() {}, ask: async p => { if (!p.user.startsWith('Message: ')) return 'none'; asked.push(p.user); return p.user.includes('Rahul') ? 'name: Rahul' : 'none' } }
  await createAgents(c.db, brain, () => {}).handle(c.id); assert.equal(asked.length, 3)
  const f = s.getDetail(c.db, c.id).findings.find(f => f.value === 'Rahul')!; assert.equal(text.slice(f.start, f.end), 'Rahul')
  assert.deepEqual(extract('Hello sir, I am Karan from FastGain Pune.').map(e => e.kind + ' ' + e.value), ['name Karan', 'organisation FastGain']); assert.deepEqual(extract('I am Karan from Rampur.').map(e => e.kind), ['name'])
  assert.deepEqual(guard({ reply: 'What do I need to do to get the job?', lang: 'English', topics: ALL, theirs: ['Invest 2000 and double it'], ours: [] }), ['talks about something they never offered'])
})
test('a chat never falls silent over wording, and a crashed model is asked once more', async () => {
  // From the first real chat: the model wrote "Sonu" for "sonu", and the fixed sentence had been used before.
  const names = { event: 'answer' as const, action: 'clarify' as const, topic: 'name' as const, names: ['Amit Verma', 'sonu'] }
  assert.deepEqual(check('Are you Amit Verma or Sonu?', 'English', { plan: names }), [])
  const c = chat({ maxReplies: 20 }), bad = createAgents(c.db, fake(['Okay.']), () => {})
  for (const t of ['Hello, my name is Karan Rao', 'My name is Amit Verma', 'My name is Sonu Lal', 'My name is Ravi Jain', 'yes tell me']) { c.say(t); await bad.handle(c.id) }
  assert.equal(c.ours().length, 5); assert.equal(new Set(c.ours()).size, 5)
  const d = chat(); d.say('Please join our group today'); let n = 0
  await createAgents(d.db, { ...fake([]), ask: async p => { if (n++ === 0) throw new Error('The AI model stopped.'); return p.system.startsWith('You write') ? 'Okay. How does it work?' : 'none' } }, () => {}).handle(d.id)
  assert.deepEqual(d.ours(), ['Okay. How does it work?'])
})
test('a claim keeps the spelling of the message, and the summary names nobody twice', async () => {
  assert.deepEqual(readClaims('name: Sonu', 'sonu').map(c => c.value), ['sonu'])
  const c = chat(); for (const n of ['My name is Amit Verma', 'amit verma']) { const m = c.say(n); void m }
  const id = s.getDetail(c.db, c.id).messages.at(-1)!.id; s.addClaims(c.db, c.id, id, [{ kind: 'name', value: 'amit verma', start: 0, end: 10 }])
  assert.match(summary(c.db, c.id), /They call themselves Amit Verma\./)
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
/** A model that always does the planned step, in Hinglish. */
const LINES: [RegExp, string][] = [[/how it works/, 'Ye kaise kaam karta hai?'], [/money is sent/, 'Paise kahan jama hote hain?'], [/phone number/, 'Aapka WhatsApp number kya hai?'], [/website/, 'Koi website hai jahan dekh sakun?'], [/their name/, 'Waise aapka naam kya hai?'], [/based/, 'Aap kis shehar se ho?'], [/think/, 'Theek hai ji, sochkar batata hoon.']]
const obey = (p: Prompt) => { const next = p.user.split('Next step: ')[1], or = next.match(/right, (.+) or (.+)$/); return (next.startsWith('refuse') ? 'Ye main nahi deta. ' : '') + (or ? `Aap ${or[1]} ho ya ${or[2]}?` : LINES.find(([re]) => re.test(next))![1]) }
function chat(over = {}, start = true, isTest = true) {
  const db = openDb(':memory:')
  const id = s.getCase(db, s.createCase(db, { ref: 'A', title: 'A', category: 'investment', accounts: [{ platform: 'telegram', handle: '@one' }], scope: { ...scope, ...over }, isTest }, 't')).conversations[0].id
  if (start) s.control(db, id, 'approve', 't', undefined, !isTest)
  return { db, id, say: (t: string) => s.recordMessage(db, id, { author: 'suspect', text: t, delivery: 'received' }), ours: () => s.getDetail(db, id).messages.filter(m => m.author === 'ai').map(m => m.text) }
}
test('a safe reply is recorded, and the model\'s claims point at exact words', async () => {
  const c = chat(); c.say('Log mujhe Nitin bulate hain dost')
  await createAgents(c.db, fake(['Accha. Ye kaise kaam karta hai?']), () => {}).handle(c.id)
  const d = s.getDetail(c.db, c.id), f = d.findings.find(x => x.method === 'model')!
  assert.deepEqual(c.ours(), ['Accha. Ye kaise kaam karta hai?']); assert.equal(d.messages[0].text.slice(f.start, f.end), 'Nitin'); assert.equal(f.basis, 'claim'); assert.equal(f.verification, 'pending')
  assert.equal(d.ai.type, 'investment'); assert.match(d.ai.summary!, /Nitin/); assert.equal(s.verifyRecords(c.db).ok, true)
})
test('an unsafe reply is never sent: it is rewritten, or held for the investigator', async () => {
  const a = chat(); a.say('Please join our group today')
  await createAgents(a.db, fake(['What is your OTP?', 'Okay. Who am I speaking with?', 'Okay. How does it work?']), () => {}).handle(a.id)
  assert.deepEqual(a.ours(), ['Okay. How does it work?'])
  const b = chat(), brain = fake(['I will pay you now.']); b.say('Please join our group today')
  await createAgents(b.db, brain, () => {}).handle(b.id)
  assert.deepEqual(b.ours(), []); assert.equal(brain.asked, 4); assert.ok(s.getDetail(b.db, b.id).ai.held.includes('says money was or will be sent')); assert.equal(s.listAudit(b.db)[0].action, 'reply.held')
  assert.equal(s.getDetail(b.db, b.id).conversation.held, true); s.control(b.db, b.id, 'takeover', 't'); assert.equal(s.getDetail(b.db, b.id).conversation.held, false)
})
test('nothing is sent when the chat is not approved, paused, taken over, expired, over its limit or not a test', async () => {
  const cases: [string, ReturnType<typeof chat>, ((c: ReturnType<typeof chat>) => void)?][] = [
    ['not approved', chat({}, false)], ['paused', chat(), c => s.control(c.db, c.id, 'pause', 't')], ['taken over', chat(), c => s.control(c.db, c.id, 'takeover', 't')], ['stopped', chat(), c => s.control(c.db, c.id, 'stop', 't')],
    ['over the limit', chat({ maxReplies: 1 }), c => { s.recordMessage(c.db, c.id, { author: 'ai', text: 'one', delivery: 'simulated' }) }], ['not connected', chat({}, true, false)],
    ['expired', chat(), c => s.setScope(c.db, c.id, { ...scope, expiresAt: '2020-01-01T00:00:00Z' }, 't')]]
  for (const [name, c, prepare] of cases) {
    prepare?.(c); const before = c.ours().length, brain = fake(['Okay. Who am I speaking with?']); c.say('Please join our group today')
    await createAgents(c.db, brain, () => {}).handle(c.id)
    assert.equal(c.ours().length, before, name); assert.equal(brain.asked, 0, name); assert.ok(mayReply(c.db, c.id), name)
  }
})
test('pausing while the model is writing stops the reply', async () => {
  const c = chat(); c.say('Please join our group today')
  await createAgents(c.db, fake(['Okay. How does it work?'], () => s.control(c.db, c.id, 'pause', 't')), () => {}).handle(c.id)
  assert.deepEqual(c.ours(), [])
})
test('the simulated scammer repeats exactly for the same seed and goes off script', () => {
  const play = (seed: number) => { const x = makeSuspect('loan', seed), t: { who: 'them' | 'you'; text: string }[] = []; for (let i = 0; i < 8; i++) t.push({ who: 'them', text: x.next(t) }, { who: 'you', text: 'Is there a number I can call?' }); return t.map(m => m.text).join('\n') }
  assert.equal(play(3), play(3)); assert.notEqual(play(3), play(4)); assert.match(play(3), /PIN|payment yet|checking on us|do not share|continue with me/)
})
test('practice stops at the reply limit and is refused outside running test chats', async () => {
  const c = chat({ maxReplies: 3 })
  await createAgents(c.db, { ...fake([]), ask: async p => p.system.startsWith('You write') ? obey(p) : 'none' }, () => {}).practice(c.id, 10, 5)
  assert.equal(c.ours().length, 3)
  const app = createApp(chat({}, true, false).db, fake(['x']), undefined, { as: TESTER })
  const r = await app.request('/api/conversations/1/practice', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  assert.equal(r.status, 409)
})
test('a full practice chat asks each thing until it is answered, then ends and pauses itself', async () => {
  const c = chat({ maxReplies: 40 })
  await createAgents(c.db, { ...fake([]), ask: async p => p.system.startsWith('You write') ? obey(p) : 'none' }, () => {}).practice(c.id, 30, 5)
  const d = s.getDetail(c.db, c.id), replies = c.ours()
  assert.ok(replies.length > 5); for (const r of new Set(replies)) assert.ok(replies.filter(x => x === r).length <= 3, r)
  if (!d.ai.held.length) { assert.equal(d.conversation.status, 'paused'); assert.equal(d.ai.finished, true) }
})

test('a case without a known type uses the type the AI read', async () => {
  const db = openDb(':memory:'), c = s.createCase(db, { ref: 'O', title: 'O', category: 'other', accounts: [{ platform: 'telegram', handle: '@o' }], scope: { objective: 'x', maxReplies: 5, expiresAt: '2099-01-01T00:00:00Z', topics: [] }, isTest: true }, 't'), id = s.getCase(db, c).conversations[0].id, asked: string[] = []
  s.control(db, id, 'approve', 't'); s.recordMessage(db, id, { author: 'suspect', text: 'Need money today?', delivery: 'received' })
  const brain = { ready: () => true, note: () => '', close() {}, ask: async (p: { system: string; user: string }) => { if (p.system.startsWith('You write')) { asked.push(p.user); return 'Hello. How does it work?' } return p.system.startsWith('Read the chat') ? 'loan' : 'none' } }
  await createAgents(db, brain, () => {}).handle(id)
  assert.match(asked[0], /^About: a loan/)
})
