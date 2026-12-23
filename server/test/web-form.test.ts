process.env.SHOP_PORT = '8794' // Each file has its own shops, so all can run at once.
import { test } from 'node:test'
import assert from 'node:assert/strict'
const { app, skip, world } = await import('./shop-world.ts')

test('the same agent fills in an enquiry form and follows the answer page', { skip }, async () => {
  app.setLayout(1); const w = world('/trendyhaat/'); await w.web.visit(w.id); assert.ok(w.steps().some(x => x.startsWith('found: Found an enquiry form')), w.steps().join('\n'))
  assert.equal(await w.ask('Where should I send the payment?'), 'suspect/received: Payment only on UPI: rk.trade@testupi. After payment write your order number here.')
  app.setLayout(2)
  assert.equal(await w.ask('What is your name?'), 'suspect/received: This is Amit Verma from Trendy Haat Store.')
})
test('the enquiry form is found again when it moves, changes language and asks for a choice', { skip }, async () => {
  app.setLayout(2); const w = world('/trendyhaat/'); await w.web.visit(w.id)
  assert.equal(await w.ask('Is there a phone number I can call?'), 'suspect/received: Our manager is on +44 7700 900142.', w.steps().join('\n'))
})
