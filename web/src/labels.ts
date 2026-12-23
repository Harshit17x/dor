import type { Basis, ConversationStatus, FindingKind, FraudCategory, Platform, Verification } from '../../shared/types.ts'
export const PLATFORM: Record<Platform, string> = { telegram: 'Telegram', instagram: 'Instagram', whatsapp: 'WhatsApp', messenger: 'Messenger', x: 'X', web: 'Shop website' }
export const KIND: Record<FindingKind, string> = { name: 'Name', phone: 'Phone', email: 'Email', handle: 'Account link', upi: 'UPI ID', bank: 'Bank account', ifsc: 'IFSC code', wallet: 'Crypto wallet', url: 'Website', location: 'Location', organisation: 'Organisation', amount: 'Amount' }
export const CATEGORY: Record<FraudCategory, string> = { investment: 'Investment or trading', employment: 'Fake job', task: 'Task scam', ecommerce: 'Fraudulent shop', customer_care: 'Customer care impersonation', loan: 'Loan fraud', other: 'Other pressure tactics' }
export const STATUS: Record<ConversationStatus, string> = { awaiting_approval: 'Needs approval', active: 'Active', paused: 'Paused', completed: 'Completed', failed: 'Failed' }
export const BASIS: Record<Basis, string> = { observed: 'Observed', claim: 'Their claim', inference: 'AI inference' }
export const VERDICT: Record<Verification, string> = { pending: 'Not checked', accepted: 'Accepted', rejected: 'Rejected' }
export type Family = 'money' | 'contact' | 'identity'
export const FAMILY: Record<FindingKind, Family> = { upi: 'money', bank: 'money', ifsc: 'money', wallet: 'money', amount: 'money', phone: 'contact', email: 'contact', handle: 'contact', url: 'identity', name: 'identity', location: 'identity', organisation: 'identity' }
export const FAMILY_NAME: Record<Family, string> = { money: 'Money', contact: 'Contact', identity: 'Identity and websites' }
const time = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' })
const day = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })
const full = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })
export const fmtTime = (s: string) => time.format(new Date(s))
export const fmtDay = (s: string | number) => day.format(new Date(s))
export const fmtFull = (s: string) => full.format(new Date(s))
export function ago(s: string) {
  const m = Math.round((Date.now() - Date.parse(s)) / 60000)
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : fmtDay(s)
}
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`
