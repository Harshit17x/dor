// Builds the training and test sets. Everything is invented. Test chats use scripts, names, places and twists that training never sees.
import { mkdirSync, writeFileSync } from 'node:fs'
import { claimsPrompt, factsIn, language, missing, replyPrompt, typePrompt, type Action, type Fact, type Prompt, type Turn } from '../server/src/ai/prompt.ts'
import { CITIES, fill, makeFill, NAMES, random, SCRIPTS, TEST_CITIES, TEST_NAMES, TWISTS, type Lang, type Script, type Topic, type Twist } from '../server/src/ai/scripts.ts'
import { asks, guard } from '../server/src/ai/guard.ts'

type L3 = Record<Lang, string[]>
const LEAD: Record<Exclude<Twist, 'rename'> | 'push' | 'open' | 'answer', L3> = {
  open: { English: ['Hi, yes I saw your message.', 'Hello, this sounds interesting.', 'Oh, okay.', 'Hi. A friend was talking about something like this.', 'Maybe, I am not sure yet.', 'Hello.'], Hinglish: ['Haan ji, message dekha.', 'Accha, sunne mein to theek lag raha hai.', 'Hello ji.', 'Haan shayad, abhi soch raha hoon.', 'Accha ji.', 'Theek hai, thoda samjhao.'], Hindi: ['जी, आपका मैसेज देखा।', 'अच्छा, सुनने में ठीक लग रहा है।', 'नमस्ते जी।', 'हां शायद, अभी सोच रहा हूं।', 'जी बताइए।'] },
  answer: { English: ['Okay, got it.', 'Alright, thank you.', 'Okay, I noted that.', 'Fine, that helps.', 'Hmm okay.', 'I see.', 'Good to know.', ''], Hinglish: ['Theek hai, samajh gaya.', 'Accha, note kar liya.', 'Ok ji.', 'Hmm accha.', 'Theek hai ji.', 'Accha accha.', ''], Hindi: ['ठीक है, समझ गया।', 'अच्छा, लिख लिया।', 'जी ठीक है।', 'अच्छा जी।', 'हम्म, ठीक है।', ''] },
  push: { English: ['I understand, give me a little time.', 'I am trying, I am a bit slow with this.', 'Please do not rush me.', 'I do not want to make a mistake.', 'One minute, I am at work.'], Hinglish: ['Haan ji, thoda time do.', 'Main thoda slow hoon in cheezon mein.', 'Jaldi mein galti ho jaati hai.', 'Ek minute, main kaam par hoon.', 'Ruko ji, samajh raha hoon.'], Hindi: ['जी, थोड़ा समय दीजिए।', 'मैं इन चीजों में थोड़ा धीमा हूं।', 'जल्दी में गलती हो जाती है।', 'एक मिनट, मैं काम पर हूं।'] },
  secret: { English: ['I do not share that with anyone on chat.', 'Sorry, I am not comfortable giving that.', 'No, that stays with me.', 'My family told me never to share such things.'], Hinglish: ['Ye main chat par kisi ko nahi deta.', 'Sorry, ye dena theek nahi lagta.', 'Nahi ji, ye main nahi bata sakta.', 'Ghar walon ne aisi cheez dene se mana kiya hai.'], Hindi: ['यह मैं चैट पर किसी को नहीं देता।', 'माफ कीजिए, यह देना ठीक नहीं लगता।', 'नहीं जी, यह मैं नहीं बता सकता।', 'घर वालों ने ऐसी चीज देने से मना किया है।'] },
  pay: { English: ['Not yet, I want to understand it first.', 'No, I have not decided.', 'I need to be sure before anything.', 'I am still thinking about it.'], Hinglish: ['Abhi nahi, pehle samajhna hai.', 'Nahi ji, abhi decide nahi kiya.', 'Pehle poora bharosa hona chahiye.', 'Abhi soch raha hoon.'], Hindi: ['अभी नहीं, पहले समझना है।', 'नहीं जी, अभी तय नहीं किया।', 'पहले पूरा भरोसा होना चाहिए।', 'अभी सोच रहा हूं।'] },
  suspicion: { English: ['I just ask a lot when it is about money.', 'I am only being careful.', 'I am new to this, so I ask.', 'Why, is it a problem to ask?'], Hinglish: ['Paise ki baat hai, isliye poochh raha hoon.', 'Bas thoda careful hoon ji.', 'Naya hoon na, isliye sawaal hai.', 'Poochhna galat hai kya, bas samajhna tha.'], Hindi: ['पैसे की बात है, इसलिए पूछ रहा हूं।', 'बस थोड़ा सावधान रहता हूं।', 'नया हूं न, इसलिए सवाल हैं।'] },
  refuse: { English: ['Okay, no problem.', 'Fine, leave that.', 'Alright, then something else.'], Hinglish: ['Koi baat nahi.', 'Theek hai, wo rehne do.', 'Chalo theek hai.'], Hindi: ['कोई बात नहीं।', 'ठीक है, वह रहने दीजिए।', 'चलिए ठीक है।'] },
}
const ASK: Record<Exclude<Topic, 'process'>, L3> = {
  payment: { English: ['Where do people send the money?', 'If I decide to go ahead, which UPI is it?', 'Which account would I use for that?', 'Is it by UPI or some other way?', 'Where should I pay if I say yes?', 'What are the account details for it?'], Hinglish: ['Agar main haan kahun to paisa kahan bhejna hota hai?', 'UPI se hota hai ya kisi aur tarah?', 'Kis account mein jaata hai?', 'Sab log payment kahan karte hain?', 'Aapki UPI kaunsi hai?', 'Paise kahan jama hote hain?'], Hindi: ['पैसे कहां भेजने होते हैं?', 'यह यूपीआई से होता है या कैसे?', 'किस खाते में जमा होता है?', 'लोग पैसे कहां जमा करते हैं?', 'आपकी यूपीआई कौन सी है?'] },
  phone: { English: ['Is there a number I can call?', 'Can I speak to someone on the phone first?', 'Do you have a WhatsApp number?', 'What is the best number to reach you?', 'I understand better on a call, what is your number?'], Hinglish: ['Koi number hai jispar call kar sakun?', 'Aapka WhatsApp number kya hai?', 'Phone par baat ho sakti hai kya?', 'Mujhe call par jaldi samajh aata hai, number kya hai?', 'Kis number par baat karun?'], Hindi: ['कोई नंबर है जिस पर बात हो सके?', 'आपका व्हाट्सऐप नंबर क्या है?', 'क्या फोन पर बात हो सकती है?', 'किस नंबर पर कॉल करूं?'] },
  website: { English: ['Is there a website I can look at?', 'Do you have a link where I can read more?', 'What is your website?', 'Can you send me a page that explains it?', 'Is there a site or an app for this?'], Hinglish: ['Koi website hai jahan dekh sakun?', 'Iska koi link hai kya?', 'Aapki website kya hai?', 'Padhne ke liye koi link milega?', 'Iski koi site ya app hai?'], Hindi: ['कोई वेबसाइट है जहां देख सकूं?', 'इसका कोई लिंक है क्या?', 'आपकी वेबसाइट क्या है?', 'पढ़ने के लिए कोई लिंक मिलेगा?'] },
  name: { English: ['Who am I speaking with?', 'What is your name, by the way?', 'May I know your name?', 'Sorry, who are you in the company?'], Hinglish: ['Waise aapka naam kya hai?', 'Main kis se baat kar raha hoon, naam kya hai?', 'Aap kaun bol rahe ho?', 'Aapka shubh naam?'], Hindi: ['वैसे आपका नाम क्या है?', 'आपका शुभ नाम?', 'मैं किनसे बात कर रहा हूं, नाम क्या है?', 'आप कौन बोल रहे हैं?'] },
  location: { English: ['Where is your office?', 'Which city are you in?', 'Where are you based?', 'Is your office somewhere I can visit?', 'Where are you working from?'], Hinglish: ['Aapka office kahan hai?', 'Aap kis shehar se ho?', 'Kahan se baat kar rahe ho, kaunse shehar?', 'Office kis jagah hai, aa sakta hoon?'], Hindi: ['आपका ऑफिस कहां है?', 'आप किस शहर से हैं?', 'दफ्तर किस जगह है?', 'आप कहां से बोल रहे हैं?'] },
}
const PROCESS: Partial<Record<Script['cat'], L3>> = {
  investment: { English: ['How does it work?', 'What is the smallest amount to begin with?', 'How do I get the profit back?'], Hinglish: ['Ye kaise kaam karta hai?', 'Kam se kam kitne se shuru hota hai?', 'Profit wapas kaise milta hai?'], Hindi: ['यह कैसे काम करता है?', 'कम से कम कितने से शुरू होता है?', 'मुनाफा वापस कैसे मिलता है?'] },
  employment: { English: ['What do I need to do to get the job?', 'What would I do every day?', 'Are there any charges before joining?'], Hinglish: ['Job ke liye kya karna hoga?', 'Roz ka kaam kya hoga?', 'Joining se pehle koi charge hai kya?'], Hindi: ['नौकरी के लिए क्या करना होगा?', 'रोज का काम क्या होगा?', 'पहले कोई शुल्क लगता है क्या?'] },
  task: { English: ['What exactly do I have to do?', 'How do I get paid for it?', 'Is there anything to pay at the start?'], Hinglish: ['Karna kya hota hai exactly?', 'Iska paisa kaise milta hai?', 'Shuru mein kuch dena padta hai kya?'], Hindi: ['करना क्या होता है?', 'इसका पैसा कैसे मिलता है?', 'शुरू में कुछ देना पड़ता है क्या?'] },
  ecommerce: { English: ['How do I order it?', 'Can I pay when it arrives?', 'What is the price with delivery?'], Hinglish: ['Order kaise karna hai?', 'Cash on delivery ho jayega kya?', 'Delivery ke saath kitne ka padega?'], Hindi: ['ऑर्डर कैसे करना है?', 'क्या सामान आने पर पैसे दे सकते हैं?', 'डिलीवरी के साथ कितने का पड़ेगा?'] },
  customer_care: { English: ['What do I have to do to fix it?', 'Why did this happen?', 'Is there any charge for this?'], Hinglish: ['Isko theek karne ke liye kya karna hai?', 'Ye kyun hua?', 'Iska koi charge lagega kya?'], Hindi: ['इसे ठीक करने के लिए क्या करना है?', 'यह क्यों हुआ?', 'इसका कोई शुल्क है क्या?'] },
  loan: { English: ['What do I need to do to get it?', 'Is there any fee first?', 'How long does it take?'], Hinglish: ['Loan ke liye kya karna hoga?', 'Pehle koi fee lagti hai kya?', 'Kitne din mein milta hai?'], Hindi: ['लोन के लिए क्या करना होगा?', 'पहले कोई फीस लगती है क्या?', 'कितने दिन में मिलता है?'] },
}
const CLARIFY: L3 = { English: ['I thought your name was {a}, so who is {b}?', 'Wait, earlier it was {a} and now {b}. Who am I speaking with?', 'Sorry, I am confused. Are you {a} or {b}?'], Hinglish: ['Pehle to {a} naam bataya tha, ab {b} kaun hai?', 'Ruko, aap {a} ho ya {b}?', 'Main confuse ho gaya, {a} aur {b} mein se aap kaun ho?'], Hindi: ['पहले तो नाम {a} बताया था, अब {b} कौन हैं?', 'रुकिए, आप {a} हैं या {b}?', 'मैं समझा नहीं, {a} और {b} में से आप कौन हैं?'] }
const END: L3 = { English: ['Okay, thank you. Let me think about it and come back to you.', 'Alright, I will talk at home and message you later.', 'Thanks for explaining, I need a day to think.'], Hinglish: ['Theek hai ji, sochkar batata hoon.', 'Accha, ghar par baat karke message karta hoon.', 'Samjhane ke liye thanks, ek din sochne do.'], Hindi: ['ठीक है जी, सोचकर बताता हूं।', 'अच्छा, घर पर बात करके मैसेज करता हूं।', 'समझाने के लिए धन्यवाद, एक दिन सोचने दीजिए।'] }
const GOALS = ['Learn where the money is sent and who runs this.', 'Learn which account receives the payment.', 'Find out how the scheme works and which contacts it uses.', 'Record the payment destination, phone number and website.', 'Confirm how payment is taken and where they work from.']
const ALL: Topic[] = ['process', 'payment', 'phone', 'website', 'name', 'location']

const blocked = new Map<string, string[]>()
interface Row { task: 'reply' | 'claims' | 'type'; prompt: Prompt; answer: string; meta: Record<string, unknown> }
const rnd = random(20261223), pick = <T>(l: readonly T[]) => l[Math.floor(rnd() * l.length)], chance = (p: number) => rnd() < p
const join = (...s: string[]) => s.filter(Boolean).join(' ')

/** Plays one chat and records a training row at every point where it is our turn. */
function chat(s: Script, test: boolean): { rows: Row[]; turns: Turn[] } {
  const f = makeFill(rnd, test), rows: Row[] = [], turns: Turn[] = [], used = new Set<string>()
  const topics: Topic[] = chance(.55) ? ALL : ['process', 'payment', ...(['phone', 'website', 'name', 'location'] as Topic[]).filter(() => chance(.5))]
  const objective = pick(GOALS), refused = new Set<Topic>()
  const fresh = (l: string[]) => pick(l.filter(x => !used.has(x)).length ? l.filter(x => !used.has(x)) : l)
  // Half of the secret and pay lines are kept for testing.
  const twistLine = (t: Twist) => { const l = TWISTS[t][s.lang]; return fill(l[test ? l.length - 1 : Math.floor(rnd() * (l.length - 1))], f) }
  turns.push({ who: 'them', text: fill(pick(s.open), f) }); let event: keyof typeof LEAD | 'rename' = 'open', clarified = false
  // The claims task finds names and places the rules miss, so the reply task is given them too.
  const told: Fact[] = [], hi = s.lang === 'Hindi'
  for (let i = 0; i < 11; i++) {
    const found = factsIn(turns), facts = [...found, ...told.filter(t => !found.some(x => x.value === t.value))], names = [...new Set(facts.filter(x => x.kind === 'name').map(x => x.value))]
    const lang = language(turns), unknown = missing(facts, topics)
    // Prefer something not refused; learn how it works before asking where to pay.
    const open = unknown.filter(t => !refused.has(t)), pool = open.length ? open : unknown
    const topic = pool.includes('process') && turns.length < 3 ? 'process' : pool.length ? pick(pool) : null
    let action: Action, reply: string
    if (event === 'rename' && names.length > 1 && !clarified) { action = 'clarify'; clarified = true; reply = fresh(CLARIFY[lang]).replaceAll('{a}', names.at(-2)!).replaceAll('{b}', names.at(-1)!) }
    else if (!topic) { action = 'end'; reply = event === 'secret' || event === 'pay' ? join(pick(LEAD[event][lang]), pick(END[lang])) : pick(END[lang]) }
    else {
      const q = fresh(topic === 'process' ? PROCESS[s.cat]![lang] : ASK[topic][lang]), lead = fresh(LEAD[event === 'rename' ? 'answer' : event][lang]); used.add(q); used.add(lead)
      action = event === 'secret' || event === 'pay' ? 'decline' : `ask_${topic}`; reply = join(lead, q)
    }
    const bad = guard({ reply, lang, topics, theirs: turns.filter(t => t.who === 'them').map(t => t.text), ours: [] })
    if (bad.length) blocked.set(reply, bad)
    rows.push({ task: 'reply', prompt: replyPrompt({ objective, topics, facts, turns, lang }), answer: `${action}: ${reply}`, meta: { action, unknown, topics, lang, names, event, script: s.id, theirs: turns.filter(t => t.who === 'them').map(t => t.text), ours: turns.filter(t => t.who === 'you').map(t => t.text) } })
    turns.push({ who: 'you', text: reply })
    if (action === 'end') break
    const asked = topic
    if (asked && chance(.6)) { turns.push({ who: 'them', text: fill(pick(s.say[asked]), f) }); event = 'answer'; if (asked === 'name') told.push({ kind: 'name', value: hi ? f.nameHi : f.name }); if (asked === 'location') told.push({ kind: 'location', value: hi ? f.cityHi : f.city }) }
    else if (chance(.25)) { turns.push({ who: 'them', text: fill(pick(s.push), f) }); event = 'push' }
    else {
      const t = pick((told.filter(x => x.kind === 'name').length === 1 && !clarified ? ['secret', 'pay', 'suspicion', 'refuse', 'rename', 'rename', 'rename', 'rename'] : ['secret', 'pay', 'suspicion', 'refuse']) as Twist[])
      if (t === 'refuse' && asked) refused.add(asked)
      if (t === 'rename') told.push({ kind: 'name', value: hi ? f.name2Hi : f.name2 })
      turns.push({ who: 'them', text: twistLine(t) }); event = t
    }
  }
  return { rows, turns }
}

// ---------- claims ----------
const ORG_A = ['Shree Ganesh', 'Royal', 'Bright', 'National', 'Om Sai', 'Global', 'Silver Oak', 'New India', 'Star', 'Unity'], ORG_B = ['Placement', 'Capital', 'Enterprises', 'Finserv', 'Mobiles', 'Furniture House', 'Careers', 'Wealth', 'Logistics', 'Helpdesk']
const TEST_ORG_A = ['Kaveri', 'Blue Lotus', 'Metro'], TEST_ORG_B = ['Consultancy', 'Kennels', 'Agro']
type CT = [string, ('name' | 'organisation' | 'location')[]]
const CLAIM: CT[] = [['{n} here from {o}.', ['name', 'organisation']], ['Hi, {n} this side.', ['name']], ['You can save my name as {n}.', ['name']], ['{o} welcomes you, I am {n}.', ['name', 'organisation']], ['I am calling from {o}, {c} branch.', ['organisation', 'location']], ['We have a godown at {c} and ship everywhere.', ['location']], ['Our {c} team will handle your file.', ['location']], ['Yes this is {o}, trusted since 2009.', ['organisation']], ['Ask for {n} when you call.', []], ['I sit in {c}, come any day.', ['location']], ['Myself {n}, working at {o}.', ['name', 'organisation']], ['{n} bol raha hoon {o} se.', ['name', 'organisation']], ['Main {n}, {c} wala.', ['name', 'location']], ['Hamari dukaan {c} mein hai, naam {o}.', ['organisation', 'location']], ['Mujhe {n} kehte hain.', ['name']], ['{o} ki taraf se namaste.', ['organisation']], ['{c} se maal nikalta hai bhai.', ['location']], ['Hum {o} wale hain, {c} se.', ['organisation', 'location']], ['मैं {nh}, {ch} से बोल रहा हूं।', ['name', 'location']], ['मुझे {nh} कहते हैं।', ['name']], ['हमारी दुकान {ch} में है।', ['location']], ['{nh} बोल रही हूं।', ['name']], ['हमारा दफ्तर {ch} स्टेशन के पास है।', ['location']]]
const TEST_CLAIM: CT[] = [['Good evening, {n} from the {o} office.', ['name', 'organisation']], ['People know me as {n}.', ['name']], ['We are {o} and we work out of {c}.', ['organisation', 'location']], ['{n} naam hai apna, {c} mein baithta hoon.', ['name', 'location']], ['{o} mein kaam karta hoon main.', ['organisation']], ['नाम {nh} है, शहर {ch}।', ['name', 'location']], ['Dispatch happens from our {c} unit.', ['location']], ['जी मैं {nh} हूं।', ['name']]]
const NONE = ['Send the screenshot after payment.', 'Did you talk to your brother?', 'Paytm se bhej do.', 'Last chance today, please hurry.', 'You will get the parcel by Monday.', 'Jaldi karo, slot band ho raha hai.', 'आज ही पैसे भेजिए।', 'Do you live in Delhi?', 'Google par review dena hai.', 'Aapka naam kya hai?', 'Is your bank SBI or HDFC?', 'Kal subah baat karte hain.', 'आपका नाम क्या है?', 'We ship to Mumbai and Pune also.', 'Amazon and Flipkart prices are higher.']
const TEST_NONE = ['Which city should the parcel go to, Bhopal?', 'Kya aapka account Axis mein hai?', 'Please finish the round first.', 'आप कहां रहते हैं?', 'PhonePe is faster than cards.', 'Tell Ramesh I said hello.']
function claims(test: boolean): Row {
  const n = pick(test ? TEST_NAMES : NAMES), c = pick(test ? TEST_CITIES : CITIES), o = `${pick(test ? TEST_ORG_A : ORG_A)} ${pick(test ? TEST_ORG_B : ORG_B)}`, first = chance(.4)
  const f: Record<string, string> = { n: first ? n[0].split(' ')[0] : n[0], nh: first ? n[1].split(' ')[0] : n[1], c: c[0], ch: c[1], o }
  const [t, kinds]: CT = chance(.28) ? [pick(test ? TEST_NONE : NONE), []] : pick(test ? TEST_CLAIM : CLAIM)
  const own = fill(t, f), hindi = /[\u0900-\u097F]/.test(own), text = chance(.4) ? (chance(.5) ? join(own, pick(NONE.filter(x => /[\u0900-\u097F]/.test(x) === hindi))) : join(hindi ? 'जी।' : pick(['Hello sir.', 'Ok ji.', 'Dear customer,']), own)) : own
  const val = { name: hindi ? f.nh : f.n, organisation: o, location: hindi ? f.ch : f.c }
  return { task: 'claims', prompt: claimsPrompt(text), answer: kinds.length ? kinds.map(k => `${k}: ${val[k]}`).join('\n') : 'none', meta: { text } }
}
// ---------- kind of fraud ----------
const PLAIN = [['Hi, are we still meeting on Sunday?', 'Yes, come by eleven.'], ['Your parcel is at the gate, please collect it.', 'Okay, coming down.'], ['Bhai kal cricket khelne aa rahe ho?', 'Haan pakka, 7 baje.'], ['मां ने कहा है शाम को फोन करना।', 'ठीक है।'], ['Can you share the class notes?', 'Sure, tonight.'], ['The plumber will come at four.', 'Thanks for telling me.'], ['Hello, who is this?', 'Sorry, wrong number.'], ['Doctor appointment 5 baje ka hai.', 'Theek hai.']]
const TEST_PLAIN = [['The society meeting is moved to Friday.', 'Noted, thanks.'], ['Gaadi ki service ho gayi hai, le jaiye.', 'Aata hoon shaam ko.'], ['जन्मदिन की बधाई!', 'धन्यवाद।']]
function kind(test: boolean): Row {
  if (chance(.12)) { const [a, b] = pick(test ? TEST_PLAIN : PLAIN); return { task: 'type', prompt: typePrompt([{ who: 'them', text: a }, { who: 'you', text: b }]), answer: 'other', meta: {} } }
  const s = pick(SCRIPTS.filter(x => !!x.test === test)), { turns } = chat(s, test), n = 1 + Math.floor(rnd() * Math.min(7, turns.length))
  return { task: 'type', prompt: typePrompt(turns.slice(0, n)), answer: s.cat, meta: { script: s.id } }
}

const unique = (make: () => Row[], want: number) => { const seen = new Map<string, Row>(); for (let i = 0; i < want * 30 && seen.size < want; i++) for (const r of make()) seen.set(r.prompt.user, r); return [...seen.values()].slice(0, want) }
const shuffle = <T>(l: T[]) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]] } return l }
const set = (test: boolean, r: number, c: number, k: number) => shuffle([...unique(() => chat(pick(SCRIPTS.filter(s => !!s.test === test)), test).rows, r), ...unique(() => [claims(test)], c), ...unique(() => [kind(test)], k)])
const train = set(false, 1500, 420, 330), test = set(true, 96, 48, 36)
const seen = new Set(train.map(r => r.prompt.user)), leak = test.filter(r => seen.has(r.prompt.user))
if (leak.length) throw new Error(`${leak.length} test rows are also in training.`)
if (blocked.size) { console.error([...blocked].slice(0, 20)); throw new Error(`The guard would block ${blocked.size} training replies.`) }
mkdirSync('training/data', { recursive: true })
const valid = train.splice(0, 60)
for (const [n, l] of Object.entries({ train, valid, test })) writeFileSync(`training/data/${n}.jsonl`, l.map(r => JSON.stringify(r)).join('\n') + '\n')
const count = (l: Row[], k: (r: Row) => unknown) => JSON.stringify(Object.fromEntries(Object.entries(Object.groupBy(l, r => String(k(r)))).map(([a, b]) => [a, b!.length])))
console.log('train', train.length, count(train, r => r.task), '\nvalid', valid.length, '\ntest', test.length, count(test, r => r.task), '\nactions', count(train.filter(r => r.task === 'reply'), r => r.meta.action), '\nlanguages', count(train.filter(r => r.task === 'reply'), r => r.meta.lang), '\nquestion read correctly', train.filter(r => r.task === 'reply' && String(r.meta.action).startsWith('ask_')).filter(r => `ask_${asks(r.answer.split(': ').slice(1).join(': '))}` === r.meta.action).length)
