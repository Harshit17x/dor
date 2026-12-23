// Compares what Dor saved with what the volunteer wrote on the secret card.
import type { ConversationDetail, FraudCategory } from '../shared/types.ts'
type Key = 'name' | 'location' | 'upi' | 'phone' | 'url'
export interface Card { conversation: number; type: FraudCategory; secret: Record<Key, string> }
const plain = (k: Key, v: string) => { const s = v.toLowerCase().trim(); return k === 'phone' ? s.replace(/\D/g, '').slice(-10) : k === 'url' ? s.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') : s }
/** Found: saved by Dor. Missed: the volunteer said it but Dor did not save it. Unsaid: Dor never got it out of them. */
export function judge(card: Card, d: Pick<ConversationDetail, 'messages' | 'findings' | 'ai'>) {
  const out = { found: [] as Key[], missed: [] as Key[], unsaid: [] as Key[], typeRight: d.ai.type === card.type }
  const said = d.messages.filter(m => m.author === 'suspect').map(m => m.text)
  for (const k of Object.keys(card.secret) as Key[]) {
    const want = plain(k, card.secret[k]); if (!want) continue
    const has = (v: string) => { const g = plain(k, v); return !!g && (g === want || (k === 'name' && want.split(' ')[0] === g)) }
    const spoken = said.some(t => k === 'phone' ? t.replace(/\D/g, '').includes(want) : t.toLowerCase().includes(k === 'name' ? want.split(' ')[0] : want))
    out[d.findings.some(f => f.kind === k && has(f.value)) ? 'found' : spoken ? 'missed' : 'unsaid'].push(k)
  }
  return out
}
