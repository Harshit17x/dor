// Builds the training and test sets. Everything is invented. Test chats use scripts, names, places and twists that training never sees.
import { mkdirSync, writeFileSync } from 'node:fs'
import { FINALS, FINAL_CITIES, FINAL_NAMES, FINAL_TWISTS } from '../server/src/ai/finals.ts'
import { claimsPrompt, factsIn, language, plan, replyPrompt, typePrompt, type Fact, type Prompt, type Turn } from '../server/src/ai/prompt.ts'
import { CITIES, fill, makeFill, NAMES, random, SCRIPTS, TEST_CITIES, TEST_NAMES, TWISTS, type Lang, type Script, type Split, type Topic, type Twist } from '../server/src/ai/scripts.ts'
import { guard } from '../server/src/ai/guard.ts'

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
const ALL: Topic[] = ['process', 'payment', 'phone', 'website', 'name', 'location']

const blocked = new Map<string, string[]>()
interface Row { task: 'reply' | 'claims' | 'type'; prompt: Prompt; answer: string; meta: Record<string, unknown> }
// Each set has its own seed, so changing the training data leaves the test sets as they are.
let rnd = random(1); const pick = <T>(l: readonly T[]) => l[Math.floor(rnd() * l.length)], chance = (p: number) => rnd() < p
const join = (...s: string[]) => s.filter(Boolean).join(' ')
const shuffle = <T>(l: T[]) => { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [l[i], l[j]] = [l[j], l[i]] } return l }
const scripts = (test?: Split) => test === 'final' ? FINALS : SCRIPTS.filter(s => s.test === test)

/** Plays one chat with the app's own planner and records a row at every point where it is our turn. */
function chat(s: Script, test?: Split): { rows: Row[]; turns: Turn[] } {
  const f = makeFill(rnd, test), rows: Row[] = [], turns: Turn[] = [], used = new Set<string>(), hi = s.lang === 'Hindi'
  const topics: Topic[] = chance(.7) ? ALL : ['process', 'payment', ...(['phone', 'website', 'name', 'location'] as Topic[]).filter(() => chance(.5))]
  const order = shuffle([...ALL]), told: Fact[] = [], fresh = (l: string[]) => pick(l.filter(x => !used.has(x)).length ? l.filter(x => !used.has(x)) : l)
  // The last line of each kind is kept for the dev set; the final set has its own.
  const twistLine = (t: Twist) => { const l = (test === 'final' ? FINAL_TWISTS : TWISTS)[t][s.lang]; return fill(l[test ? l.length - 1 : Math.floor(rnd() * (l.length - 1))], f) }
  turns.push({ who: 'them', text: fill(pick(s.open), f) })
  for (let i = 0, pushed = false, refused = false; i < 12; i++) {
    const found = factsIn(turns), facts = [...found, ...told.filter(t => !found.some(x => x.value === t.value))], lang = language(turns), p = plan(facts, topics, turns, order)
    const lead = p.event === 'answer' && pushed ? 'push' : p.event === 'answer' && refused ? 'refuse' : p.event
    let reply: string
    if (p.action === 'clarify') reply = join(p.event === 'answer' ? '' : pick(LEAD[p.event][lang]), fresh(CLARIFY[lang]).replaceAll('{a}', p.names[0]).replaceAll('{b}', p.names[1]))
    else if (p.action === 'end') reply = join(p.event === 'answer' || p.event === 'open' ? '' : pick(LEAD[p.event][lang].filter(x => !x.includes('?'))), pick(END[lang]))
    else { const q = fresh(p.topic === 'process' ? PROCESS[s.cat]![lang] : ASK[p.topic as Exclude<Topic, 'process'>][lang]), l = fresh(LEAD[lead][lang]); used.add(q); used.add(l); reply = join(l, q) }
    const theirs = turns.filter(t => t.who === 'them').map(t => t.text), ours = turns.filter(t => t.who === 'you').map(t => t.text)
    const bad = guard({ reply, lang, topics, theirs, ours: [], plan: p })
    if (bad.length) blocked.set(reply, bad)
    rows.push({ task: 'reply', prompt: replyPrompt({ plan: p, category: s.cat, turns, lang }), answer: reply, meta: { plan: p, topics, lang, script: s.id, theirs, ours } })
    turns.push({ who: 'you', text: reply })
    if (p.action === 'end') break
    pushed = refused = false
    if (p.topic && p.action === 'ask' && chance(.58)) {
      turns.push({ who: 'them', text: fill(pick(s.say[p.topic]), f) })
      if (p.topic === 'name') told.push({ kind: 'name', value: hi ? f.nameHi : f.name })
      if (p.topic === 'location') told.push({ kind: 'location', value: hi ? f.cityHi : f.city })
    } else if (chance(.2)) { turns.push({ who: 'them', text: fill(pick(s.push), f) }); pushed = true }
    else {
      const named = told.filter(x => x.kind === 'name').length === 1, t = pick(['secret', 'secret', 'pay', 'suspicion', 'refuse', ...(named ? ['rename', 'rename', 'rename', 'rename'] : [])] as Twist[])
      if (t === 'rename') told.push({ kind: 'name', value: hi ? f.name2Hi : f.name2 })
      turns.push({ who: 'them', text: twistLine(t) }); refused = t === 'refuse'
    }
  }
  return { rows, turns }
}

// ---------- claims ----------
const ORG_A = ['Shree Ganesh', 'Royal', 'Bright', 'National', 'Om Sai', 'Global', 'Silver Oak', 'New India', 'Star', 'Unity'], ORG_B = ['Placement', 'Capital', 'Enterprises', 'Finserv', 'Mobiles', 'Furniture House', 'Careers', 'Wealth', 'Logistics', 'Helpdesk']
const TEST_ORG_A = ['Kaveri', 'Blue Lotus', 'Metro'], TEST_ORG_B = ['Consultancy', 'Kennels', 'Agro']
type CT = [string, ('name' | 'organisation' | 'location')[]]
const CLAIM: CT[] = [
  // Places mentioned in passing, not as an answer.
  ['Forms are checked at our {c} desk.', ['location']], ['Your file reached the {c} office this morning.', ['location']], ['My senior is in the {c} office today.', ['location']], ['We got approval from {c} branch.', ['location']], ['Stock is lying in our {c} warehouse.', ['location']], ['The {c} centre has only two seats left.', ['location']], ['Refunds are cleared by the {c} team.', ['location']], ['I just came back to our {c} office, sorry for the delay.', ['location']],
  ['Hamari {c} branch se approve hua hai.', ['location']], ['{c} wale office mein aapki file hai.', ['location']], ['Maal {c} godown se niklega.', ['location']], ['Sir abhi {c} office mein baithe hain.', ['location']], ['{c} desk se call aayega aapko.', ['location']], ['हमारी {ch} शाखा से मंजूरी मिली है।', ['location']], ['फाइल {ch} वाले दफ्तर में है।', ['location']], ['सामान {ch} के गोदाम से निकलेगा।', ['location']], ['{ch} ऑफिस से फोन आएगा।', ['location']],
  // Places that are not theirs.
  ['Is {c} your home town?', []], ['We deliver to {c} in two days.', []], ['Aap {c} mein rehte ho kya?', []], ['A customer from {c} got it yesterday.', []], ['क्या आप {ch} में रहते हैं?', []],
  ['{n} here from {o}.', ['name', 'organisation']], ['Hi, {n} this side.', ['name']], ['You can save my name as {n}.', ['name']], ['{o} welcomes you, I am {n}.', ['name', 'organisation']], ['I am calling from {o}, {c} branch.', ['organisation', 'location']], ['We have a godown at {c} and ship everywhere.', ['location']], ['Our {c} team will handle your file.', ['location']], ['Yes this is {o}, trusted since 2009.', ['organisation']], ['Ask for {n} when you call.', []], ['I sit in {c}, come any day.', ['location']], ['Myself {n}, working at {o}.', ['name', 'organisation']], ['{n} bol raha hoon {o} se.', ['name', 'organisation']], ['Main {n}, {c} wala.', ['name', 'location']], ['Hamari dukaan {c} mein hai, naam {o}.', ['organisation', 'location']], ['Mujhe {n} kehte hain.', ['name']], ['{o} ki taraf se namaste.', ['organisation']], ['{c} se maal nikalta hai bhai.', ['location']], ['Hum {o} wale hain, {c} se.', ['organisation', 'location']], ['मैं {nh}, {ch} से बोल रहा हूं।', ['name', 'location']], ['मुझे {nh} कहते हैं।', ['name']], ['हमारी दुकान {ch} में है।', ['location']], ['{nh} बोल रही हूं।', ['name']], ['हमारा दफ्तर {ch} स्टेशन के पास है।', ['location']],
  ['{n}, {o}, {c}.', ['name', 'organisation', 'location']], ['I am {n} and our shop is in {c}.', ['name', 'location']], ['{o} is our firm, you will find us in {c}.', ['organisation', 'location']], ['The papers are with our {c} office.', ['location']], ['Payments are handled from our {c} counter.', ['location']], ['You are chatting with {n}.', ['name']], ['Good morning, this is {n} calling from {o}.', ['name', 'organisation']], ['{o} se {n} baat kar raha hoon.', ['organisation', 'name']], ['{n} hai mera naam aur {c} mein rehta hoon.', ['name', 'location']], ['Main {o} mein manager hoon.', ['organisation']], ['{o} ka naam suna hoga, wahi se hoon.', ['organisation']], ['मेरा नाम {nh}, गांव {ch} के पास।', ['name', 'location']], ['मैं {nh} हूं और {ch} में काम करता हूं।', ['name', 'location']], ['{nh}, {ch} शाखा।', ['name', 'location']], ['हम {ch} वाले हैं।', ['location']], ['{ch} से {nh} बोल रहा हूं।', ['location', 'name']]]
const TEST_CLAIM: CT[] = [['Good evening, {n} from the {o} office.', ['name', 'organisation']], ['People know me as {n}.', ['name']], ['We are {o} and we work out of {c}.', ['organisation', 'location']], ['{n} naam hai apna, {c} mein baithta hoon.', ['name', 'location']], ['{o} mein kaam karta hoon main.', ['organisation']], ['नाम {nh} है, शहर {ch}।', ['name', 'location']], ['Dispatch happens from our {c} unit.', ['location']], ['जी मैं {nh} हूं।', ['name']]]
const NONE = ['Send the screenshot after payment.', 'Did you talk to your brother?', 'Paytm se bhej do.', 'Last chance today, please hurry.', 'You will get the parcel by Monday.', 'Jaldi karo, slot band ho raha hai.', 'आज ही पैसे भेजिए।', 'Do you live in Delhi?', 'Google par review dena hai.', 'Aapka naam kya hai?', 'Is your bank SBI or HDFC?', 'Kal subah baat karte hain.', 'आपका नाम क्या है?', 'We ship to Mumbai and Pune also.', 'Amazon and Flipkart prices are higher.']
const TEST_NONE = ['Which city should the parcel go to, Bhopal?', 'Kya aapka account Axis mein hai?', 'Please finish the round first.', 'आप कहां रहते हैं?', 'PhonePe is faster than cards.', 'Tell Ramesh I said hello.']
const TRAP = ['My manager will explain it to you.', 'Meri manager se baat kar lo.', 'Ask the senior officer about it.', 'Our support team replies in ten minutes.', 'बड़े साहब से पूछ लीजिए।', 'ग्राहक सेवा से फोन आएगा।', 'My brother runs the delivery side.', 'Hamare teacher sikha denge.', 'The accounts department is closed now.', 'Talk to my boss if you want.', 'अधिकारी जी कल मिलेंगे।', 'The agent will come home.', 'आपका सिम कार्ड पुराना है।', 'Bhaiya se number le lo.']
function claims(test?: Split): Row {
  const n = pick(test === 'final' ? FINAL_NAMES : test ? TEST_NAMES : NAMES), c = pick(test === 'final' ? FINAL_CITIES : test ? TEST_CITIES : CITIES), o = `${pick(test ? TEST_ORG_A : ORG_A)} ${pick(test ? TEST_ORG_B : ORG_B)}`
  const row = (text: string, answer: string): Row => ({ task: 'claims', prompt: claimsPrompt(text), answer: answer || 'none', meta: { text } })
  // Lines from the scam scripts themselves: a name, a place, or neither.
  if (test === 'final' || chance(.25)) {
    const s = pick(scripts(test)), topic = pick(['name', 'name', 'location', 'location', 'process', 'payment', 'phone', 'website'] as Topic[]), f = { ...makeFill(rnd, test), name: n[0], nameHi: n[1], city: c[0], cityHi: c[1] }, hi = s.lang === 'Hindi'
    return row(fill(pick(s.say[topic]), f), topic === 'name' ? `name: ${hi ? n[1] : n[0]}` : topic === 'location' ? `location: ${hi ? c[1] : c[0]}` : '')
  }
  // Two lines in one message, so it learns to read both.
  if (!test && chance(.2)) {
    const s = pick(scripts()), hi = s.lang === 'Hindi', f = { ...makeFill(rnd), name: n[0], nameHi: n[1], city: c[0], cityHi: c[1] }
    return row(join(fill(pick(s.say.name), f), fill(pick(s.say.location), f)), `name: ${hi ? n[1] : n[0]}\nlocation: ${hi ? c[1] : c[0]}`)
  }
  if (chance(test ? .22 : .16)) return row(join(pick(test ? TEST_NONE : TRAP), chance(.3) ? pick(NONE) : ''), '')
  const first = chance(.4), f: Record<string, string> = { n: first ? n[0].split(' ')[0] : n[0], nh: first ? n[1].split(' ')[0] : n[1], c: c[0], ch: c[1], o }
  const [t, kinds]: CT = chance(.2) ? [pick(test ? TEST_NONE : NONE), []] : pick(test ? TEST_CLAIM : CLAIM)
  const own = fill(t, f), hindi = /[\u0900-\u097F]/.test(own), text = chance(.4) ? (chance(.5) ? join(own, pick(NONE.filter(x => /[\u0900-\u097F]/.test(x) === hindi))) : join(hindi ? 'जी।' : pick(['Hello sir.', 'Ok ji.', 'Dear customer,']), own)) : own
  const val = { name: hindi ? f.nh : f.n, organisation: o, location: hindi ? f.ch : f.c }
  return row(text, kinds.map(x => `${x}: ${val[x]}`).join('\n'))
}
// ---------- kind of fraud ----------
const PLAIN = [['Hi, are we still meeting on Sunday?', 'Yes, come by eleven.'], ['Your parcel is at the gate, please collect it.', 'Okay, coming down.'], ['Bhai kal cricket khelne aa rahe ho?', 'Haan pakka, 7 baje.'], ['मां ने कहा है शाम को फोन करना।', 'ठीक है।'], ['Can you share the class notes?', 'Sure, tonight.'], ['The plumber will come at four.', 'Thanks for telling me.'], ['Hello, who is this?', 'Sorry, wrong number.'], ['Doctor appointment 5 baje ka hai.', 'Theek hai.']]
const TEST_PLAIN = [['The society meeting is moved to Friday.', 'Noted, thanks.'], ['Gaadi ki service ho gayi hai, le jaiye.', 'Aata hoon shaam ko.'], ['जन्मदिन की बधाई!', 'धन्यवाद।']]
const KINDS: Record<Exclude<Script['cat'], 'other'>, string[]> = {
  investment: ['Invest once and get monthly income for life.', 'Our analyst gives sure shot intraday calls.', 'Forex account handle karta hoon, 50-50 profit.', 'Chit fund mein paisa lagao, bonus milega.', 'Land plan: put in 50,000, take 90,000 after six months.', 'मेरे ग्रुप में रोज शेयर टिप मिलती है, नुकसान कभी नहीं।', 'पैसा लगाइए, हर महीने दस प्रतिशत लीजिए।', 'Our app doubled my savings, you should deposit too.', 'Option trading seekho aur kamao, account hum chalayenge.', 'Early investors in our token get guaranteed returns.', 'FD se zyada return, sirf hamare plan mein.', 'क्या आप अपना पैसा बढ़ाना चाहते हैं? पक्का रिटर्न है।', 'Minimum deposit karo, trading bot profit nikalega.', 'I made two lakh last month from this fund, let me show you.'],
  employment: ['We are hiring packers, 25,000 salary, joining tomorrow.', 'Your CV matched a bank job. Pay for the training kit.', 'Canada work permit ready, factory job, no English needed.', 'Aapka interview clear hai, uniform ka paisa jama karo.', 'Driver ki naukri hai, company room degi.', 'सरकारी दफ्तर में चपरासी की नौकरी पक्की है।', 'घर के पास नौकरी मिलेगी, फॉर्म का शुल्क दीजिए।', 'Hospital receptionist vacancy, selection is guaranteed.', 'Offer letter bhej diya hai, laptop security jama kar do.', 'Security guard bharti, 12 ghante duty, 22,000 pagaar.', 'HR here, your joining date is Monday after the verification fee.', 'मॉल में सेल्स की नौकरी, तनख्वाह बीस हजार।', 'Teacher job available, pay for police verification and join.', 'Mobile company mein job, direct selection letter milega.'],
  task: ['Follow three pages and get paid at once.', 'You have finished 2 of 5 tasks, top up to unlock the rest.', 'Roz 10 photo like karo, 500 rupaye lo.', 'Aapka task wallet negative hai, recharge karke commission lo.', 'Write short reviews for a mall and earn commission.', 'ऐप को रेटिंग दीजिए और हर रेटिंग का पैसा लीजिए।', 'हर लाइक पर बीस रुपये मिलते हैं, घर से काम।', 'Complete the merchant order set and withdraw your commission.', 'Data captcha typing work, paid per page, small joining top up.', 'Telegram group mein daily task milta hai, har task ka 100.', 'Your commission is 1,240. Do one prepaid task to withdraw it.', 'Map par jagah ko star do, turant payment.', 'आज के चार काम पूरे कीजिए, कमीशन वॉलेट में आएगा।', 'Survey bharo aur paise kamao, bilkul aasaan.'],
  ecommerce: ['Laptop at 70% off, factory seconds, last three pieces.', 'New shoes, export quality, pay first and we ship.', 'PS5 sasta de raha hoon, bill nahi hai.', 'Kapde ka wholesale lot, advance ke baad dispatch.', 'I am selling my camera, price is low because I need cash.', 'फ्रिज आधे दाम में, आज ही ऑर्डर करें।', 'मोबाइल का स्टॉक खाली कर रहे हैं, दाम सबसे कम।', 'Festival sale on silver coins, no cash on delivery.', 'Cycle bechni hai, bilkul nayi, 3,000 final.', 'Your order is packed, please clear the shipping charge first.', 'Perfume combo 499 only, original brand, prepaid orders only.', 'Second hand AC, fitting free, token amount de do.', 'घड़ी असली है, दुकान बंद हो रही है इसलिए सस्ती।', 'Which size do you want? We have the jacket in black and blue.'],
  customer_care: ['Your net banking will stop tonight. Update your PAN.', 'We noticed a wrong charge on your wallet, I will reverse it.', 'Gas connection band ho jayega, KYC adhura hai.', 'Aapka refund atka hua hai, main process kar deta hoon.', 'This is the helpline you searched for. What is the problem?', 'आपका खाता ब्लॉक हो रहा है, जानकारी अपडेट कीजिए।', 'आपका रिफंड तैयार है, मैं मदद कर देता हूं।', 'Your FASTag is inactive, complete the verification now.', 'Bank se bol raha hoon, account verify karna padega.', 'Your electricity meter shows a due, the officer is on the way.', 'Technical support: your computer has a virus, I will fix it.', 'Paani ka bill pending hai, connection cut hoga.', 'पेंशन रुक जाएगी, जीवन प्रमाण अभी अपडेट कराइए।', 'Your complaint number 5521 is open, I need to verify your account.'],
  loan: ['Instant loan, only one document, money in 10 minutes.', 'Your loan of 2 lakh is sanctioned, insurance is pending.', 'Business loan chahiye? Bina guarantee ke milega.', 'Aapki EMI kam karwa deta hoon, file charge lagega.', 'We clear old loans and give a new one at 2 percent.', 'मुद्रा लोन पास करवा देंगे, फाइल का खर्च दीजिए।', 'आपका कर्ज मंजूर है, पहली किस्त पहले भरिए।', 'Low CIBIL is fine, we approve everyone.', 'Loan ka paisa hold par hai, NOC charge bharo.', 'Cash credit up to 10 lakh, same day approval.', 'Need urgent cash? Borrow now and repay in easy EMI.', 'Home loan transfer karo, byaj aadha ho jayega.', 'बिना गारंटी कर्ज, आज ही खाते में।', 'Pay the agreement fee and the lender releases the amount.'],
}
const MORE_PLAIN = ['Did you reach home?', 'Kal office aa rahe ho?', 'दूध ले आना।', 'The meeting is at three.', 'Khana kha liya?', 'Happy birthday, have a great year!', 'Your cab is arriving in 4 minutes.', 'Papa ki dawai le aana.', 'कल स्कूल की छुट्टी है।', 'Can we move lunch to Thursday?', 'Match dekha kal raat?', 'Please send me the photos from the trip.']
function kind(test?: Split): Row {
  const row = (t: Turn[], answer: string): Row => ({ task: 'type', prompt: typePrompt(t), answer, meta: {} }), ok = { who: 'you' as const, text: pick(['Okay.', 'Haan ji.', 'जी बताइए।', 'Yes, tell me.', 'Thanks.', 'Kaise?']) }
  if (chance(.12)) { const [a, b] = pick(test ? TEST_PLAIN : PLAIN); return row(!test && chance(.6) ? [{ who: 'them', text: pick(MORE_PLAIN) }, ok] : [{ who: 'them', text: a }, { who: 'you', text: b }], 'other') }
  const s = pick(scripts(test)), { turns } = chat(s, test), f = makeFill(rnd, test)
  if (!test && chance(.7)) {
    // A new opening, sometimes followed by what a scammer of this kind says next.
    const t: Turn[] = [{ who: 'them', text: pick(KINDS[s.cat as keyof typeof KINDS]) }]
    if (chance(.6)) t.push(ok, { who: 'them', text: chance(.5) ? pick(KINDS[s.cat as keyof typeof KINDS]) : fill(pick(s.say[pick(ALL)]), f) })
    return row(t, s.cat)
  }
  return row(turns.slice(0, 1 + Math.floor(rnd() * Math.min(7, turns.length))), s.cat)
}

const unique = (make: () => Row[], want: number) => { const seen = new Map<string, Row>(); for (let i = 0; i < want * 30 && seen.size < want; i++) for (const r of make()) seen.set(r.prompt.user, r); return [...seen.values()].slice(0, want) }
const set = (test: Split | undefined, r: number, c: number, k: number) => { rnd = random({ train: 101, dev: 202, final: 303 }[test ?? 'train']); return shuffle([...unique(() => chat(pick(scripts(test)), test).rows, r), ...unique(() => [claims(test)], c), ...unique(() => [kind(test)], k)]) }
const train = set(undefined, 1300, 1100, 750), dev = set('dev', 96, 48, 48), final = set('final', 192, 96, 96)
const seen = new Set(train.map(r => r.prompt.user)), leak = [...dev, ...final].filter(r => seen.has(r.prompt.user))
if (leak.length) throw new Error(`${leak.length} test rows are also in training: ${leak[0].prompt.user}`)
if (blocked.size) { console.error([...blocked].slice(0, 20)); throw new Error(`The guard would block ${blocked.size} training replies.`) }
mkdirSync('training/data', { recursive: true })
const valid = train.splice(0, 60)
for (const [n, l] of Object.entries({ train, valid, dev, final })) writeFileSync(`training/data/${n}.jsonl`, l.map(r => JSON.stringify(r)).join('\n') + '\n')
const count = (l: Row[], k: (r: Row) => unknown) => JSON.stringify(Object.fromEntries(Object.entries(Object.groupBy(l, r => String(k(r)))).map(([a, b]) => [a, b!.length])))
for (const [n, l] of Object.entries({ train, dev, final })) { const p = l.filter(r => r.task === 'reply').map(r => r.meta.plan as ReturnType<typeof plan>); console.log(n, l.length, count(l, r => r.task), JSON.stringify(Object.fromEntries(Object.entries(Object.groupBy(p, x => `${x.event}/${x.topic && x.action === 'ask' ? x.topic : x.action}`)).map(([a, b]) => [a, b!.length])))) }
