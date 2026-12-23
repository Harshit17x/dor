process.env.SHOP_PORT = '8797' // Each file has its own shops, so all can run at once.
import { test } from 'node:test'
import assert from 'node:assert/strict'
const { app, skip, world } = await import('./shop-world.ts')
const { isPrivate } = await import('../src/browser.ts'), { fresh, inside, siteOf } = await import('../src/web.ts'), { SHOPS } = await import('../src/shops.ts')

test('it stops at a CAPTCHA and at a login, and says so', { skip }, async () => {
  const a = world('/guarded/'), b = world('/members/'); await a.web.visit(a.id); await b.web.visit(b.id)
  assert.match(a.steps().at(-1)!, /^stopped: The page asks for a CAPTCHA/); assert.match(b.steps().at(-1)!, /^stopped: The page needs a login/)
  assert.equal(a.heard.length + b.heard.length, 0); assert.deepEqual([...a.texts(), ...b.texts()], [])
})
test('only the approved website can be opened', () => {
  for (const h of ['localhost', '127.0.0.1', '10.1.2.3', '192.168.1.1', '169.254.169.254', '172.20.0.1', '[::1]', 'printer', 'nas.local', 'fd00::1']) assert.equal(isPrivate(h), true, h)
  for (const h of ['example.com', '8.8.8.8', '172.40.0.1']) assert.equal(isPrivate(h), false, h)
  for (const a of ['http://127.0.0.1:8787/', 'http://localhost/', 'file:///etc/passwd', 'http://user:pw@example.com', 'http://192.168.0.1']) assert.throws(() => siteOf(a), a)
  const site = siteOf('shop.example.com'); assert.equal(site.href, 'https://shop.example.com/')
  assert.ok(inside(new URL('https://shop.example.com/contact'), site) && inside(new URL('https://help.shop.example.com/'), site)); assert.ok(!inside(new URL('https://evil.com/shop.example.com'), site) && !inside(new URL('https://notshop.example.com'), site))
  assert.ok(!inside(new URL(SHOPS + '/trendyhaat/'), siteOf(SHOPS + '/stepkart/')))
})
test('an answer is told apart from labels, clocks, buttons and our own words', () => {
  assert.deepEqual(fresh(['Shop', 'Seller', 'Hi'], ['Shop', 'Seller', 'Hi', 'Where do I pay?', '10:42', 'Seller', 'Pay on ra@testupi', 'Send', 'typing...'], ['Where do I pay?'], ['Send']), ['Pay on ra@testupi'])
})
test('a form inside a frame from another address is read and used too', { skip }, async () => {
  const { openBrowser } = await import('../src/browser.ts'), { findBox } = await import('../src/web.ts'), { serve } = await import('@hono/node-server')
  app.setLayout(1); const page = `<!doctype html><title>Outer</title><h1>Outer shop</h1><iframe width=900 height=700 src="${SHOPS.replace('127.0.0.1', 'localhost')}/trendyhaat/contact"></iframe>`
  const outer = serve({ fetch: () => new Response(page, { headers: { 'content-type': 'text/html' } }), port: 8796, hostname: '127.0.0.1' }), b = await openBrowser()
  try {
    const t = await b.tab(() => true); await t.goto('http://127.0.0.1:8796/'); const s = await t.look(), box = findBox(s)!
    assert.ok(s.lines.includes('Outer shop')); assert.equal(box.write.name, 'Your enquiry')
    for (const e of box.others) await t.fill(e, /mail/i.test(e.name) ? 'a@b.example' : 'Dor Test')
    await t.fill(box.write, 'Where do you send from?'); await t.click(box.send!); await t.settle()
    assert.ok((await t.lines()).includes('Where do you send from?'))
    const shut = await b.tab((u, main) => main); await shut.goto('http://127.0.0.1:8796/'); assert.ok(!(await shut.lines()).includes('Contact us'), 'a page must not reach addresses inside this computer')
  } finally { b.close(); outer.close() }
})
