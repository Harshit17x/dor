import type { Basis, ConversationStatus, FindingKind, FraudCategory, Platform, Verification } from '../../shared/types.ts'
export const PLATFORM: Record<Platform, string> = { telegram: 'Telegram', instagram: 'Instagram', whatsapp: 'WhatsApp', messenger: 'Messenger', x: 'X', web: 'Shop website' }
export const KIND: Record<FindingKind, string> = { name: 'Naam', phone: 'Phone', email: 'Email', handle: 'Account link', upi: 'UPI ID', bank: 'Bank account', ifsc: 'IFSC code', wallet: 'Crypto wallet', url: 'Website', location: 'Jagah', organisation: 'Company', amount: 'Amount' }
export const CATEGORY: Record<FraudCategory, string> = { investment: 'Investment ya trading fraud', employment: 'Nakli job', task: 'Task scam', ecommerce: 'Nakli shop', customer_care: 'Nakli customer care', loan: 'Loan fraud', other: 'Sirf dabaav' }
export const STATUS: Record<ConversationStatus, string> = { awaiting_approval: 'Approval baaki', active: 'Chat chalu', paused: 'Ruki hui', completed: 'Khatam', failed: 'Fail hui' }
export const BASIS: Record<Basis, string> = { observed: 'Chat mein likha', claim: 'Unka daava', inference: 'AI ka andaza' }
export const VERDICT: Record<Verification, string> = { pending: 'Check baaki', accepted: 'Sahi', rejected: 'Galat' }
export type Family = 'money' | 'contact' | 'identity'
export const FAMILY: Record<FindingKind, Family> = { upi: 'money', bank: 'money', ifsc: 'money', wallet: 'money', amount: 'money', phone: 'contact', email: 'contact', handle: 'contact', url: 'identity', name: 'identity', location: 'identity', organisation: 'identity' }
export const FAMILY_NAME: Record<Family, string> = { money: 'Paisa', contact: 'Contact', identity: 'Pehchaan' }
const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' })
const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })
const full = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
export const fmtTime = (s: string) => time.format(new Date(s))
export const fmtDay = (s: string | number) => day.format(new Date(s))
export const fmtFull = (s: string) => full.format(new Date(s))
export function ago(s: string) {
  const m = Math.round((Date.now() - Date.parse(s)) / 60000)
  return m < 1 ? 'abhi' : m < 60 ? `${m} min pehle` : m < 1440 ? `${Math.round(m / 60)} ghante pehle` : fmtDay(s)
}
/** A count with its noun. Hinglish keeps most nouns the same for one and many. */
export const plural = (n: number, one: string, many = one) => `${n} ${n === 1 ? one : many}`
// Fixed sentences the server sends. The server keeps them in English for the case record; anything not listed is shown as it is.
const SAY: Record<string, string> = {
  'This platform is not connected yet.': 'Ye platform abhi connected nahi hai.', 'They must send the first message.': 'Pehla message unko bhejna hoga.',
  'The AI model is not installed on this computer, so it is not replying.': 'AI model is computer par install nahi hai, isliye reply nahi kar raha.', 'Our own trained model writes the replies. It runs on this computer.': 'Replies hamara apna AI model likhta hai, isi computer par.',
  'No name has been given.': 'Naam nahi bataya.', 'No phone number has been given.': 'Phone number nahi diya.', 'No payment destination has been given.': 'Paisa kahan jaata hai, ye nahi bataya.', 'No location has been claimed.': 'Jagah nahi batayi.',
  'Promises guaranteed returns': 'Pakke munafe ka vaada', 'Pushes a trading or IPO scheme': 'Trading ya IPO scheme mein daalna', 'Asks for a fee to get a job': 'Job ke liye fee maangna', 'Offers a job with no interview': 'Bina interview ke job', 'Pays for small online tasks': 'Chhote online task ke paise', 'Demands advance payment only': 'Sirf advance payment maangna', 'Sells as replica or clearance': 'Copy ya clearance maal bechna', 'Poses as support for an account problem': 'Account problem ke naam par nakli support', 'Asks to install a remote access app': 'Remote access app install karwana', 'Offers instant loan approval': 'Turant loan ka vaada', 'Asks for a fee before paying a loan': 'Loan se pehle fee maangna', 'Creates urgency to pay': 'Jaldi pay karne ka dabaav',
  'Built, waiting for keys. Steps are in docs/TELEGRAM.md.': 'Ban gaya, keys ka intezaar hai. Steps docs/TELEGRAM.md mein hain.', 'Built, waiting for keys. Steps are in docs/INSTAGRAM.md.': 'Ban gaya, keys ka intezaar hai. Steps docs/INSTAGRAM.md mein hain.', 'Built, never run with the real service. It has no keys.': 'Code bana hai, asli service ke saath kabhi nahi chala. Keys nahi hain.', 'Ready to open an approved website. Not used yet.': 'Approve ki hui website kholne ke liye taiyaar. Abhi use nahi hua.', 'Has written to a website and received an answer.': 'Website par message bhej kar jawab le chuka hai.',
  'The website is being opened.': 'Website khul rahi hai.', 'The website is not open.': 'Website khuli nahi hai.', 'The website has not been read yet.': 'Website abhi padhi nahi gayi.', 'Google Chrome is not installed on this computer.': 'Is computer par Google Chrome nahi hai.', 'Checking the keys.': 'Keys check ho rahi hain.',
  'Connect and sign in': 'Connect aur sign in', 'Receive messages': 'Message lena', 'Send replies': 'Reply bhejna', 'Read history': 'Purani chat padhna', 'Track delivery': 'Delivery dekhna', 'Handle attachments': 'Photo aur file lena', 'Report limits and errors': 'Limit aur error batana',
}
export const say = (s: string) => SAY[s] ?? s.replace(/^Which (\w+) is true\? This account gave (\d+) different answers\.$/, (_, k: string, n: string) => `Sahi ${(KIND[k as FindingKind] ?? k).toLowerCase()} kaunsa hai? Is account ne ${n} alag jawab diye.`)
