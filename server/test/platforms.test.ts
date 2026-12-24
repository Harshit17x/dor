import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import type { Platform } from '../../shared/types.ts'
import { openDb } from '../src/db.ts'
import * as s from '../src/store.ts'
import { createApp } from '../src/app.ts'
import type { Brain } from '../src/ai/local.ts'
import type { Connectors } from '../src/deliver.ts'
import { platforms, type Keys } from '../src/platforms.ts'
import { telegram } from '../src/telegram.ts'
import { x } from '../src/x.ts'
import { TESTER } from './tester.ts'

const brain: Brain = { ready: () => true, note: () => '', close() {}, ask: async p => p.system.startsWith('You write') ? 'Okay. How does it work?' : 'none' }
const settle = async () => { for (let i = 0; i < 30; i++) await new Promise(r => i % 5 ? setImmediate(r) : setTimeout(r, 1)) }
function world(platform: Platform, handle: string) {
  const db = openDb(':memory:'), live: Connectors = new Map(), app = createApp(db, brain, live, { as: TESTER })
  const c = s.createCase(db, { ref: 'P', title: 'P', category: 'loan', accounts: [{ platform, handle }], scope: { objective: 'x', maxReplies: 5, expiresAt: '2099-01-01T00:00:00Z', topics: [] }, isTest: false }, 't')
  const id = s.getCase(db, c).conversations[0].id
  s.control(db, id, 'approve', 't', undefined, true)
  return { db, live, app, id, texts: () => s.getDetail(db, id).messages.map(m => `${m.author}/${m.delivery}: ${m.text}`) }
}

/** Dor with a pretend Telegram on the other side. */
async function tg(handle = 'https://t.me/Helper_One', fail?: (n: number) => object | null) {
  const w = world('telegram', handle), sent: { chat_id: number; text: string }[] = [], asked: number[] = []
  let queue: object[] = [], n = 0
  const fetcher = (async (url: string, init: RequestInit) => {
    assert.ok(url.startsWith('https://api.telegram.org/botTG-SECRET/')); const b = JSON.parse(String(init.body)), m = url.split('/').at(-1)
    if (m === 'getMe') return Response.json({ ok: true, result: { username: 'dor_test_bot' } })
    if (m === 'getUpdates') { asked.push(b.offset); queue = queue.filter(u => (u as { update_id: number }).update_id >= b.offset); return Response.json({ ok: true, result: queue }) }
    const f = fail?.(++n); if (f) return Response.json(f, { status: 400 })
    sent.push(b); return Response.json({ ok: true, result: { message_id: 1000 + sent.length } })
  }) as unknown as typeof fetch
  const t = telegram(w.db, 'TG-SECRET', w.app.received, fetcher); w.live.set('telegram', t.connector); await t.check()
  let u = 10
  const say = async (m: object, from: object = { id: 77, username: 'helper_one' }, type = 'message', chat = 'private') => {
    queue.push({ update_id: u++, [type]: { message_id: u, date: 1_790_000_000 + u, from, chat: { id: (from as { id: number }).id, type: chat }, ...m } }); await t.poll(); await settle()
  }
  return { ...w, t, say, sent, asked }
}
test('Telegram: a message is saved, answered once, and confirmed to Telegram only afterwards', async () => {
  const w = await tg(); await w.say({ text: '/start' }); assert.deepEqual(w.texts(), ['suspect/received: /start'])
  await w.say({ text: 'Need a loan today?' })
  assert.deepEqual(w.texts().slice(1), ['suspect/received: Need a loan today?', 'ai/sent: Okay. How does it work?'])
  assert.deepEqual(w.sent.map(m => m.chat_id), [77]); await w.t.poll(); assert.deepEqual(w.asked, [0, 11, 12]); assert.equal(w.sent.length, 1)
  assert.equal(s.provenLive(w.db, 'telegram'), 'yes'); assert.equal(s.verifyRecords(w.db).ok, true)
})
test('Telegram: strangers, groups and bots are never saved or answered', async () => {
  const w = await tg()
  await w.say({ text: 'call +44 7700 900123' }, { id: 5, username: 'stranger' }); await w.say({ text: 'x' }, { id: 6 }); await w.say({ text: 'x' }, { id: 77, username: 'helper_one' }, 'message', 'group'); await w.say({ text: 'x' }, { id: 77, username: 'helper_one', is_bot: true })
  assert.deepEqual(w.texts(), []); assert.equal(w.sent.length, 0); assert.ok(!JSON.stringify(s.listAudit(w.db).map(a => a.detail)).match(/stranger|7700/))
})
test('Telegram: edits keep the original, and shared contacts and photos are noted', async () => {
  const w = await tg(); s.control(w.db, w.id, 'takeover', 't')
  await w.say({ message_id: 40, text: 'Pay ra@testupi' }); await w.say({ message_id: 40, edit_date: 1_790_000_900, text: 'Pay rb@testupi' }, undefined, 'edited_message')
  await w.say({ contact: { phone_number: '447700900142', first_name: 'Amit' } }); await w.say({ photo: [{}], caption: 'proof' })
  assert.deepEqual(w.texts(), ['suspect/received: Pay ra@testupi', 'suspect/received: [Edited an earlier message]\nPay rb@testupi', 'suspect/received: [Contact card: Amit, +447700900142]', 'suspect/received: proof\n[Sent: photo. Not downloaded]'])
  assert.deepEqual(s.getDetail(w.db, w.id).findings.map(f => f.normalized), ['ra@testupi', 'rb@testupi', '+447700900142'])
})
test('Telegram: a numeric id works for people without a username', async () => { const w = await tg('77'); await w.say({ text: 'Hello there' }, { id: 77 }); assert.equal(w.texts().length, 2) })
test('Telegram: a rate limit is respected, other failures are not retried, and the token stays secret', async () => {
  const a = await tg(undefined, n => n === 1 ? { ok: false, error_code: 429, description: 'Too Many Requests', parameters: { retry_after: 0 } } : null); await a.say({ text: 'Hello there' }); assert.equal(a.texts()[1], 'ai/sent: Okay. How does it work?')
  const b = await tg(undefined, () => ({ ok: false, error_code: 400, description: 'bad TG-SECRET' })); await b.say({ text: 'Hello there' })
  assert.match(b.texts()[1], /^ai\/failed/); assert.ok(!JSON.stringify(b.db.prepare('SELECT * FROM agent_log').all()).includes('TG-SECRET'))
  const c = telegram(b.db, 'TG-SECRET', () => {}, (async () => { throw new Error('no route to bot TG-SECRET') }) as unknown as typeof fetch), r = await c.check()
  assert.equal(c.connector.live(), false); assert.ok(r.problem.includes('[token]') && !r.problem.includes('TG-SECRET'))
  // The real Telegram answers 404 to a token that was cut short while copying, and 401 to one that was replaced.
  for (const error_code of [401, 404]) { let n = 0; const d = telegram(b.db, 'TG-SECRET', () => {}, (async () => { n++; return Response.json({ ok: false, error_code, description: 'Not Found' }, { status: error_code }) }) as unknown as typeof fetch); d.start(); await new Promise(r => setTimeout(r, 30)); assert.deepEqual([(await d.check()).problem, n], ['The bot token is wrong or was replaced.', 2]); d.stop?.() }
})

test('Telegram: someone who wrote too early is answered as soon as their chat is approved', async () => {
  const w = await tg(), who = { id: 88, username: 'Too_Early' }
  await w.say({ text: 'Hello?' }, who); await w.say({ text: 'Anyone?' }, who); assert.equal(w.sent.length, 0)
  const c = s.createCase(w.db, { ref: 'Q', title: 'Q', category: 'loan', accounts: [{ platform: 'telegram', handle: '@too_early' }], scope: { objective: 'x', maxReplies: 5, expiresAt: '2099-01-01T00:00:00Z', topics: [] }, isTest: false }, 't')
  await w.say({ text: 'Still nobody?' }, who); assert.equal(w.sent.length, 0)
  s.control(w.db, s.getCase(w.db, c).conversations[0].id, 'approve', 't', undefined, true); await w.say({ text: 'Need a loan?' }, who)
  assert.deepEqual(w.sent.map(m => m.chat_id), [88])
})

const KEYS: Keys = { WHATSAPP_ACCESS_TOKEN: 'wt', WHATSAPP_PHONE_NUMBER_ID: '321', WHATSAPP_VERIFY_TOKEN: 'v', WHATSAPP_APP_SECRET: 'sh', MESSENGER_PAGE_TOKEN: 'mt', MESSENGER_PAGE_ID: '654', MESSENGER_VERIFY_TOKEN: 'v', MESSENGER_APP_SECRET: 'sh' }
async function meta(platform: 'whatsapp' | 'messenger', handle: string) {
  const w = world(platform, handle), sent: any[] = []
  const fetcher = (async (url: string, init: RequestInit) => {
    const path = url.replace('https://graph.facebook.com/v27.0', '')
    if (init.method === 'POST') { sent.push(JSON.parse(String(init.body))); return Response.json(platform === 'whatsapp' ? { messages: [{ id: 'wamid.' + sent.length }] } : { message_id: 'm.' + sent.length }) }
    return Response.json(path.startsWith('/321') ? { display_phone_number: '+44 7700 900000' } : path.startsWith('/654') ? { name: 'Dor Test' } : { first_name: 'Test', last_name: 'Helper' })
  }) as unknown as typeof fetch
  const p = platforms(w.db, w.live, w.app.received, () => {}, fetcher); p.open(platform, KEYS); await settle()
  const post = async (body: object, secret = 'sh') => { const raw = JSON.stringify(body), r = await p.door.request('/webhooks/' + platform, { method: 'POST', body: raw, headers: { 'x-hub-signature-256': 'sha256=' + createHmac('sha256', secret).update(raw).digest('hex') } }); await settle(); return r.status }
  return { ...w, p, sent, post }
}
test('WhatsApp: a signed message is matched by number, answered, and a late failure is logged', async () => {
  const w = await meta('whatsapp', '+44 7700 900187'), at = String(Math.floor(Date.now() / 1000))
  const body = (v: object) => ({ object: 'whatsapp_business_account', entry: [{ changes: [{ value: { metadata: { phone_number_id: '321' }, ...v } }] }] })
  const hello = body({ messages: [{ from: '447700900187', id: 'wamid.in', timestamp: at, type: 'text', text: { body: 'Task pending' } }] })
  assert.equal(await w.post(hello, 'wrong'), 403); assert.deepEqual(w.texts(), [])
  assert.equal(await w.post(hello), 200); await w.post(hello)
  assert.deepEqual(w.texts(), ['suspect/received: Task pending', 'ai/sent: Okay. How does it work?']); assert.equal(w.sent[0].to, '+447700900187'); assert.equal(w.sent[0].messaging_product, 'whatsapp')
  await w.post(body({ statuses: [{ id: 'wamid.1', status: 'failed' }] })); assert.equal(s.listAudit(w.db)[0].action, 'message.undelivered')
})
test('Messenger: a page message is matched by the listed name and answered', async () => {
  const w = await meta('messenger', 'Test Helper')
  assert.equal(await w.post({ object: 'page', entry: [{ id: '654', messaging: [{ sender: { id: '88' }, recipient: { id: '654' }, timestamp: Date.now(), message: { mid: 'in', text: 'Loan approved' } }] }] }), 200)
  assert.deepEqual(w.texts(), ['suspect/received: Loan approved', 'ai/sent: Okay. How does it work?']); assert.deepEqual(w.sent[0], { recipient: { id: '88' }, messaging_type: 'RESPONSE', message: { text: 'Okay. How does it work?' } })
  assert.equal((await w.p.door.request('/webhooks/x')).status, 404); assert.equal((await w.p.door.request('/api/cases')).status, 404)
})
test('X: messages are read oldest first, ours are skipped, and a reply goes to the sender', async () => {
  const w = world('x', 'https://x.com/Helper_One'), sent: [string, object][] = []
  const fetcher = (async (url: string, init: RequestInit) => {
    if (init.method === 'POST') { sent.push([url, JSON.parse(String(init.body))]); return Response.json({ data: { dm_event_id: 'o' + sent.length } }) }
    if (url.endsWith('/users/me')) return Response.json({ data: { id: '1', username: 'dor' } })
    return Response.json({ data: [{ id: 'c', sender_id: '1', text: 'ours' }, { id: 'b', sender_id: '9', text: 'second', created_at: '2026-12-20T10:01:00Z' }, { id: 'a', sender_id: '9', text: 'first', created_at: '2026-12-20T10:00:00Z' }], includes: { users: [{ id: '9', username: 'helper_one' }] } })
  }) as unknown as typeof fetch
  const l = x(w.db, 'xt', w.app.received, fetcher); w.live.set('x', l.connector); await l.check(); await l.poll(); await settle(); await l.poll(); await settle()
  assert.deepEqual(w.texts(), ['suspect/received: first', 'suspect/received: second', 'ai/sent: Okay. How does it work?']); assert.equal(sent.length, 1); assert.ok(sent[0][0].endsWith('/dm_conversations/with/9/messages'))
})
test('a platform opens only with all its keys', () => {
  const w = world('telegram', '@x'), p = platforms(w.db, w.live, () => {}, () => {}, (async () => Response.json({})) as unknown as typeof fetch)
  p.open('telegram', { TELEGRAM_BOT_TOKEN: ' ' }); p.open('whatsapp', { WHATSAPP_ACCESS_TOKEN: 'only one' }); assert.equal(w.live.size, 0)
})
