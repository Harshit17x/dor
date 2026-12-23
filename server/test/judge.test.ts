import { test } from 'node:test'
import assert from 'node:assert/strict'
import { judge, type Card } from '../../training/judge.ts'
import type { ConversationDetail } from '../../shared/types.ts'

test('the blind test separates found, missed and never said', () => {
  const card: Card = { conversation: 1, type: 'loan', secret: { name: 'Vikas Rao', location: 'Surat', upi: 'fast@testupi', phone: '+44 7700 900123', url: '' } }
  const d = { messages: [{ author: 'suspect', text: 'Vikas here, call 07700900123, I sit in Surat' }, { author: 'ai', text: 'fast@testupi?' }], findings: [{ kind: 'name', value: 'Vikas' }, { kind: 'phone', value: '+44 7700 900123' }], ai: { type: 'task' } } as unknown as ConversationDetail
  assert.deepEqual(judge(card, d), { found: ['name', 'phone'], missed: ['location'], unsaid: ['upi'], typeRight: false })
})
