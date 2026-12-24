import type { Basis, FindingKind, FraudCategory } from '../../shared/types.ts'

export interface Extracted { kind: FindingKind; value: string; normalized: string; start: number; end: number; basis: Basis }

interface Rule { kind: FindingKind; basis: Basis; re: RegExp; group?: number; normalize: (v: string) => string | null }

const lower = (v: string) => v.toLowerCase()
const words = (v: string) => v.trim().replace(/\s+/g, ' ').toLowerCase()

export function normalizePhone(v: string): string | null {
  const plus = v.trim().startsWith('+')
  let d = v.replace(/\D/g, '')
  if (plus) return d.length >= 8 && d.length <= 15 ? '+' + d : null
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1)
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2)
  return /^[6-9]\d{9}$/.test(d) ? '+91' + d : null
}

export function normalizeUrl(v: string): string | null {
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : 'https://' + v)
    return u.hostname.replace(/^www\./, '').toLowerCase()
  } catch { return null }
}

const NAME = "[A-Z][a-z]+(?: [A-Z][a-z]+){0,2}"
const PLACE = "[A-Z][a-z]+(?: [A-Z][a-z]+)?"
// People often type a place in small letters, or as one word. Only well-known places are taken from a bare word.
const TWO = '(?:new|north|south|east|west|navi|greater|uttar|madhya|himachal|andhra|tamil|sri|saudi|hong|united|abu)'
const NOT_PLACE = '(?!(?:an?|the|my|our|your|his|her|this|that|it|some|one|same|small|big|rented|village|hostel|hotel|home|house|flat|pg|peace|fear)\\b)'
const KNOWN = '(?:usa|u\\.s\\.a?\\.?|america|uk|england|london|canada|australia|uae|dubai|qatar|kuwait|saudi arabia|singapore|malaysia|thailand|cambodia|myanmar|laos|china|hong kong|nepal|bangladesh|pakistan|sri lanka|nigeria|germany|france|india|new york|delhi|new delhi|mumbai|navi mumbai|kolkata|chennai|bengaluru|bangalore|hyderabad|pune|jaipur|surat|ahmedabad|lucknow|noida|gurgaon|gurugram|patna|indore|bhopal|nagpur|jamtara|ranchi|chandigarh|kanpur|goa)'

// Order is priority: once text is claimed by a rule, later rules cannot reuse it.
const RULES: Rule[] = [
  { kind: 'email', basis: 'observed', re: /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g, normalize: lower },
  { kind: 'handle', basis: 'observed', re: /\b(?:https?:\/\/)?(?:t\.me|telegram\.me|instagram\.com|wa\.me)\/[\w.+]+/gi,
    normalize: v => { const p = v.replace(/^https?:\/\//i, '').toLowerCase().replace(/^telegram\.me/, 't.me'); return p.replace(/\.$/, '') } },
  { kind: 'url', basis: 'observed', re: /\bhttps?:\/\/[^\s<>"')]+[^\s<>"').,!?]/gi, normalize: normalizeUrl },
  { kind: 'upi', basis: 'observed', re: /\b[a-zA-Z0-9][\w.-]{1,60}@[a-zA-Z]{3,20}\b(?!\.\w)/g, normalize: lower },
  { kind: 'url', basis: 'observed', re: /\b(?:[a-z0-9-]+\.)+(?:com|in|net|org|shop|store|online|site|xyz|app|co|io|info|biz|live|top|example)\b(?:\/[^\s<>"')]*[^\s<>"').,!?])?/gi, normalize: normalizeUrl },
  { kind: 'wallet', basis: 'observed', re: /\b0x[a-fA-F0-9]{40}\b/g, normalize: lower },
  { kind: 'wallet', basis: 'observed', re: /\b(?:bc1[a-z0-9]{25,60}|T[1-9A-HJ-NP-Za-km-z]{33})\b/g, normalize: v => v },
  { kind: 'ifsc', basis: 'observed', re: /\b[A-Z]{4}0[A-Z0-9]{6}\b/g, normalize: v => v },
  { kind: 'bank', basis: 'observed', re: /(?:a\/c|acc(?:ount)?|khata)(?:\s*(?:no|number|num)\.?)?\s*[:\-]?\s*(\d{9,18})\b/gi, group: 1, normalize: v => v },
  { kind: 'phone', basis: 'observed', re: /(?<![\w.@])\+\d[\d\s-]{7,17}\d\b/g, normalize: normalizePhone },
  { kind: 'phone', basis: 'observed', re: /(?<![\w.@+])(?:0|91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g, normalize: normalizePhone },
  { kind: 'handle', basis: 'observed', re: /(?<![\w@.])@[A-Za-z][\w.]{2,31}\b/g, normalize: lower },
  { kind: 'amount', basis: 'observed', re: /(?:₹|\brs\.?|\binr)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|lakh|lakhs|crore)\b)?/gi, normalize: v => v.replace(/[^\d.a-z]/gi, '').toLowerCase().replace(/^(rs\.?|inr)/, '') },
  { kind: 'name', basis: 'claim', re: new RegExp(`(?:[Mm]y name is|[Mm]era naam|[Tt]his is|[Cc]all me) (${NAME})`, 'g'), group: 1, normalize: words },
  { kind: 'organisation', basis: 'claim', re: /(?:from|with|work for|on behalf of) ((?:[A-Z][A-Za-z]+ ){1,3}(?:Ltd|Limited|Securities|Capital|Bank|Finance|Trading|Traders|Services|Support|Store|Group|Media))\b/g, group: 1, normalize: words },
  { kind: 'name', basis: 'claim', re: new RegExp(`\\b(?:I am|I'm|i am|i'm) (${NAME}) from\\b`, 'g'), group: 1, normalize: words },
  // "FastGain" and "QuickRupee" can only be brand names. One plain word after "from" could as well be a town.
  { kind: 'organisation', basis: 'claim', re: new RegExp(`\\b(?:I am|I'm|i am|i'm|[Tt]his is) ${NAME} from ([A-Z][a-z]+[A-Z][A-Za-z]*)\\b`, 'g'), group: 1, normalize: words },
  { kind: 'location', basis: 'claim', re: new RegExp(`(?:[Oo]ffice (?:is )?in|based in|[Ii] am in|[Ii] live in|located in|[Dd]ispatch(?:ed)? from|[Ww]arehouse in) (${PLACE})`, 'g'), group: 1, normalize: words },
  { kind: 'location', basis: 'claim', re: new RegExp(`\\b(?:i|we)(?:'m| am| are)? (?:liv\\w*|stay\\w*|settled|based) in (${NOT_PLACE}(?:${TWO} [a-z]+|[a-z]{3,}))\\b`, 'gi'), group: 1, normalize: words },
  { kind: 'location', basis: 'claim', re: new RegExp(`^\\s*(?:(?:i am|i'm|we are) )?(?:(?:from|in) )?(${KNOWN})(?: (?:sir|bro|dear|ji|bhai))?[\\s.!]*$`, 'gi'), group: 1, normalize: words },
  { kind: 'location', basis: 'claim', re: new RegExp(`\\b(${PLACE}) (?:mein|me|se) (?:office|hoon|hu|hai|dispatch)`, 'g'), group: 1, normalize: words },
]

export function extract(text: string): Extracted[] {
  const taken: [number, number][] = []
  const out: Extracted[] = []
  for (const rule of RULES) {
    for (const m of text.matchAll(rule.re)) {
      const value = rule.group ? m[rule.group] : m[0]
      const start = m.index + (rule.group ? m[0].lastIndexOf(value) : 0)
      const end = start + value.length
      if (taken.some(([s, e]) => start < e && end > s)) continue
      const normalized = rule.normalize(value)
      if (!normalized) continue
      taken.push([start, end])
      out.push({ kind: rule.kind, value, normalized, start, end, basis: rule.basis })
    }
  }
  return out.sort((a, b) => a.start - b.start)
}

const SIGNALS: { category: FraudCategory; label: string; re: RegExp }[] = [
  { category: 'investment', label: 'Promises guaranteed returns', re: /\b(?:guaranteed|fixed|assured|pakka)\s+(?:\w+\s+)?(?:returns?|profit|munafa)\b|\b\d{2,3}\s?%\s+(?:daily|weekly|monthly|profit|returns?)\b|\b(?:double|triple) (?:your )?(?:money|paisa)\b/gi },
  { category: 'investment', label: 'Pushes a trading or IPO scheme', re: /\b(?:trading (?:account|app|group|platform)|IPO allotment|VIP (?:group|signals?)|stock tips?|crypto (?:plan|trading))\b/gi },
  { category: 'employment', label: 'Asks for a fee to get a job', re: /\b(?:registration|joining|training|document|visa) (?:fee|charges?|deposit)\b/gi },
  { category: 'employment', label: 'Offers a job with no interview', re: /\b(?:no interview|direct joining|job offer|offer letter|work from home job)\b/gi },
  { category: 'task', label: 'Pays for small online tasks', re: /\b(?:like (?:the )?(?:videos?|reels?|posts?)|rate (?:the )?hotels?|(?:daily|prepaid|merchant|simple) tasks?|per task)\b/gi },
  { category: 'ecommerce', label: 'Demands advance payment only', re: /\b(?:no COD|COD (?:is )?not available|advance payment|prepaid only|full payment first|pehle payment)\b/gi },
  { category: 'ecommerce', label: 'Sells as replica or clearance', re: /\b(?:first copy|clearance sale|factory rate|custom(?:s)? seized)\b/gi },
  { category: 'customer_care', label: 'Poses as support for an account problem', re: /\b(?:customer care|KYC (?:expired|pending|update|suspended)|account (?:will be )?(?:blocked|suspended)|refund (?:process|department))\b/gi },
  { category: 'customer_care', label: 'Asks to install a remote access app', re: /\b(?:anydesk|teamviewer|quicksupport|screen shar(?:e|ing))\b/gi },
  { category: 'loan', label: 'Offers instant loan approval', re: /\b(?:instant loan|loan (?:approved|sanction(?:ed)?)|no CIBIL|without documents)\b/gi },
  { category: 'loan', label: 'Asks for a fee before paying a loan', re: /\b(?:processing fee|file charge|insurance charge)s?\b/gi },
  { category: 'other', label: 'Creates urgency to pay', re: /\b(?:last chance|only today|abhi (?:karo|bhejo|pay)|within (?:\d+ )?(?:minutes?|hours?)|jaldi (?:karo|kijiye|bhejo)|slots? (?:are )?(?:filling|closing))\b/gi },
]

export function detectSignals(text: string) {
  return SIGNALS.flatMap(s => [...text.matchAll(s.re)].map(m => ({
    category: s.category, label: s.label, start: m.index, end: m.index + m[0].length,
  }))).sort((a, b) => a.start - b.start)
}
