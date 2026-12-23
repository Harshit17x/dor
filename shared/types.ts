export type Platform = 'telegram' | 'instagram' | 'whatsapp' | 'messenger' | 'x' | 'web'
export type ConversationStatus = 'awaiting_approval' | 'active' | 'paused' | 'completed' | 'failed'
export type Verification = 'pending' | 'accepted' | 'rejected'
export type Basis = 'observed' | 'claim' | 'inference'
export type FindingKind =
  | 'name' | 'phone' | 'email' | 'handle' | 'upi' | 'bank' | 'ifsc' | 'wallet'
  | 'url' | 'location' | 'organisation' | 'amount'
export type FraudCategory =
  | 'investment' | 'employment' | 'task' | 'ecommerce' | 'customer_care' | 'loan' | 'other'

export interface Scope { objective: string; maxReplies: number; expiresAt: string; topics: string[] }

export interface Case {
  id: number; ref: string; title: string; category: FraudCategory; background: string
  priorRefs: string; createdAt: string; isTest: boolean
}
export interface CaseSummary extends Case { conversations: number; findings: number; pendingMatches: number; platforms: Platform[] }

export interface Account { id: number; caseId: number; platform: Platform; handle: string; displayName: string }

export interface Conversation {
  id: number; caseId: number; accountId: number; status: ConversationStatus
  control: 'ai' | 'investigator'; scope: Scope; simulated: boolean; createdAt: string
}
export interface ConversationSummary extends Conversation {
  caseRef: string; caseTitle: string; account: Account
  messageCount: number; findingCount: number; repliesUsed: number
  /** The guard refused the AI's reply to the last message, so an investigator is needed. */
  held: boolean
  lastMessage: { text: string; at: string; author: Author } | null
}
export type Author = 'suspect' | 'ai' | 'investigator'
export interface Message {
  id: number; conversationId: number; seq: number; author: Author; text: string
  platformMessageId: string | null; sentAt: string; delivery: 'received' | 'sent' | 'simulated' | 'failed'
  prevHash: string; hash: string
}
export interface Finding {
  id: number; conversationId: number; messageId: number; kind: FindingKind; value: string
  normalized: string; start: number; end: number; basis: Basis; method: 'rule' | 'model' | 'investigator'
  verification: Verification; correctedValue: string | null; note: string | null
}
export interface Signal {
  id: number; conversationId: number; messageId: number; category: FraudCategory; label: string
  start: number; end: number
}
export interface MatchSide { conversationId: number; findingId: number; messageId: number; account: Account; caseRef: string; quote: string; start: number; end: number; at: string }
export interface Match {
  id: number; kind: FindingKind; value: string; strength: 'exact' | 'similar'; reason: string
  status: Verification; note: string | null; a: MatchSide; b: MatchSide
}
export interface Contradiction { kind: FindingKind; findings: Finding[] }
export interface FraudSuggestion { category: FraudCategory; share: number; signals: Signal[] }

export interface ConversationDetail {
  conversation: ConversationSummary; messages: Message[]; findings: Finding[]
  signals: Signal[]; suggestions: FraudSuggestion[]; contradictions: Contradiction[]; matches: Match[]
  ai: AiState; web: WebStep[]
}
/** One thing the controlled browser did on an approved website. `photo` is the SHA-256 of its screenshot. */
export interface WebStep { id: number; at: string; action: 'opened' | 'found' | 'wrote' | 'answered' | 'stopped' | 'closed'; url: string; detail: string; photo: string | null }
/** What the agents are doing in one chat, and what they last concluded. */
export interface AiState {
  writing: boolean; practising: boolean; browsing: boolean; held: string[]; problem: string | null
  type: FraudCategory | null; summary: string | null
  /** The AI said goodbye and paused the chat: it has what it needs, or asked three times. */
  finished: boolean
  /** On a live platform: why nothing can be sent right now. */
  blocked: string | null
}
/** A viewer only reads. An investigator also works on cases. An admin also manages people, keys and outside connections. */
export type Role = 'admin' | 'investigator' | 'viewer'
export interface User { id: number; name: string; role: Role; /** Still using the password an admin chose. */ temp: boolean; off: boolean; at: string }
export interface Me { user: User | null; /** Nobody has been added yet. */ setup: boolean; needsCode: boolean }
export interface Outside { live: boolean; web: boolean; problem: string; platforms: { platform: Platform; from: 'saved' | 'env' | null; keys: { name: string; set: boolean; optional: boolean }[] }[] }
export interface Remark { id: number; at: string; actor: string; text: string }
export type ExportKind = 'bundle' | 'pdf' | 'xlsx' | 'csv'
export interface ExportRecord { id: number; caseId: number; at: string; actor: string; kind: ExportKind; name: string; sha256: string; bytes: number }
export interface CaseDetail { case: Case; conversations: ConversationSummary[]; remarks: Remark[]; exports: ExportRecord[] }
export interface Connection {
  platform: Platform; name: string; status: 'connected' | 'restricted' | 'pending' | 'error'
  summary: string; canStart: boolean; functions: { name: string; state: 'ready' | 'built' | 'planned' | 'not_supported' }[]; needs: string[]
}
export interface AuditEntry { id: number; at: string; actor: string; action: string; target: string; detail: Record<string, unknown>; prevHash: string; hash: string }
export interface LoomKnot { findingId: number; conversationId: number; kind: FindingKind; normalized: string; value: string; at: string }
export interface Overview {
  counts: { active: number; awaiting: number; paused: number; completed: number; pendingMatches: number; findings: number; unverified: number }
  conversations: ConversationSummary[]; knots: LoomKnot[]; matches: Match[]; connections: Connection[]; model: { ready: boolean; note: string }
}
export interface AccountProfile {
  account: Account; caseRef: string; caseTitle: string; conversations: ConversationSummary[]
  findings: (Finding & { quote: string; at: string })[]; suggestions: FraudSuggestion[]
  contradictions: Contradiction[]; matches: Match[]; openQuestions: string[]
}
