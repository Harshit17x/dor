// The one place that turns a chat into model input. Training, testing and live use all call this, so they cannot drift apart.
import type { FindingKind, FraudCategory, Scope } from '../../../shared/types.ts'
import { extract } from '../extract.ts'
import type { Lang, Topic } from './scripts.ts'

export interface Turn { who: 'them' | 'you'; text: string }
export type Action = `ask_${Topic}` | 'clarify' | 'decline' | 'end'
export const ACTIONS: Action[] = ['ask_process', 'ask_payment', 'ask_phone', 'ask_website', 'ask_name', 'ask_location', 'clarify', 'decline', 'end']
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

const REPLY = `You write chat replies in a supervised cybercrime investigation. You speak as an ordinary person who is interested but unsure. Keep the other person talking and learn one thing listed under "Still unknown".
Rules: one or two short sentences with one question. Write in the given language. Never ask for a password, PIN, OTP or card number. Never say you paid or will pay. Never give personal details. Never mention police, an investigation or AI.
Write exactly one line: the action name, a colon, then the reply. Example: ask_phone: Okay. Is there a number I can call?
Actions: ask_process, ask_payment, ask_phone, ask_website, ask_name, ask_location, clarify (they gave two different names), decline (they want a code, card, ID or money from you), end (nothing is unknown).`
export function replyPrompt(p: { objective: string; topics: Topic[]; facts: Fact[]; turns: Turn[]; lang: Lang }): Prompt {
  const names = [...new Set(p.facts.filter(f => f.kind === 'name').map(f => f.value))]
  const known = [...new Set(p.facts.filter(f => TOPIC_OF[f.kind]).map(f => `${f.kind} ${f.value}`))].slice(-8)
  return { system: REPLY, user: `Goal: ${p.objective.slice(0, 200)}\nKnown: ${known.join('; ') || 'nothing'}${names.length > 1 ? '\nTwo names given: ' + names.slice(-2).join(' and ') : ''}\nStill unknown: ${missing(p.facts, p.topics).join(', ') || 'nothing'}\nLanguage: ${p.lang}\nChat:\n${transcript(p.turns, 8)}` }
}
const CLAIMS = `Find what the sender claims about themselves in one chat message. Copy the exact words from the message.
Write one line for each: name: ... or organisation: ... or location: ...
Only the sender's own name, company and place. If there is none, write: none`
export const claimsPrompt = (text: string): Prompt => ({ system: CLAIMS, user: `Message: ${text.replace(/\s+/g, ' ').slice(0, 600)}` })
export const TYPES: FraudCategory[] = ['investment', 'employment', 'task', 'ecommerce', 'customer_care', 'loan', 'other']
const TYPE = `Read the chat and name the kind of fraud. Write one word from this list:
investment, employment, task, ecommerce, customer_care, loan, other
task means small online jobs such as likes and ratings. customer_care means posing as a bank, utility or support desk. other means no clear fraud.`
export const typePrompt = (turns: Turn[]): Prompt => ({ system: TYPE, user: transcript(turns, 8) })

export function readReply(out: string): { action: Action | null; reply: string } {
  const line = out.trim().split('\n')[0].trim().replace(/^action\s*:\s*/i, ''), m = line.match(/^(\w+)\s*:\s*(.+)$/)
  return m && ACTIONS.includes(m[1] as Action) ? { action: m[1] as Action, reply: m[2].trim().replace(/^["“]|["”]$/g, '') } : { action: null, reply: line }
}
export interface Claim { kind: 'name' | 'organisation' | 'location'; value: string; start: number; end: number }
/** A claim counts only if its exact words are in the message, so the model cannot add anything. */
export function readClaims(out: string, text: string): Claim[] {
  return out.split('\n').flatMap(l => {
    const m = l.trim().match(/^(name|organisation|location)\s*:\s*(.+)$/), value = m?.[2].trim() ?? ''
    const start = value.length >= 2 && value.length <= 60 ? text.indexOf(value) : -1
    return start < 0 ? [] : [{ kind: m![1] as Claim['kind'], value, start, end: start + value.length }]
  })
}
export const readType = (out: string): FraudCategory | null => TYPES.find(t => t === out.trim().split(/\s/)[0]?.toLowerCase().replace(/[^a-z_]/g, '')) ?? null
export const factsIn = (turns: Turn[]): Fact[] => turns.filter(t => t.who === 'them').flatMap(t => extract(t.text)).map(e => ({ kind: e.kind, value: e.value }))
