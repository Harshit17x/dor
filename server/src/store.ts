import type {
  Account, AiState, AccountProfile, AuditEntry, Author, Case, CaseDetail, CaseSummary, Contradiction, Conversation, ExportKind, ExportRecord,
  ConversationDetail, ConversationSummary, Finding, FindingKind, FraudCategory, FraudSuggestion,
  Match, MatchSide, Message, Overview, Platform, Remark, Scope, Signal, Verification, WebStep,
} from '../../shared/types.ts'
import { isTestShop } from './shops.ts'
import { chainHash, GENESIS, tx, type DB } from './db.ts'
import { detectSignals, extract, normalizePhone, normalizeUrl } from './extract.ts'
import { connections } from './connections.ts'
import type { Connectors } from './deliver.ts'

type Row = Record<string, any>
type Code = 400 | 401 | 403 | 404 | 409 | 429
export class Refused extends Error { status: Code; constructor(m: string, s: Code = 409) { super(m); this.status = s } }

const toCase = (r: Row): Case => ({ id: r.id, ref: r.ref, title: r.title, category: r.category, background: r.background, priorRefs: r.prior_refs, createdAt: r.created_at, isTest: !!r.is_test })
const toAccount = (r: Row): Account => ({ id: r.id, caseId: r.case_id, platform: r.platform, handle: r.handle, displayName: r.display_name })
const toConversation = (r: Row): Conversation => ({ id: r.id, caseId: r.case_id, accountId: r.account_id, status: r.status, control: r.control, scope: JSON.parse(r.scope), simulated: !!r.simulated, createdAt: r.created_at })
const toMessage = (r: Row): Message => ({ id: r.id, conversationId: r.conversation_id, seq: r.seq, author: r.author, text: r.text, platformMessageId: r.platform_message_id, sentAt: r.sent_at, delivery: r.delivery, prevHash: r.prev_hash, hash: r.hash })
const toFinding = (r: Row): Finding => ({ id: r.id, conversationId: r.conversation_id, messageId: r.message_id, kind: r.kind, value: r.value, normalized: r.normalized, start: r.start, end: r.end, basis: r.basis, method: r.method, verification: r.verification, correctedValue: r.corrected_value, note: r.note })
const toSignal = (r: Row): Signal => ({ id: r.id, conversationId: r.conversation_id, messageId: r.message_id, category: r.category, label: r.label, start: r.start, end: r.end })

const one = (db: DB, sql: string, ...p: any[]) => db.prepare(sql).get(...p) as Row | undefined
const all = (db: DB, sql: string, ...p: any[]) => db.prepare(sql).all(...p) as Row[]
const run = (db: DB, sql: string, ...p: any[]) => db.prepare(sql).run(...p)

// ---------- audit ----------
export function audit(db: DB, actor: string, action: string, target: string, detail: Record<string, unknown> = {}, at = new Date().toISOString()) {
  const prev = one(db, 'SELECT hash FROM audit ORDER BY id DESC LIMIT 1')?.hash ?? GENESIS
  const body = JSON.stringify(detail)
  run(db, 'INSERT INTO audit (at, actor, action, target, detail, prev_hash, hash) VALUES (?,?,?,?,?,?,?)',
    at, actor, action, target, body, prev, chainHash(prev, [at, actor, action, target, body]))
}
/** Ways out that an admin can close: live platforms, and websites. */
export const isOff = (db: DB, name: 'live' | 'web') => one(db, 'SELECT is_on FROM switches WHERE name = ?', name)?.is_on === 0
export const setSwitch = (db: DB, name: 'live' | 'web', on: boolean) => { run(db, 'INSERT INTO switches (name, is_on) VALUES (?,?) ON CONFLICT (name) DO UPDATE SET is_on = excluded.is_on', name, Number(on)) }
export function listAudit(db: DB, limit = 200): AuditEntry[] {
  return all(db, 'SELECT * FROM audit ORDER BY id DESC LIMIT ?', limit).map(r => ({ id: r.id, at: r.at, actor: r.actor, action: r.action, target: r.target, detail: JSON.parse(r.detail), prevHash: r.prev_hash, hash: r.hash }))
}
/** Recomputes every hash. Returns the first record that does not fit its chain, if any. */
export function verifyRecords(db: DB): { ok: boolean; messages: number; audit: number; brokenAt: string | null } {
  let brokenAt: string | null = null
  const audits = all(db, 'SELECT * FROM audit ORDER BY id')
  let prev = GENESIS
  for (const r of audits) {
    if (r.prev_hash !== prev || r.hash !== chainHash(prev, [r.at, r.actor, r.action, r.target, r.detail])) { brokenAt ??= `audit entry ${r.id}`; break }
    prev = r.hash
  }
  const messages = all(db, 'SELECT * FROM messages ORDER BY conversation_id, seq')
  const heads = new Map<number, string>()
  for (const r of messages) {
    const p = heads.get(r.conversation_id) ?? GENESIS
    if (r.prev_hash !== p || r.hash !== chainHash(p, messageFields(r))) { brokenAt ??= `message ${r.id}`; break }
    heads.set(r.conversation_id, r.hash)
  }
  return { ok: !brokenAt, messages: messages.length, audit: audits.length, brokenAt }
}
const messageFields = (r: Row) => [r.conversation_id, r.seq, r.author, r.text, r.platform_message_id, r.sent_at, r.delivery]

// ---------- cases and conversations ----------
export interface NewCase {
  ref: string; title: string; category: FraudCategory; background?: string; priorRefs?: string
  accounts: { platform: Platform; handle: string; displayName?: string }[]; scope: Scope; isTest?: boolean; createdAt?: string
}
/** Kept without the usual beginning and the last slash, so it reads like a name. An address that insists on plain http keeps it. */
const shortAddress = (h: string) => h.trim().replace(isTestShop(h.trim()) ? /^https?:\/\// : /^https:\/\//, '').replace(/\/$/, '')
export function createCase(db: DB, input: NewCase, actor: string): number {
  if (!input.ref?.trim() || !input.title?.trim()) throw new Refused('A case needs a reference and a title.', 400)
  if (!input.accounts?.length || input.accounts.some(a => !a.handle?.trim())) throw new Refused('Add at least one account to engage.', 400)
  checkScope(input.scope)
  if (one(db, 'SELECT 1 FROM cases WHERE ref = ?', input.ref.trim())) throw new Refused(`Case ${input.ref.trim()} already exists.`)
  const at = input.createdAt ?? new Date().toISOString()
  return tx(db, () => {
    const id = Number(run(db, 'INSERT INTO cases (ref,title,category,background,prior_refs,created_at,is_test) VALUES (?,?,?,?,?,?,?)',
      input.ref.trim(), input.title.trim(), input.category, input.background ?? '', input.priorRefs ?? '', at, input.isTest ? 1 : 0).lastInsertRowid)
    audit(db, actor, 'case.created', input.ref.trim(), { accounts: input.accounts.length }, at)
    for (const a of input.accounts) {
      const acc = Number(run(db, 'INSERT INTO accounts (case_id,platform,handle,display_name) VALUES (?,?,?,?)', id, a.platform, a.platform === 'web' ? shortAddress(a.handle) : a.handle.trim(), a.displayName ?? '').lastInsertRowid)
      run(db, 'INSERT INTO conversations (case_id,account_id,status,scope,simulated,created_at) VALUES (?,?,?,?,?,?)',
        id, acc, 'awaiting_approval', JSON.stringify(input.scope), input.isTest && !(a.platform === 'web' && isTestShop(a.handle)) ? 1 : 0, at) // Our own test shops are really visited, even in a test case.
    }
    return id
  })
}
function checkScope(s: Scope) {
  if (!s?.objective?.trim()) throw new Refused('State the objective of this engagement.', 400)
  if (!Number.isInteger(s.maxReplies) || s.maxReplies < 1 || s.maxReplies > 200) throw new Refused('The reply limit must be between 1 and 200.', 400)
  if (!(Date.parse(s.expiresAt) > 0)) throw new Refused('Set when the approval ends.', 400)
}

export function getConversation(db: DB, id: number): Conversation {
  const r = one(db, 'SELECT * FROM conversations WHERE id = ?', id)
  if (!r) throw new Refused('That conversation does not exist.', 404)
  return toConversation(r)
}

export type Control = 'approve' | 'pause' | 'resume' | 'takeover' | 'release' | 'stop'
const ALLOWED: Record<Control, (c: Conversation) => boolean> = {
  approve: c => c.status === 'awaiting_approval',
  pause: c => c.status === 'active',
  resume: c => c.status === 'paused',
  takeover: c => (c.status === 'active' || c.status === 'paused') && c.control === 'ai',
  release: c => (c.status === 'active' || c.status === 'paused') && c.control === 'investigator',
  stop: c => c.status !== 'completed' && c.status !== 'failed',
}
export function control(db: DB, id: number, action: Control, actor: string, at?: string, consent = false) {
  const c = getConversation(db, id)
  if (action === 'approve' && !c.simulated && !consent) throw new Refused('Confirm that this is a test account, or that the person agreed to take part.', 400)
  if (!ALLOWED[action]?.(c)) throw new Refused(`Cannot ${action} a conversation that is ${c.status.replace('_', ' ')}.`)
  if ((action === 'approve' || action === 'resume') && Date.parse(c.scope.expiresAt) < Date.now()) throw new Refused('The approval period has ended. Set a new scope first.')
  const status = { approve: 'active', pause: 'paused', resume: 'active', takeover: 'active', release: c.status, stop: 'completed' }[action]
  const who = action === 'takeover' ? 'investigator' : action === 'release' ? 'ai' : c.control
  tx(db, () => {
    run(db, 'UPDATE conversations SET status = ?, control = ? WHERE id = ?', status, who, id)
    audit(db, actor, `conversation.${action}`, `conversation ${id}`, action === 'approve' ? { scope: c.scope, ...(c.simulated ? {} : { participantAgreed: true }) } : {}, at)
  })
}
export function setScope(db: DB, id: number, scope: Scope, actor: string) {
  const c = getConversation(db, id); checkScope(scope)
  if (c.status === 'completed' || c.status === 'failed') throw new Refused('This conversation has ended.')
  tx(db, () => {
    run(db, 'UPDATE conversations SET scope = ? WHERE id = ?', JSON.stringify(scope), id)
    audit(db, actor, 'scope.authorized', `conversation ${id}`, { from: c.scope, to: scope })
  })
}

// ---------- live platforms ----------
const plainHandle = (p: Platform, h: string) => {
  const s = h.trim().toLowerCase()
  if (p === 'whatsapp') return normalizePhone(s.replace(/^(?:https?:\/\/)?wa\.me\/\+?/, '+')) ?? s
  return p === 'messenger' ? s.replace(/\s+/g, ' ') : s.replace(/^(?:https?:\/\/)?(?:www\.)?(?:instagram\.com|t\.me|telegram\.me|x\.com|twitter\.com)\//, '').replace(/^@/, '').replace(/[/?#].*$/, '')
}
/** The newest approved, live chat for this sender. The first match by username ties the account to the platform's own id. */
/** Goes up with every approval. */
export const approvals = (db: DB): number => one(db, "SELECT MAX(id) n FROM audit WHERE action = 'conversation.approve'")?.n ?? 0
export function findLive(db: DB, platform: Platform, by: { userId: string; handle?: string }): number | null {
  const rows = all(db, `SELECT c.id, c.account_id, a.handle, a.platform_user_id uid FROM conversations c JOIN accounts a ON a.id = c.account_id
    WHERE a.platform = ? AND c.simulated = 0 AND c.status IN ('active', 'paused') ORDER BY c.id DESC`, platform)
  const known = rows.find(r => r.uid === by.userId)
  if (known) return known.id
  const h = plainHandle(platform, by.handle ?? ''), r = by.handle === undefined ? undefined : rows.find(x => !x.uid && ((h && plainHandle(platform, x.handle) === h) || x.handle.trim() === by.userId))
  if (!r) return null
  tx(db, () => { run(db, 'UPDATE accounts SET platform_user_id = ? WHERE id = ?', by.userId, r.account_id); audit(db, 'platform', 'account.recognised', `conversation ${r.id}`, { platform }) })
  return r.id
}
export function liveAccount(db: DB, conversationId: number): { platform: Platform; userId: string | null; lastReceived: string | null } {
  const r = one(db, `SELECT a.platform, a.platform_user_id, (SELECT MAX(sent_at) FROM messages m WHERE m.conversation_id = c.id AND m.author = 'suspect') last
    FROM conversations c JOIN accounts a ON a.id = c.account_id WHERE c.id = ?`, conversationId)!
  return { platform: r.platform, userId: r.platform_user_id, lastReceived: r.last }
}
const platformMessage = (db: DB, platform: Platform, mid: string) => one(db, `SELECT m.id, m.conversation_id FROM messages m JOIN conversations c ON c.id = m.conversation_id
  JOIN accounts a ON a.id = c.account_id WHERE a.platform = ? AND m.platform_message_id = ?`, platform, mid)
export const hasPlatformMessage = (db: DB, platform: Platform, mid: string) => !!platformMessage(db, platform, mid)
/** The sender took a message back. The saved original stays; the log records that it happened. */
export function markUnsent(db: DB, platform: Platform, mid: string) {
  const m = platformMessage(db, platform, mid)
  if (m) audit(db, 'platform', 'message.unsent', `conversation ${m.conversation_id}`, { message: m.id })
}
/** The platform first accepted a message and later said it never arrived. */
export function markUndelivered(db: DB, platform: Platform, mid: string) {
  const m = platformMessage(db, platform, mid)
  if (m) audit(db, 'platform', 'message.undelivered', `conversation ${m.conversation_id}`, { message: m.id })
}
/** True once a real message has been both received and answered. */
export function provenLive(db: DB, platform: Platform): 'yes' | 'own' | 'no' {
  const l = all(db, `SELECT a.handle, COUNT(DISTINCT m.delivery) n FROM messages m JOIN conversations c ON c.id = m.conversation_id JOIN accounts a ON a.id = c.account_id
    WHERE a.platform = ? AND c.simulated = 0 AND m.delivery IN ('received', 'sent') GROUP BY a.id`, platform).filter(r => r.n === 2)
  // Our own test shops run on this computer. Talking to them shows that it works, not that it was used on a real website.
  return l.some(r => platform !== 'web' || !/^(https?:\/\/)?(127\.0\.0\.1|localhost)(:|\/|$)/i.test(r.handle)) ? 'yes' : l.length ? 'own' : 'no'
}

// ---------- websites ----------
export function openWebsite(db: DB, conversationId: number, address: string) { run(db, 'UPDATE accounts SET platform_user_id = ? WHERE id = (SELECT account_id FROM conversations WHERE id = ?)', address, conversationId) }
export const websiteOf = (db: DB, conversationId: number): string | null => one(db, "SELECT handle FROM accounts WHERE platform = 'web' AND id = (SELECT account_id FROM conversations WHERE id = ?)", conversationId)?.handle ?? null
/** Every step the browser takes is kept, with a picture where there is one. The log holds the picture's fingerprint. */
export function webStep(db: DB, conversationId: number, action: WebStep['action'], url: string, detail: string, photo: string | null = null) {
  const at = new Date().toISOString()
  tx(db, () => {
    const id = Number(run(db, 'INSERT INTO web_steps (conversation_id,at,action,url,detail,photo) VALUES (?,?,?,?,?,?)', conversationId, at, action, url, detail, photo).lastInsertRowid)
    audit(db, 'browser', `website.${action}`, `conversation ${conversationId}`, { step: id, url, detail, ...(photo ? { photoSha256: photo } : {}) }, at)
  })
}
export const webSteps = (db: DB, conversationId: number): WebStep[] => all(db, 'SELECT * FROM web_steps WHERE conversation_id = ? ORDER BY id', conversationId).map(r => ({ id: r.id, at: r.at, action: r.action, url: r.url, detail: r.detail, photo: r.photo }))
/** Text the agent copied from a web page, as opposed to something a person wrote in the chat. */
export const PAGE_NOTE = '[Web page: '
export const fromPage = (text: string) => text.startsWith(PAGE_NOTE)

// ---------- messages ----------
export interface NewMessage { author: Author; text: string; delivery: Message['delivery']; platformMessageId?: string; sentAt?: string; /** The person who wrote it, when it was a person. */ by?: string }
/** Records the original message, then extracts and compares. All or nothing. */
export function recordMessage(db: DB, conversationId: number, m: NewMessage): number {
  getConversation(db, conversationId)
  if (!m.text.trim()) throw new Refused('The message is empty.', 400)
  if (m.platformMessageId) {
    const dup = one(db, 'SELECT id FROM messages WHERE conversation_id = ? AND platform_message_id = ?', conversationId, m.platformMessageId)
    if (dup) return dup.id
  }
  const at = m.sentAt ?? new Date().toISOString()
  return tx(db, () => {
    const last = one(db, 'SELECT seq, hash FROM messages WHERE conversation_id = ? ORDER BY seq DESC LIMIT 1', conversationId)
    const r: Row = { conversation_id: conversationId, seq: (last?.seq ?? 0) + 1, author: m.author, text: m.text, platform_message_id: m.platformMessageId ?? null, sent_at: at, delivery: m.delivery }
    const prev = last?.hash ?? GENESIS
    const id = Number(run(db, 'INSERT INTO messages (conversation_id,seq,author,text,platform_message_id,sent_at,delivery,prev_hash,hash) VALUES (?,?,?,?,?,?,?,?,?)',
      ...messageFields(r), prev, chainHash(prev, messageFields(r))).lastInsertRowid)
    audit(db, m.by ?? (m.author === 'suspect' ? 'platform' : m.author), m.author === 'suspect' ? 'message.received' : 'message.sent', `conversation ${conversationId}`, { message: id, delivery: m.delivery }, at)
    if (m.author === 'suspect') analyse(db, conversationId, id, m.text, at)
    return id
  })
}
function analyse(db: DB, conversationId: number, messageId: number, text: string, at: string) {
  for (const e of extract(text)) {
    const id = Number(run(db, 'INSERT INTO findings (conversation_id,message_id,kind,value,normalized,start,"end",basis,method) VALUES (?,?,?,?,?,?,?,?,?)',
      conversationId, messageId, e.kind, e.value, e.normalized, e.start, e.end, e.basis, 'rule').lastInsertRowid)
    audit(db, 'extraction', 'finding.recorded', `finding ${id}`, { kind: e.kind, message: messageId, basis: e.basis }, at)
    correlate(db, id, at)
  }
  for (const s of detectSignals(text)) run(db, 'INSERT INTO signals (conversation_id,message_id,category,label,start,"end") VALUES (?,?,?,?,?,?)', conversationId, messageId, s.category, s.label, s.start, s.end)
}

// ---------- what the agents add ----------
export function logAgent(db: DB, conversationId: number, agent: string, messageId: number | null, result: Record<string, unknown>) {
  run(db, 'INSERT INTO agent_log (at,conversation_id,message_id,agent,result) VALUES (?,?,?,?,?)', new Date().toISOString(), conversationId, messageId, agent, JSON.stringify(result))
}
const lastLog = (db: DB, conversationId: number, agents: string[]): { agent: string; messageId: number | null; result: Row } | null => {
  const r = one(db, `SELECT * FROM agent_log WHERE conversation_id = ? AND agent IN (${agents.map(() => '?')}) ORDER BY id DESC LIMIT 1`, conversationId, ...agents)
  return r ? { agent: r.agent, messageId: r.message_id, result: JSON.parse(r.result) } : null
}
export const modelType = (db: DB, conversationId: number): FraudCategory | null => lastLog(db, conversationId, ['fraud type'])?.result.type ?? null
/** Saves names, companies and places the model read. The rules win where both marked the same words. */
export function addClaims(db: DB, conversationId: number, messageId: number, claims: { kind: FindingKind; value: string; start: number; end: number }[]) {
  tx(db, () => {
    const text = one(db, 'SELECT text FROM messages WHERE id = ? AND conversation_id = ?', messageId, conversationId)?.text as string
    for (const c of claims) {
      if (text?.slice(c.start, c.end) !== c.value) continue
      if (one(db, 'SELECT 1 FROM findings WHERE message_id = ? AND start < ? AND "end" > ?', messageId, c.end, c.start)) continue
      const id = Number(run(db, 'INSERT INTO findings (conversation_id,message_id,kind,value,normalized,start,"end",basis,method) VALUES (?,?,?,?,?,?,?,?,?)',
        conversationId, messageId, c.kind, c.value, c.value.toLowerCase(), c.start, c.end, 'claim', 'model').lastInsertRowid)
      audit(db, 'ai', 'finding.recorded', `finding ${id}`, { kind: c.kind, message: messageId, basis: 'claim' })
    }
  })
}
/** The guard refused every reply the model wrote. Nothing was sent; an investigator has to look. */
export function holdReply(db: DB, conversationId: number, messageId: number, held: { text: string; why: string[] }[]) {
  tx(db, () => {
    logAgent(db, conversationId, 'reply', messageId, { held })
    audit(db, 'guard', 'reply.held', `conversation ${conversationId}`, { message: messageId, reasons: [...new Set(held.flatMap(h => h.why))] })
  })
}
export function aiState(db: DB, conversationId: number): Pick<AiState, 'held' | 'problem' | 'type' | 'summary' | 'finished'> {
  const last = one(db, 'SELECT id, author FROM messages WHERE conversation_id = ? ORDER BY seq DESC LIMIT 1', conversationId)
  const r = lastLog(db, conversationId, ['reply', 'problem']), current = !!last && r?.messageId === last.id && last.author === 'suspect'
  return {
    held: current && Array.isArray(r!.result.held) ? [...new Set((r!.result.held as { why: string[] }[]).flatMap(h => h.why))] : [],
    finished: last?.author === 'ai' && r?.result.sent === last.id && r?.result.end === true,
    problem: current ? r!.result.error ?? null : null, type: modelType(db, conversationId), summary: lastLog(db, conversationId, ['report'])?.result.summary ?? null,
  }
}

// ---------- correlation ----------
const EXACT = new Set<FindingKind>(['phone', 'email', 'upi', 'bank', 'wallet', 'url', 'handle'])
const MATCH_NAMES: Partial<Record<FindingKind, string>> = { phone: 'phone number', email: 'email address', upi: 'UPI ID', bank: 'bank account', wallet: 'wallet address', url: 'website', handle: 'account handle' }
/** The part of an identifier a person tends to reuse: the UPI/email name, or the domain label. */
function stem(kind: FindingKind, n: string): string | null {
  if (kind === 'upi' || kind === 'email') { const s = n.split('@')[0].replace(/[^a-z0-9]/g, ''); return s.length >= 6 ? s : null }
  if (kind === 'url') { const s = n.split('.').at(-2)?.replace(/[^a-z0-9]/g, '') ?? ''; return s.length >= 6 ? s : null }
  return null
}
export function correlate(db: DB, findingId: number, at?: string) {
  const f = toFinding(one(db, 'SELECT * FROM findings WHERE id = ?', findingId)!)
  if (!EXACT.has(f.kind) || f.verification === 'rejected') return
  const mine = getConversation(db, f.conversationId)
  const s = stem(f.kind, f.normalized)
  for (const row of all(db, `SELECT f.*, c.account_id FROM findings f JOIN conversations c ON c.id = f.conversation_id
      WHERE f.kind IN (?, ?) AND f.conversation_id <> ? AND f.verification <> 'rejected' ORDER BY f.id`,
      f.kind, f.kind === 'upi' ? 'email' : f.kind === 'email' ? 'upi' : f.kind, f.conversationId)) {
    if (row.account_id === mine.accountId) continue
    const o = toFinding(row)
    const exact = o.kind === f.kind && o.normalized === f.normalized
    if (!exact && (!s || stem(o.kind, o.normalized) !== s)) continue
    const [a, b] = f.conversationId < o.conversationId ? [f, o] : [o, f]
    const value = exact ? f.normalized : [a.normalized, b.normalized].sort().join(' ~ ')
    const reason = exact ? `The same ${MATCH_NAMES[f.kind]} appears in both conversations.` : `Both use the name "${s}", but the full identifiers differ.`
    const r = run(db, 'INSERT OR IGNORE INTO matches (kind,value,strength,reason,finding_a,finding_b,conversation_a,conversation_b) VALUES (?,?,?,?,?,?,?,?)',
      f.kind, value, exact ? 'exact' : 'similar', reason, a.id, b.id, a.conversationId, b.conversationId)
    if (r.changes) audit(db, 'correlation', 'match.suggested', `match ${r.lastInsertRowid}`, { kind: f.kind, strength: exact ? 'exact' : 'similar' }, at)
  }
}
function side(db: DB, findingId: number): MatchSide {
  const r = one(db, `SELECT f.id fid, f.start, f."end", f.conversation_id, m.id mid, m.text, m.sent_at, a.*, k.ref FROM findings f
    JOIN messages m ON m.id = f.message_id JOIN conversations c ON c.id = f.conversation_id
    JOIN accounts a ON a.id = c.account_id JOIN cases k ON k.id = c.case_id WHERE f.id = ?`, findingId)!
  return { conversationId: r.conversation_id, findingId: r.fid, messageId: r.mid, account: toAccount(r), caseRef: r.ref, quote: r.text, start: r.start, end: r.end, at: r.sent_at }
}
export function listMatches(db: DB, conversationId?: number): Match[] {
  const rows = conversationId
    ? all(db, 'SELECT * FROM matches WHERE conversation_a = ? OR conversation_b = ? ORDER BY strength, id DESC', conversationId, conversationId)
    : all(db, "SELECT * FROM matches ORDER BY status = 'pending' DESC, strength, id DESC")
  return rows.map(r => ({ id: r.id, kind: r.kind, value: r.value, strength: r.strength, reason: r.reason, status: r.status, note: r.note, a: side(db, r.finding_a), b: side(db, r.finding_b) }))
}
export function reviewMatch(db: DB, id: number, status: Verification, note: string | null, actor: string) {
  const r = one(db, 'SELECT * FROM matches WHERE id = ?', id)
  if (!r) throw new Refused('That match does not exist.', 404)
  tx(db, () => {
    run(db, 'UPDATE matches SET status = ?, note = ? WHERE id = ?', status, note, id)
    audit(db, actor, `match.${status}`, `match ${id}`, { from: r.status, note })
  })
}

// ---------- findings ----------
function renormalize(kind: FindingKind, v: string): string {
  if (kind === 'phone') return normalizePhone(v) ?? v.trim()
  if (kind === 'url') return normalizeUrl(v) ?? v.trim().toLowerCase()
  return kind === 'bank' || kind === 'ifsc' || kind === 'wallet' ? v.trim() : v.trim().toLowerCase()
}
export function reviewFinding(db: DB, id: number, p: { verification?: Verification; correctedValue?: string; note?: string }, actor: string) {
  const row = one(db, 'SELECT * FROM findings WHERE id = ?', id)
  if (!row) throw new Refused('That finding does not exist.', 404)
  const f = toFinding(row)
  if (p.correctedValue !== undefined && !p.correctedValue.trim()) throw new Refused('The corrected value is empty.', 400)
  const corrected = p.correctedValue?.trim() ?? f.correctedValue
  const verification = p.verification ?? f.verification
  const normalized = p.correctedValue !== undefined ? renormalize(f.kind, corrected!) : f.normalized
  tx(db, () => {
    run(db, 'UPDATE findings SET verification = ?, corrected_value = ?, normalized = ?, note = ? WHERE id = ?', verification, corrected, normalized, p.note ?? f.note, id)
    audit(db, actor, p.correctedValue !== undefined ? 'finding.corrected' : `finding.${verification}`, `finding ${id}`, { from: f.correctedValue ?? f.value, to: corrected ?? f.value, verification })
    if (verification === 'rejected' || normalized !== f.normalized) {
      // Undecided matches resting on the old value no longer have support. Decisions already made stay.
      run(db, "DELETE FROM matches WHERE status = 'pending' AND (finding_a = ? OR finding_b = ?)", id, id)
      for (const s of all(db, "SELECT id FROM findings WHERE conversation_id = ? AND kind = ? AND normalized = ? AND verification <> 'rejected' AND id <> ?", f.conversationId, f.kind, f.normalized, id)) correlate(db, s.id)
    }
    if (verification !== 'rejected') correlate(db, id)
  })
}

// ---------- reading ----------
function summaries(db: DB, where = '', ...p: any[]): ConversationSummary[] {
  return all(db, `SELECT c.*, k.ref, k.title, a.platform, a.handle, a.display_name,
      (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id) mc,
      (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.author = 'ai') rc,
      (SELECT COUNT(*) FROM findings f WHERE f.conversation_id = c.id AND f.verification <> 'rejected') fc
    FROM conversations c JOIN cases k ON k.id = c.case_id JOIN accounts a ON a.id = c.account_id ${where}`, ...p).map(r => {
    const last = one(db, 'SELECT text, sent_at, author FROM messages WHERE conversation_id = ? ORDER BY seq DESC LIMIT 1', r.id)
    return {
      ...toConversation(r), caseRef: r.ref, caseTitle: r.title,
      account: { id: r.account_id, caseId: r.case_id, platform: r.platform, handle: r.handle, displayName: r.display_name },
      messageCount: r.mc, findingCount: r.fc, repliesUsed: r.rc, held: r.status === 'active' && r.control === 'ai' && aiState(db, r.id).held.length > 0,
      lastMessage: last ? { text: last.text, at: last.sent_at, author: last.author } : null,
    }
  }).sort((x, y) => (y.lastMessage?.at ?? y.createdAt).localeCompare(x.lastMessage?.at ?? x.createdAt))
}
export function listCases(db: DB): CaseSummary[] {
  return all(db, 'SELECT * FROM cases ORDER BY created_at DESC').map(r => {
    const cs = summaries(db, 'WHERE c.case_id = ?', r.id)
    const pm = one(db, `SELECT COUNT(DISTINCT m.id) n FROM matches m JOIN conversations c ON c.id IN (m.conversation_a, m.conversation_b) WHERE c.case_id = ? AND m.status = 'pending'`, r.id)!.n
    return { ...toCase(r), conversations: cs.length, findings: cs.reduce((n, c) => n + c.findingCount, 0), pendingMatches: pm, platforms: [...new Set(cs.map(c => c.account.platform))] }
  })
}
export function getCase(db: DB, id: number): CaseDetail {
  const r = one(db, 'SELECT * FROM cases WHERE id = ?', id)
  if (!r) throw new Refused('That case does not exist.', 404)
  return { case: toCase(r), conversations: summaries(db, 'WHERE c.case_id = ?', id), remarks: all(db, 'SELECT * FROM remarks WHERE case_id = ? ORDER BY id', id).map(x => ({ id: x.id, at: x.at, actor: x.actor, text: x.text }) as Remark), exports: all(db, 'SELECT * FROM exports WHERE case_id = ? ORDER BY id DESC', id).map(toExport) }
}
const toExport = (r: Row): ExportRecord => ({ id: r.id, caseId: r.case_id, at: r.at, actor: r.actor, kind: r.kind, name: r.name, sha256: r.sha256, bytes: r.bytes })
export function getExport(db: DB, id: number): ExportRecord {
  const r = one(db, 'SELECT * FROM exports WHERE id = ?', id)
  if (!r) throw new Refused('That file does not exist.', 404)
  return toExport(r)
}
export function addExport(db: DB, caseId: number, e: { kind: ExportKind; name: string; sha256: string; bytes: number; at: string }, actor: string): number {
  return tx(db, () => {
    const id = Number(run(db, 'INSERT INTO exports (case_id,at,actor,kind,name,sha256,bytes) VALUES (?,?,?,?,?,?,?)', caseId, e.at, actor, e.kind, e.name, e.sha256, e.bytes).lastInsertRowid)
    audit(db, actor, 'export.created', getCase(db, caseId).case.ref, { file: e.name, sha256: e.sha256 }, e.at)
    return id
  })
}
/** An investigator's own observations. They are added to, never changed. */
export function addRemark(db: DB, caseId: number, text: string, actor: string) {
  const c = getCase(db, caseId).case
  if (!text.trim()) throw new Refused('The remark is empty.', 400)
  tx(db, () => { const at = new Date().toISOString(); run(db, 'INSERT INTO remarks (case_id,at,actor,text) VALUES (?,?,?,?)', caseId, at, actor, text.trim()); audit(db, actor, 'remark.added', c.ref, { text: text.trim() }, at) })
}
export const agentLog = (db: DB, conversationId: number): { at: string; agent: string; messageId: number | null; result: Row }[] => all(db, 'SELECT * FROM agent_log WHERE conversation_id = ? ORDER BY id', conversationId).map(r => ({ at: r.at, agent: r.agent, messageId: r.message_id, result: JSON.parse(r.result) }))
/** Every log entry about one case: its chats, details, links and files. */
export function caseAudit(db: DB, caseId: number): AuditEntry[] {
  const { case: c, conversations } = getCase(db, caseId), ids = new Set(conversations.map(x => x.id)), names = new Set([c.ref, ...[...ids].map(i => `conversation ${i}`)])
  for (const f of all(db, 'SELECT id, conversation_id FROM findings')) if (ids.has(f.conversation_id)) names.add(`finding ${f.id}`)
  for (const m of all(db, 'SELECT id, conversation_a a, conversation_b b FROM matches')) if (ids.has(m.a) || ids.has(m.b)) names.add(`match ${m.id}`)
  return listAudit(db, 1e9).filter(e => names.has(e.target)).reverse()
}
function suggest(signals: Signal[]): FraudSuggestion[] {
  const by = Map.groupBy(signals, s => s.category)
  return [...by].map(([category, list]) => ({ category, share: list.length / signals.length, signals: list }))
    .sort((a, b) => Number(a.category === 'other') - Number(b.category === 'other') || b.share - a.share)
}
function contradictions(findings: Finding[]): Contradiction[] {
  return (['name', 'location', 'organisation'] as FindingKind[]).flatMap(kind => {
    const list = findings.filter(f => f.kind === kind && f.verification !== 'rejected')
    // "Nitin" and "Nitin Saxena" agree, so only values that do not contain each other count as different.
    return list.some((f, i) => list.slice(i + 1).some(g => !f.normalized.includes(g.normalized) && !g.normalized.includes(f.normalized))) ? [{ kind, findings: list }] : []
  })
}
export function getDetail(db: DB, id: number): ConversationDetail {
  getConversation(db, id)
  const findings = all(db, 'SELECT * FROM findings WHERE conversation_id = ? ORDER BY message_id, start', id).map(toFinding)
  const signals = all(db, 'SELECT * FROM signals WHERE conversation_id = ? ORDER BY message_id, start', id).map(toSignal)
  return {
    conversation: summaries(db, 'WHERE c.id = ?', id)[0],
    messages: all(db, 'SELECT * FROM messages WHERE conversation_id = ? ORDER BY seq', id).map(toMessage),
    findings, signals, suggestions: suggest(signals), contradictions: contradictions(findings), matches: listMatches(db, id),
    web: webSteps(db, id),
    ai: { writing: false, practising: false, browsing: false, blocked: null, ...aiState(db, id) },
  }
}
export function getAccount(db: DB, id: number): AccountProfile {
  const r = one(db, 'SELECT a.*, k.ref, k.title FROM accounts a JOIN cases k ON k.id = a.case_id WHERE a.id = ?', id)
  if (!r) throw new Refused('That account does not exist.', 404)
  const cs = summaries(db, 'WHERE c.account_id = ?', id)
  const rows = all(db, 'SELECT f.*, m.text, m.sent_at FROM findings f JOIN messages m ON m.id = f.message_id JOIN conversations c ON c.id = f.conversation_id WHERE c.account_id = ? ORDER BY m.sent_at, f.start', id)
  const findings = rows.map(x => ({ ...toFinding(x), quote: x.text as string, at: x.sent_at as string }))
  const signals = all(db, 'SELECT s.* FROM signals s JOIN conversations c ON c.id = s.conversation_id WHERE c.account_id = ? ORDER BY s.message_id', id).map(toSignal)
  const cons = contradictions(findings)
  const has = (k: FindingKind) => findings.some(f => f.kind === k && f.verification !== 'rejected')
  const openQuestions = [
    ...cons.map(c => `Which ${c.kind} is true? This account gave ${new Set(c.findings.map(f => f.normalized)).size} different answers.`),
    ...(!has('name') ? ['No name has been given.'] : []),
    ...(!has('phone') ? ['No phone number has been given.'] : []),
    ...(!has('upi') && !has('bank') && !has('wallet') ? ['No payment destination has been given.'] : []),
    ...(!has('location') ? ['No location has been claimed.'] : []),
  ]
  return { account: toAccount(r), caseRef: r.ref, caseTitle: r.title, conversations: cs, findings, suggestions: suggest(signals), contradictions: cons, matches: cs.flatMap(c => listMatches(db, c.id)), openQuestions }
}
export function overview(db: DB, model: Overview['model'], live: Connectors = new Map()): Overview {
  const conversations = summaries(db)
  const n = (s: string) => conversations.filter(c => c.status === s).length
  const matches = listMatches(db)
  const f = one(db, "SELECT COUNT(*) n, SUM(verification = 'pending') p FROM findings WHERE verification <> 'rejected'")!
  return {
    counts: { active: n('active'), awaiting: n('awaiting_approval'), paused: n('paused'), completed: n('completed'), pendingMatches: matches.filter(m => m.status === 'pending').length, findings: f.n, unverified: f.p ?? 0 },
    conversations, matches, connections: connections(live, p => provenLive(db, p), p => isOff(db, p === 'web' ? 'web' : 'live')),
    knots: all(db, "SELECT f.*, m.sent_at FROM findings f JOIN messages m ON m.id = f.message_id WHERE f.verification <> 'rejected' ORDER BY m.sent_at").map(r => ({ findingId: r.id, conversationId: r.conversation_id, kind: r.kind, normalized: r.normalized, value: r.corrected_value ?? r.value, at: r.sent_at })),
    model,
  }
}
