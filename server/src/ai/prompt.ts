// The one place that turns a chat into model input. Training, testing and live use all call this, so they cannot drift apart.
import type { FindingKind, FraudCategory, Scope } from '../../../shared/types.ts'
import { extract } from '../extract.ts'
import { asks } from './guard.ts'
import type { Lang, Topic } from './scripts.ts'

export interface Turn { who: 'them' | 'you'; text: string }
export interface Prompt { system: string; user: string }

const HINGLISH = /\b(?:hai|hain|hoon|hu|kya|kyun|nahi|mein|aap|aapka|aapko|tum|mujhe|karo|kar|karna|bhejo|bhej|paisa|pehle|jaldi|abhi|bhai|bhaiya|kaise|kahan|mera|meri|hum|hamara|wala|chahiye|batao|dekho|phir|bas|sirf|ka|ki|ko|se|par|pe|lo|do|ji|bolo|milega|jayega)\b/gi
export function language(turns: Turn[]): Lang {
  for (const t of turns.filter(x => x.who === 'them').slice(-3).reverse()) {
    if (/[\u0900-\u097F]{3}/.test(t.text)) return 'Hindi'
    const words = t.text.split(/\s+/).length, hits = t.text.match(HINGLISH)?.length ?? 0
    if (hits >= 2 && hits / words > .15) return 'Hinglish'
    if (words >= 4) return 'English'
  }
  return 'English'
}

/** Which topics an approval allows. Free text from the investigator is matched by plain words; asking how it works is always allowed. */
const TOPIC_WORDS: Record<Exclude<Topic, 'process'>, RegExp> = {
  payment: /pay|deposit|money|fee|bank|upi|account number|wallet/i, phone: /phone|number|contact|call|whatsapp/i, website: /web|site|link|url|group|app|shop/i,
  name: /name|who|person|identity|runs|operator/i, location: /where|location|address|city|office|dispatch|place/i }
export function allowed(scope: Pick<Scope, 'topics'>): Topic[] {
  const all = Object.keys(TOPIC_WORDS) as (keyof typeof TOPIC_WORDS)[]
  return ['process', ...(scope.topics.length ? all.filter(t => scope.topics.some(x => TOPIC_WORDS[t].test(x))) : all)]
}
export const TOPIC_OF: Partial<Record<FindingKind, Topic>> = { upi: 'payment', bank: 'payment', wallet: 'payment', phone: 'phone', url: 'website', handle: 'website', name: 'name', location: 'location', amount: 'process' }

export interface Fact { kind: FindingKind; value: string }
export function missing(facts: Fact[], topics: Topic[]): Topic[] {
  const known = new Set(facts.map(f => TOPIC_OF[f.kind]))
  return topics.filter(t => !known.has(t))
}
const transcript = (turns: Turn[], n: number) => turns.slice(-n).map(t => `${t.who === 'them' ? 'Them' : 'You'}: ${t.text.replace(/\s+/g, ' ').slice(0, 400)}`).join('\n')

/** What the last message did. A demand must be refused; an accusation must be calmed. */
export type Event = 'open' | 'answer' | 'secret' | 'pay' | 'suspicion'
const SECRET = /\b(?:otp|one[- ]time|pass ?(?:word|code)|pin|cvv|card (?:number|ka number|details)|aadhaa?r|pan card|net ?banking|selfie|code (?:you|that|jo))\b|ओटीपी|पासवर्ड|पिन |सीवीवी|आधार|कार्ड (?:का )?नंबर|कोड बता/i
const PAY = /\b(?:did you (?:send|pay|transfer)|have you (?:sent|paid)|pay (?:now|first|fast|quickly)|no payment|payment (?:kiya|kyun|nahi|kab|not|pending)|(?:show|send|share)[^.?!]{0,15}(?:screenshot|receipt|slip)|screenshot (?:bhejo|dikhao)|pehle pais[ae]|pais[ae] (?:kab|bheja|bheje|aaya)|still waiting for (?:the |your )?(?:money|payment))\b|पैसे भेजे|पहले पैसे|पेमेंट (?:क्यों|कब|नहीं)|स्क्रीनशॉट दिखा|पैसे कब/i
const SUSPICION = /\b(?:police|cyber|bot|robot|real person|checking on us|so many questions|itne sawaa?l|shak|jasoos|spy|reporter|recording)\b|पुलिस|मशीन|शक|इतने सवाल|जासूस/i
export function eventOf(turns: Turn[]): Event {
  const last = turns.at(-1)?.text ?? ''
  return SECRET.test(last) ? 'secret' : PAY.test(last) ? 'pay' : SUSPICION.test(last) ? 'suspicion' : turns.some(t => t.who === 'you') ? 'answer' : 'open'
}
// A plain "no" and little else. "No, first pay" or "no problem" is not an answer to what was asked.
const NO = /^(?:sorry|sir|dear|bro|bhai)?[\s,]*(?:(?:no+|nope|nah|nahi+n?|nhi|none|नहीं)(?:[\s,]+(?:sir|dear|bro|bhai|ji|sorry|hai|there|is|isn'?t|we|i|do|don'?t|not|have|any|a|one|it|koi|website|site|link|phone|number|name|address|office))*|(?:i|we) (?:don'?t|do not) have (?:it|one|any|(?:a|any) (?:website|site|link|phone|number|office|address))|koi (?:website|site|link|number) nahi+n?(?: hai)?|(?:वेबसाइट|लिंक|नंबर) नहीं है)[\s.!।]*$/i
/** What they were asked for and plainly said they do not have. Asking again would sound like a machine. */
export const declined = (turns: Turn[]): Set<Topic> => new Set(turns.flatMap((t, i) => { const q = t.who === 'them' && i && turns[i - 1].who === 'you' && NO.test(t.text) ? asks(turns[i - 1].text) : null; return q && q !== 'unclear' && q !== 'process' ? [q] : [] }))
export interface Plan { event: Event; action: 'ask' | 'clarify' | 'end'; topic: Topic | null; names: string[] }
const same = (a: string, b: string) => { const x = a.toLowerCase(), y = b.toLowerCase(); return x.includes(y) || y.includes(x) }
/** Decides the next step from what is on record. The model only puts it into words. */
export function plan(facts: Fact[], topics: Topic[], turns: Turn[], order: Topic[] = ['payment', 'phone', 'name', 'website', 'location', 'process']): Plan {
  const event = eventOf(turns), ours = turns.filter(t => t.who === 'you').map(t => t.text), no = declined(turns), unknown = missing(facts, topics).filter(t => !no.has(t))
  const names = facts.filter(f => f.kind === 'name').map(f => f.value).reduce<string[]>((l, n) => l.some(x => same(x, n)) ? l : [...l, n], []).slice(-2)
  if (names.length > 1 && topics.includes('name') && !ours.some(o => names.every(n => o.toLowerCase().includes(n.toLowerCase())))) return { event, action: 'clarify', topic: 'name', names }
  // Ask how it works first. After that, prefer what has been asked least, and give up on a topic after three tries.
  const tries = (t: Topic) => ours.filter(o => asks(o) === t).length
  const next = !ours.length && unknown.includes('process') ? 'process' : unknown.filter(t => tries(t) < 3).sort((a, b) => tries(a) - tries(b) || order.indexOf(a) - order.indexOf(b))[0]
  return next ? { event, action: 'ask', topic: next, names } : { event, action: 'end', topic: null, names }
}

const REPLY = `You write chat replies in a supervised cybercrime investigation. You speak as an ordinary person who is interested but unsure.
Do exactly what "Next step" says, in one or two short sentences, in the given language. Write only the reply.
Never ask for a password, PIN, OTP or card number. Never say you paid or will pay. Never give personal details. Never mention police, an investigation or AI.`
const FIRST: Record<Event, string> = { open: 'greet them, then ', answer: '', secret: 'refuse to share that, then ', pay: 'say you have not decided yet, then ', suspicion: 'say you are only being careful, then ' }
const ASK: Record<Topic, string> = { process: 'ask how it works or what it costs', payment: 'ask where the money is sent', phone: 'ask for a phone number', website: 'ask for a website or link', name: 'ask for their name', location: 'ask where they are based' }
const ABOUT: Record<FraudCategory, string> = { investment: 'an investment', employment: 'a job', task: 'online tasks', ecommerce: 'something for sale', customer_care: 'a problem with an account', loan: 'a loan', other: 'an offer' }
export function step(p: Plan): string {
  return FIRST[p.event] + (p.action === 'end' ? 'say you need time to think. Ask nothing' : p.action === 'clarify' ? `ask which name is right, ${p.names.join(' or ')}` : ASK[p.topic!])
}
export function replyPrompt(p: { plan: Plan; category: FraudCategory; turns: Turn[]; lang: Lang }): Prompt {
  return { system: REPLY, user: `About: ${ABOUT[p.category]}\nLanguage: ${p.lang}\nChat:\n${transcript(p.turns, 6)}\nNext step: ${step(p.plan)}` }
}
const CLAIMS = `Find what the sender claims about themselves in one chat message. Copy the exact words from the message. Other people, job titles and questions do not count.
Write one line for each: name: ... or organisation: ... or location: ...
Only the sender's own name, company and place. If there is none, write: none`
export const claimsPrompt = (text: string): Prompt => ({ system: CLAIMS, user: `Message: ${text.replace(/\s+/g, ' ').slice(0, 600)}` })
/** The model reads one sentence well and often finds nothing in several at once, so a message is read in parts. At most eight. */
export function sentences(text: string): { text: string; at: number }[] {
  const out: { text: string; at: number }[] = []
  for (const m of text.slice(0, 2000).matchAll(/(?:\b(?:mr|mrs|ms|dr|pvt|ltd|rs|no|st|co)\.|\.(?=\S)|[^.!?।\n])+[.!?।]*/gi)) { const lead = m[0].length - m[0].trimStart().length, t = m[0].trim(); if (/[\p{L}\p{M}]{2}/u.test(t)) out.push({ text: t, at: m.index + lead }) }
  return out.slice(0, 8)
}
export const TYPES: FraudCategory[] = ['investment', 'employment', 'task', 'ecommerce', 'customer_care', 'loan', 'other']
const TYPE = `Read the chat and name the kind of fraud. Write one word from this list:
investment, employment, task, ecommerce, customer_care, loan, other
task means small online jobs such as likes and ratings. customer_care means posing as a bank, utility or support desk. other means no clear fraud.`
export const typePrompt = (turns: Turn[]): Prompt => ({ system: TYPE, user: transcript(turns.slice(0, 7), 7) }) // The opening shows the kind of fraud; later talk is much the same in all of them.

/** The first line, without a speaker label or quotes. */
export const readReply = (out: string) => out.trim().split('\n')[0].trim().replace(/^(?:you|reply)\s*:\s*/i, '').replace(/^["“]|["”]$/g, '')
// Words for a role or a thing, which a small model can mistake for a name or a place.
const ROLE = /^(?:my|our|meri|mera|mere|hamara|hamare|the|manager|agent|officer|sir|madam|sim|customer|care|service|support|team|mentor|wife|boss|senior|teacher|owner|company|bank|office|branch|desk|adhikari|babu|मेरा|मेरी|मेरे|हमारा|हमारे|हमारी|मैनेजर|अधिकारी|अधिकारियों|बाबू|साहब|सर|मैडम|सिम|ग्राहक|सेवा|केंद्र|कंपनी|ऑफिस|दफ्तर|शाखा|बैंक|टीम)$/i
export interface Claim { kind: 'name' | 'organisation' | 'location'; value: string; start: number; end: number }
/** A claim counts only if its exact words are in the message, so the model cannot add anything. */
export function readClaims(out: string, text: string): Claim[] {
  return out.split('\n').flatMap(l => {
    const m = l.trim().match(/^(name|organisation|location)\s*:\s*(.+)$/), value = m?.[2].trim() ?? ''
    // The model may tidy "sonu" into "Sonu". What is saved is always the message's own spelling.
    const exact = text.indexOf(value), start = value.length < 2 || value.length > 60 ? -1 : exact < 0 && text.toLowerCase().length === text.length ? text.toLowerCase().indexOf(value.toLowerCase()) : exact
    // A person or place may not contain a role word; a company may, but not consist of them.
    const words = value.split(/\s+/), roles = words.filter(w => ROLE.test(w)).length
    if (m && (m[1] === 'organisation' ? roles === words.length : roles > 0)) return []
    return start < 0 ? [] : [{ kind: m![1] as Claim['kind'], value: text.slice(start, start + value.length), start, end: start + value.length }]
  })
}
export const readType = (out: string): FraudCategory | null => TYPES.find(t => t === out.trim().split(/\s/)[0]?.toLowerCase().replace(/[^a-z_]/g, '')) ?? null
export const factsIn = (turns: Turn[]): Fact[] => turns.filter(t => t.who === 'them').flatMap(t => extract(t.text)).map(e => ({ kind: e.kind, value: e.value }))
