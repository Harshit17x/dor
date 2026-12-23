import { test } from 'node:test'
import assert from 'node:assert/strict'
import { serve } from '@hono/node-server'
import { bridge } from '../src/ai/bridge.ts'
import { remoteBrain, type Brain } from '../src/ai/local.ts'

test('a container can use the model with the shared password, and nobody can without it', async () => {
  const brain: Brain = { ready: () => true, note: () => '', close() {}, ask: async (p, t) => { if (t === 9) throw new Error('Too hot.'); return `said ${JSON.stringify(p)}` } }
  assert.throws(() => bridge(brain, 'short')); const key = 'x'.repeat(24), s = serve({ fetch: bridge(brain, key).fetch, port: 8795, hostname: '127.0.0.1' })
  try {
    const good = remoteBrain('http://127.0.0.1:8795', key), bad = remoteBrain('http://127.0.0.1:8795', 'y'.repeat(24)); await new Promise(r => setTimeout(r, 250))
    assert.equal(good.ready(), true); assert.equal(bad.ready(), false)
    assert.equal(await good.ask({ a: 1 } as never), 'said {"a":1}'); await assert.rejects(good.ask({} as never, 9), /Too hot/); await assert.rejects(bad.ask({} as never), /Not allowed/)
    good.close(); bad.close()
  } finally { s.close() }
})
