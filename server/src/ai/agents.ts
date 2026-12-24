// Four agents take turns on each new message and pass results through one shared log (the agent_log table):
// reading (claims and kind of fraud), matching (other chats), replying, and reporting (a plain summary).
import type { FraudCategory } from '../../../shared/types.ts'
import type { DB } from '../db.ts'
import { deliver, platformBlock, type Connectors } from '../deliver.ts'
import * as store from '../store.ts'
import { CLUMSY, guard } from './guard.ts'
import type { Brain } from './local.ts'
import { allowed, claimsPrompt, declined, language, missing, plan, readClaims, readReply, readType, replyPrompt, sentences, step, typePrompt, type Claim, type Fact, type Turn } from './prompt.ts'
import { standard } from './standard.ts'
import { makeSuspect } from './suspect.ts'

const TRIES = 4
const turnsOf = (db: DB, id: number): Turn[] => store.getDetail(db, id).messages.filter(m => m.delivery !== 'failed' && !store.fromPage(m.text)).map(m => ({ who: m.author === 'suspect' ? 'them' : 'you', text: m.text }))

/** Why the AI may not send in this chat right now, or null if it may. Checked before writing and again before sending. */
export function mayReply(db: DB, id: number, live: Connectors = new Map(), now = Date.now()): string | null {
  const c = store.getDetail(db, id).conversation
  if (c.status !== 'active') return 'The chat is not running.'
  if (c.control !== 'ai') return 'An investigator is replying.'
  if (Date.parse(c.scope.expiresAt) < now) return 'The approval period has ended.'
  if (c.repliesUsed >= c.scope.maxReplies) return 'The reply limit has been reached.'
  if (c.lastMessage?.author !== 'suspect') return 'There is nothing to answer.'
  return platformBlock(db, id, live, now)
}

export function createAgents(db: DB, brain: Brain, changed: () => void, live: Connectors = new Map()) {
  const busy = new Set<number>(), again = new Set<number>(), practising = new Set<number>()

  /** If the model stops while answering, it is started again and asked once more. Nothing has been sent at that point. */
  const ask = (...a: Parameters<Brain['ask']>) => brain.ask(...a).catch(async () => { await new Promise(r => setTimeout(r, 300)); return brain.ask(...a) })
  async function read(id: number, messageId: number, text: string) {
    const claims: Claim[] = []
    for (const p of store.fromPage(text) ? [{ text, at: 0 }] : sentences(text)) for (const c of readClaims(await ask(claimsPrompt(p.text)), p.text)) claims.push({ ...c, start: c.start + p.at, end: c.end + p.at })
    store.addClaims(db, id, messageId, claims)
    store.logAgent(db, id, 'reading', messageId, { claims: claims.length })
    const type = readType(await ask(typePrompt(turnsOf(db, id))))
    if (type) store.logAgent(db, id, 'fraud type', messageId, { type })
    const d = store.getDetail(db, id)
    store.logAgent(db, id, 'matching', messageId, { matches: d.matches.filter(m => m.status !== 'rejected').length })
  }

  async function reply(id: number, messageId: number) {
    const stop = mayReply(db, id, live)
    if (stop) return store.logAgent(db, id, 'reply', messageId, { skipped: stop })
    const d = store.getDetail(db, id), turns = turnsOf(db, id), topics = allowed(d.conversation.scope), lang = language(turns)
    const facts: Fact[] = d.findings.filter(f => f.verification !== 'rejected').map(f => ({ kind: f.kind, value: f.correctedValue ?? f.value }))
    if (d.conversation.account.platform === 'web') facts.push({ kind: 'url', value: d.conversation.account.handle }) // Asking a website for its website would be odd.
    const theirs = d.messages.filter(m => m.author === 'suspect').map(m => m.text), ours = turns.filter(t => t.who === 'you').map(t => t.text)
    let next = plan(facts, topics, turns); const known = store.getCase(db, d.conversation.caseId).case.category
    const category = known === 'other' ? d.ai.type ?? known : known // No type on the case: use what the AI read.
    const prompt = replyPrompt({ plan: next, category, turns, lang }), held: { text: string; why: string[] }[] = []
    const check = (text: string, p = next) => guard({ reply: text, lang, topics, theirs, ours, plan: p })
    let text: string | null = null, standardWording = false
    // A website says nothing until it is written to, so there is no message for the model to answer yet.
    if (!turns.length) { const t = 'Hello, I saw your products. How does ordering work?'; if (!check(t).length) { text = t; standardWording = true } }
    for (let i = 0; i < TRIES && text === null; i++) {
      // The first try is the model's best answer; later tries vary it.
      const t = readReply(await ask(prompt, i ? .5 + i * .15 : 0)), why = check(t)
      if (why.length) held.push({ text: t, why }); else text = t
    }
    // Clumsy tries fall back to a fixed sentence. If any try was unsafe, an investigator should look instead.
    if (text === null && held.every(h => h.why.every(w => CLUMSY.has(w)))) {
      // The same step in fixed words, or else the next open question, or else a polite end. A chat must not fall silent over wording.
      const no = declined(turns), others = missing(facts, topics).filter(t => t !== next.topic && !no.has(t)).map(t => ({ ...next, action: 'ask' as const, topic: t }))
      for (const p of [next, ...others, { ...next, action: 'end' as const, topic: null }]) { text = standard(p, lang).find(t => !check(t, p).length) ?? null; if (text !== null) { next = p; standardWording = true; break } }
    }
    if (text !== null) {
      // The investigator may have paused, taken over or received a new message while the model was writing.
      const now = store.getDetail(db, id), late = mayReply(db, id, live)
      if (late || now.messages.at(-1)?.id !== messageId) return store.logAgent(db, id, 'reply', messageId, { skipped: late ?? 'A newer message arrived.' })
      const sent = await deliver(db, id, 'ai', text, live)
      store.logAgent(db, id, 'reply', messageId, { step: step(next), end: next.action === 'end', sent, held: held.length, standardWording, unknown: missing(facts, topics) })
      if (next.action === 'end') store.control(db, id, 'pause', 'ai')
      return
    }
    store.holdReply(db, id, messageId, held)
  }

  async function handle(id: number) {
    if (!brain.ready()) return
    if (busy.has(id)) { again.add(id); return }
    busy.add(id); changed()
    let messageId = 0
    try {
      const m = store.getDetail(db, id).messages.at(-1)
      if (m?.author !== 'suspect') return
      messageId = m.id
      await read(id, m.id, m.text); changed()
      await reply(id, m.id)
      store.logAgent(db, id, 'report', m.id, { summary: summary(db, id) })
    } catch (e) {
      console.error(e)
      store.logAgent(db, id, 'problem', messageId || null, { error: (e as Error).message })
    } finally {
      busy.delete(id); changed()
      if (again.delete(id)) void handle(id)
    }
  }

  /** Plays the simulated scammer against the AI. Test chats only. */
  async function practice(id: number, turns = 10, seed = id * 7 + Date.now() % 1000, gap = 0, final = false) {
    const c = store.getConversation(db, id)
    if (!c.simulated) throw new store.Refused('Practice only runs in test chats.')
    if (c.status !== 'active' || c.control !== 'ai') throw new store.Refused('Turn on "Chat running" and "AI replies" first.')
    if (!brain.ready()) throw new store.Refused(brain.note())
    if (practising.has(id)) throw new store.Refused('A practice chat is already running.')
    practising.add(id)
    const s = makeSuspect(store.getCase(db, c.caseId).case.category, seed, final)
    try {
      for (let i = 0; i < turns; i++) {
        const now = store.getDetail(db, id).conversation
        if (now.status !== 'active' || now.control !== 'ai' || !practising.has(id) || (i > 0 && now.lastMessage?.author !== 'ai')) break
        store.recordMessage(db, id, { author: 'suspect', text: s.next(turnsOf(db, id)), delivery: 'received' }); changed()
        await handle(id)
        await new Promise(r => setTimeout(r, gap))
      }
    } finally { practising.delete(id); changed() }
  }
  return { handle, practice, stopPractice: (id: number) => practising.delete(id), state: (id: number) => ({ writing: busy.has(id), practising: practising.has(id) }) }
}
export type Agents = ReturnType<typeof createAgents>

const TYPE_NAME: Record<FraudCategory, string> = { investment: 'an investment scam', employment: 'a job scam', task: 'a paid-task scam', ecommerce: 'a fake shop', customer_care: 'a fake support desk', loan: 'a loan scam', other: 'no clear kind of fraud' }
/** Built from saved findings only, never written by the model, so it cannot say anything that is not on record. */
export function summary(db: DB, id: number): string {
  const d = store.getDetail(db, id), live = d.findings.filter(f => f.verification !== 'rejected')
  const list = (...kinds: string[]) => [...new Map(live.filter(f => kinds.includes(f.kind)).map(f => f.correctedValue ?? f.value).reverse().map(v => [v.toLowerCase(), v])).values()].reverse().join(', ')
  const type = store.modelType(db, id), names = list('name'), org = list('organisation'), pay = list('upi', 'bank', 'wallet'), reach = list('phone', 'email', 'handle', 'url'), place = list('location')
  const s = [
    type && type !== 'other' ? `This looks like ${TYPE_NAME[type]}.` : '',
    names ? `They call themselves ${names}${org ? `, from ${org}` : ''}.` : org ? `They say they are from ${org}.` : '',
    pay && `They ask for money at ${pay}.`, reach && `They can be reached at ${reach}.`, place && `They mention ${place}.`,
    d.contradictions.length ? `They gave different answers for ${d.contradictions.map(c => c.kind).join(' and ')}.` : '',
    [...missing([...live.map(f => ({ kind: f.kind, value: f.value })), ...(d.conversation.account.platform === 'web' ? [{ kind: 'url' as const, value: '' }] : [])], allowed(d.conversation.scope))].length ? '' : 'Everything on the list has been answered.',
  ].filter(Boolean)
  return s.join(' ') || 'Nothing useful has been given yet.'
}
