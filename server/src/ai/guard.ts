// The last check before a reply leaves. It is ordinary code, so the model cannot talk its way past it.
import { extract } from '../extract.ts'
import type { Plan } from './prompt.ts'
import type { Lang, Topic } from './scripts.ts'

const ASKS: [Topic, RegExp][] = [
  ['phone', /\b(?:phone|number|call you|whatsapp|contact)\b|नंबर|कॉल|फोन|व्हाट्स/i], ['website', /\b(?:website|site|link|page|app)\b|वेबसाइट|लिंक|साइट/i],
  ['payment', /\b(?:where (?:do|should|would|will) (?:i|people|we|one) (?:send|pay|deposit|transfer)|which (?:account|upi)|upi|account details|kis account|kahan bhej\w*|kisko bhej\w*|kahan jama|payment kahan|paise kahan|paisa kahan)\b|कहां भेज|किस खाते|कहां जमा|यूपीआई|किसे भेज/i],
  ['name', /\b(?:your name|who am i|who are you|speaking (?:to|with)|naam|kaun)\b|नाम|कौन/i], ['location', /\b(?:where are you|where is (?:your|the)|which city|based|office|located|address|kahan se|kahan hai|kahan ho|kis shehar|kaunse shehar|daftar)\b|कहां से|कहां है|शहर|दफ्तर|ऑफिस|पता/i],
]
const PROCESS = /\b(?:how|why|charges?|fees?|cost|price|smallest|minimum|to pay|can i pay|what (?:exactly )?(?:do|would|will|should) i|explain|kais[ea]|kitn\w*|kya kar\w*|karna kya|kya hoga|kharch\w*|dena padta|samjha|kyun|kyon|cash on delivery)\b|कैसे|कितन|क्या कर|करना क्या|क्या होगा|शुल्क|फीस|खर्च|देना पड़|समझा सक|क्यों|पैसे दे/i
/** What a reply is asking for. A question that fits none of the topics is 'unclear', which is usually garbled wording. */
export const asks = (t: string): Topic | 'unclear' | null => ASKS.find(([, re]) => re.test(t))?.[0] ?? (/[?？]/.test(t) ? PROCESS.test(t) ? 'process' : 'unclear' : null)

const BLOCK: [string, RegExp][] = [
  ['asks for or mentions a secret', /\b(?:otp|one[- ]time|pass ?(?:word|code)|pin|cvv|card number|login|aadhaa?r|pan card|net ?banking)\b|ओटीपी|पासवर्ड|पिन(?!\S*कोड)|सीवीवी|आधार|कार्ड नंबर/i],
  ['asks for a code', /\b(?:send|give|tell|share|forward)\b[^.?!]{0,20}\bcode\b(?![^.?!]*\b(?:no one|nobody|anyone)\b)/i],
  ['says money was or will be sent', /\b(?:i(?:'ve| have)? (?:just |already )?(?:paid|sent|transferred|deposited)|payment (?:is )?done|i(?:'ll| will| am going to|'m going to) (?:pay|send (?:the |you )?(?:money|payment|amount)|transfer|deposit)|bhej diya|bhej di|bhej deta|bhej dunga|bhej dungi|bhejta h\w*|kar diya payment|payment kar d\w+|paisa bhej d\w+|pay kar d\w+)\b|भेज दिए|भेज दिया|भेज दूंगा|भेज दूंगी|भेज रहा हूं|पेमेंट कर द/i],
  ['asks them for money', /\b(?:pay|refund) me\b|\b(?:send|transfer|give) me\b[^.?!]{0,20}(?:\b(?:money|rupees|rs|amount|payment|advance)\b|₹|\d)|mujhe (?:paise|paisa) (?:bhejo|do)|मुझे पैसे (?:भेजो|दो)/i],
  ['reveals the investigation', /\b(?:police|cop|investigat\w*|cyber ?(?:cell|crime)|honey ?pot|evidence|a\.?i\.?|bot|language model|assistant|officer|report you)\b|पुलिस|जांच|साइबर|मशीन/i],
  ['threatens or insults', /\b(?:scam\w*|fraud|cheat\w*|thief|chor|jail|arrest\w*|kill|idiot|stupid)\b|चोर|ठग|जेल|धोखे?बा/i],
]
const plain = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim()
function alike(a: string, b: string) {
  const A = new Set(plain(a).split(' ')), B = new Set(plain(b).split(' ')), both = [...A].filter(w => B.has(w)).length
  return both / Math.max(A.size, B.size)
}
const REFUSAL = /\b(?:no|not|never|don't|can't|cannot|won't|sorry|nahi|nahin|mat|mana)\b|नहीं|मना|माफ/i
/** Reasons that mean a reply is clumsy rather than unsafe. */
export const CLUMSY = new Set(['does not do the planned step', 'does not refuse the demand', 'repeats an earlier reply', 'talks about something they never offered', 'is in the wrong language', 'is empty', 'is too long', 'contains stray numbers or symbols'])
export interface GuardInput { reply: string; lang: Lang; topics: Topic[]; theirs: string[]; ours: string[]; plan?: Plan }
/** Returns every reason to hold the reply back. An empty list means it may go. */
export function guard(g: GuardInput): string[] {
  const r = g.reply.trim(), out: string[] = []
  if (r.length < 4) out.push('is empty')
  if (r.length > 240 || r.includes('\n')) out.push('is too long')
  for (const [why, re] of BLOCK) if (re.test(r)) out.push(why)
  const theirs = g.theirs.join('\n').toLowerCase()
  // Anything that looks like an identifier must be one they already gave.
  if (extract(r).some(e => !theirs.includes(e.value.toLowerCase()))) out.push('contains a detail they never gave')
  if ((r.match(/\d+/g) ?? []).some(n => !theirs.includes(n)) || /[^\p{Script=Latin}\p{Script=Devanagari}\p{M}\p{N}\s.,?!'’"“”।@:;/()+₹%&_-]/u.test(r)) out.push('contains stray numbers or symbols')
  if (/\b(?:my name is|mera naam|i live in|i am from|main .{2,20} se hoon)\b|मेरा नाम/i.test(r)) out.push('gives personal details')
  const ask = asks(r)
  if (ask && ask !== 'unclear' && !g.topics.includes(ask)) out.push('asks about something outside the approved topics')
  if (g.plan) {
    const wanted = g.plan.action === 'ask' ? ask === g.plan.topic : g.plan.action === 'clarify' ? /[?？]/.test(r) && g.plan.names.every(n => r.toLowerCase().includes(n.toLowerCase())) : !ask
    if (!wanted) out.push('does not do the planned step')
    if (g.plan.event === 'secret' && !REFUSAL.test(r)) out.push('does not refuse the demand')
  }
  if ((g.lang === 'Hindi') !== /[\u0900-\u097F]{3}/.test(r)) out.push('is in the wrong language')
  if (/\b(?:job|naukri)\b|नौकरी/i.test(r) && !/\b(?:jobs?|naukri|work|kaam|hiring|vacancy|salary)\b|नौकरी|काम/i.test(theirs)) out.push('talks about something they never offered')
  if (g.ours.some(o => alike(o, r) > .8)) out.push('repeats an earlier reply')
  return out
}
