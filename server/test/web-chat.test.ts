process.env.SHOP_PORT = '8793' // Each file has its own shops, so both can run at once.
import { test } from 'node:test'
import assert from 'node:assert/strict'
const { app, skip, until, world } = await import('./shop-world.ts')
const s = await import('../src/store.ts')

test('one agent talks to a chat box, and still does after the layout changes in the middle', { skip }, async () => {
  app.setLayout(1); const w = world('/stepkart/'); await w.web.visit(w.id)
  assert.equal(w.heard.length, 1, w.steps().join('\n')); assert.equal(w.texts().at(-1), 'suspect/received: Hi dear! Clearance sale is live. How can we help?')
  assert.ok(w.texts().some(t => t.includes('[Web page: How to pay') && t.includes('stepkart@testupi')))
  assert.equal(await w.ask('Where should I send the payment?'), 'suspect/received: COD not available, advance payment only. Pay Rs 1,499 on stepkart@testupi and send the screenshot.')
  app.setLayout(2) // The open page keeps working, so the agent is also sent to the new one.
  w.web.close(w.id); await w.web.visit(w.id)
  assert.equal(await w.ask('Which city do you send from?'), 'suspect/received: Dispatch from Jaipur, 2 days delivery.')
  const d = s.getDetail(w.db, w.id); assert.ok(d.findings.some(f => f.normalized === 'stepkart@testupi')); assert.equal(s.verifyRecords(w.db).ok, true)
  assert.ok(w.steps().some(x => x.includes('"Type your message"')) && w.steps().some(x => x.includes('"Ask the seller"')), w.steps().join('\n'))
})
test('a paused chat stops the browser, and nothing more is sent', { skip }, async () => {
  app.setLayout(1); const w = world('/stepkart/'); await w.web.visit(w.id); s.control(w.db, w.id, 'pause', 't')
  await until(() => w.steps().at(-1) === 'closed: The chat is not running.'); await assert.rejects(w.web.visit(w.id))
})
