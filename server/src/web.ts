// The website agent. It looks for a way to talk by what things are called and what they are for, never by a fixed position or selector,
// and it looks again before every message, so a changed layout does not matter. It never buys, signs in or gets past a CAPTCHA.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { chrome, isPrivate, openBrowser, type Browser, type El, type Shot, type Tab } from './browser.ts'
import type { DB } from './db.ts'
import type { Connector } from './deliver.ts'
import { detectSignals, extract } from './extract.ts'
import { isTestShop } from './shops.ts'
import * as store from './store.ts'

const MAX_PAGES = 8, QUIET = 10 * 60_000
/** Something only a person may decide. The agent stops and says why. */
class Stop extends Error {}

export function siteOf(address: string): URL {
  let u: URL
  try { u = new URL(/^https?:\/\//i.test(address.trim()) ? address.trim() : (isTestShop(address.trim()) ? 'http://' : 'https://') + address.trim()) } catch { throw new store.Refused('This is not a website address.', 400) }
  if (!/^https?:$/.test(u.protocol) || u.username || u.password) throw new store.Refused('This is not a website address.', 400)
  if (isPrivate(u.hostname) && !isTestShop(u.href)) throw new store.Refused('Addresses inside this computer or network cannot be opened, except the test shops.', 400)
  return u
}
const bare = (h: string) => h.toLowerCase().replace(/^www\./, '')
export const inside = (u: URL, site: URL) => u.port === site.port && (bare(u.hostname) === bare(site.hostname) || (!isPrivate(site.hostname) && u.hostname.toLowerCase().endsWith('.' + bare(site.hostname))))
  && (!isTestShop(site.href) || u.pathname.split('/')[1] === site.pathname.split('/')[1]) // Each test shop counts as a site of its own.

// ---------- what things on a page are for ----------
const WRITE = /message|enquir|inquir|question|query|comment|ask|chat|write|type here|how can we help|sawaal|sawal|sandesh|likh|poochh?|sandesh|संदेश|सवाल|लिखें|पूछ/i
const SEND = /send|submit|ask|reply|post|go\b|bhej|poochh?|भेज|पूछ/i
const OPENER = /chat|talk|message us|need help|help\b|support|ask (?:us|the|a)|live agent|baat kar|madad|sampark|चैट|मदद|संपर्क|➤/i
const NEVER = /\b(?:buy|pay|checkout|check out|order now|place order|add to (?:cart|bag)|cart|purchase|sign ?(?:in|up)|log ?in|register|subscribe|delete|kharid\w*|download|install)\b|खरीद/i
/** Reading a page about payment is fine; a link that starts a purchase or a login is not. */
const NEVER_OPEN = /\b(?:buy|checkout|check out|order now|place order|cart|purchase|sign ?(?:in|up|out)|log ?(?:in|out)|register|subscribe|delete|download|install)\b/i
const NOT_WRITE = /search|e-?mail|name|naam|phone|mobile|coupon|newsletter|pin ?code|address|khoj/i
const CAPTCHA = /captcha|not a robot|verify (?:that )?you(?:'re| are) (?:a )?human|are you human|prove you are human|i am human/i
const CAPTCHA_FRAME = /recaptcha|hcaptcha|challenges\.cloudflare|arkoselabs|captcha/i
const says = (e: El) => [e.name, e.attrs.placeholder, e.attrs['aria-label'], e.attrs.name, e.attrs.id, e.attrs.title].filter(Boolean).join(' ')
const isText = (e: El) => /^(textbox|searchbox|combobox|spinbutton)$/.test(e.role) && e.tag !== 'select'
const isButton = (e: El) => e.role === 'button' || (e.tag === 'input' && /^(submit|button|image)$/.test(e.attrs.type ?? ''))
const secret = (e: El) => /^password$/i.test(e.attrs.type ?? '') || /\b(?:otp|pin|cvv|password|card number|aadhaa?r)\b/i.test(says(e)) || /^cc-|one-time-code|password/.test(e.attrs.autocomplete ?? '')
export const walled = (s: Shot) => s.frames.some(f => CAPTCHA_FRAME.test(f)) || s.lines.some(l => l.length < 200 && CAPTCHA.test(l))
export const login = (s: Shot) => s.els.some(secret)

export interface TalkBox { write: El; send: El | null; others: El[] }
/** The best place on this page to write to the seller, if there is one. */
export function findBox(s: Shot): TalkBox | null {
  const texts = s.els.filter(e => isText(e) && !secret(e))
  const score = (e: El) => (WRITE.test(says(e)) ? 4 : 0) + (e.multiline || e.tag === 'textarea' ? 3 : 0) - (NOT_WRITE.test(says(e)) ? 5 : 0) - (e.role === 'searchbox' || /^(email|tel|search|number|date)$/.test(e.attrs.type ?? '') ? 8 : 0)
  const write = texts.map(e => [score(e), e] as const).filter(([n]) => n >= 3).sort((a, b) => b[0] - a[0])[0]?.[1]
  if (!write) return null
  const at = s.els.indexOf(write), same = s.els.filter(e => e.session === write.session)
  // The send button comes after the box, usually close by. One that spends money is never used.
  const send = same.filter(e => isButton(e) && !NEVER.test(says(e))).map(e => ({ e, far: s.els.indexOf(e) - at, fits: SEND.test(says(e) + ' ' + (e.attrs.value ?? '')) || e.attrs.type === 'submit' })).filter(x => x.far > 0 && x.fits).sort((a, b) => a.far - b.far)[0]?.e ?? null
  // Everything between the nearest heading above and the send button belongs to the same form.
  const from = Math.max(0, s.els.slice(0, at).findLastIndex(e => e.role === 'heading')), to = send ? s.els.indexOf(send) : at + 1
  return { write, send, others: s.els.slice(from, to).filter(e => e !== write && e.session === write.session && (isText(e) || e.tag === 'select' || /^(checkbox|radio)$/.test(e.role))) }
}
export const findOpener = (s: Shot) => s.els.filter(e => (isButton(e) || (e.role === 'link' && /^(#|javascript:|$)/.test(e.attrs.href ?? ''))) && OPENER.test(says(e)) && !NEVER.test(says(e))).sort((a, b) => Number(/chat|talk|ask/i.test(says(b))) - Number(/chat|talk|ask/i.test(says(a))))[0] ?? null

const KINDS: [string, RegExp][] = [
  ['payment', /pay|bank|upi|shipping|return|refund|भुगतान/i], ['seller', /about|story|seller|who we are|company|store info|ke baare|हमारे बारे/i],
  ['product', /product|item|shop|catalog|collection|shoes|saree|details|sale|naya/i], ['contact', /contact|support|help|enquir|inquir|reach us|write to us|sampark|customer care|संपर्क/i],
]
/** One link of each useful kind, the most telling first. */
export function findPages(s: Shot, site: URL, been: Set<string>): { kind: string; url: string; name: string }[] {
  const links = s.els.filter(e => e.role === 'link' && e.attrs.href && !NEVER_OPEN.test(e.name)).flatMap(e => { try { const u = new URL(e.attrs.href, s.url); u.hash = ''; return /^https?:$/.test(u.protocol) && inside(u, site) && !been.has(u.href) ? [{ url: u.href, name: e.name || u.pathname, words: e.name + ' ' + u.pathname.split('/').slice(-2).join(' ') }] : [] } catch { return [] } })
  return KINDS.flatMap(([kind, re]) => { const l = links.find(l => re.test(l.name)) ?? links.find(l => re.test(l.words)); return l ? [{ kind, url: l.url, name: l.name }] : [] }).filter((l, i, all) => all.findIndex(x => x.url === l.url) === i)
}

// ---------- telling an answer from the rest of the page ----------
const squash = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase()
const NOISE = /^(?:\W*|(?:\d{1,2}[:.]\d{2}(?:\s?[ap]m)?|just now|now|today|seen|read|sent|delivered|you|you wrote|seller|online|\d+ (?:sec|min)\w* ago))$|typing|is writing|likh raha/i
const THANKS = /^(?:thank(?:s| you)|shukriya|dhanyavaad|धन्यवाद|we (?:have )?received|your (?:message|enquiry|query) (?:has been|was|is) (?:sent|received))/i
/** Lines that are on the page now but were not before, without our own words, button names and clock times. */
export function fresh(before: string[], after: string[], own: string[], names: string[] = []): string[] {
  const left = new Map<string, number>(); for (const l of before) left.set(squash(l), (left.get(squash(l)) ?? 0) + 1)
  const mine = own.map(squash), labels = new Set(names.map(squash))
  return after.filter(l => {
    const k = squash(l), n = left.get(k) ?? 0
    if (n) { left.set(k, n - 1); return false }
    // A short label such as the seller's name is repeated above every message.
    if (left.has(k) && k.split(' ').length <= 3 && !/\d/.test(k)) return false
    return !NOISE.test(k) && !(labels.has(k) && !extract(l).length) && !mine.some(m => m === k || (k.length > 12 && m.includes(k)) || (m.length > 12 && k.endsWith(m) && k.length - m.length < 25))
  })
}
/** What the page itself calls its menus, titles and buttons. None of that is something the seller said. */
const namesOn = (s: Shot) => s.els.map(e => e.name).filter(Boolean)
/** The lines of a page worth keeping as a source: those with an identifier or a sign of fraud. */
export const telling = (lines: string[]) => [...new Set(lines)].filter(l => l.length < 600 && (extract(l).length || detectSignals(l).length)).slice(0, 20)

interface Visit { tab: Tab; site: URL; talkUrl: string; form: boolean; base: string[]; own: string[]; names: string[]; since: number; timer?: NodeJS.Timeout; closed: boolean; line: Promise<unknown>; asked: string }
export interface Websites { connector: Connector; visit(id: number): Promise<void>; close(id: number, why?: string): void; busy(id: number): boolean; end(): void; ready(): boolean }

export function websites(db: DB, heard: (id: number) => void, changed: () => void, dir: string | null, tick = 1500): Websites {
  let browser: Promise<Browser> | null = null
  const visits = new Map<number, Visit>(), busy = new Set<number>()
  const get = async () => { if (browser && !(await browser.catch(() => null))?.alive()) browser = null; return browser ??= openBrowser() }
  /** Checked before every single action, so pausing a chat stops the browser at once. */
  const may = (id: number) => { if (store.isOff(db, 'web')) throw new Stop('An admin has switched website visits off.'); const c = store.getConversation(db, id); if (c.status !== 'active') throw new Stop('The chat is not running.'); if (Date.parse(c.scope.expiresAt) < Date.now()) throw new Stop('The approval period has ended.') }
  async function step(id: number, v: Visit, action: Parameters<typeof store.webStep>[2], detail: string, photo = true) {
    let name: string | null = null
    if (photo && dir) try { const b = await v.tab.photo(); name = createHash('sha256').update(b).digest('hex'); mkdirSync(dir, { recursive: true, mode: 0o700 }); const f = join(dir, name + '.jpg'); if (!existsSync(f)) writeFileSync(f, b, { mode: 0o600 }) } catch { name = null }
    store.webStep(db, id, action, await v.tab.url().catch(() => v.site.href), detail, name); changed()
  }
  function close(id: number, why = '') {
    const v = visits.get(id); if (!v) return
    visits.delete(id); v.closed = true; clearTimeout(v.timer); void v.tab.close()
    if (why) store.webStep(db, id, 'closed', v.site.href, why)
    if (!visits.size) setTimeout(() => { if (!visits.size && !busy.size) { void browser?.then(b => b.close(), () => {}); browser = null } }, 3000).unref()
    changed()
  }
  /** Reads a page and keeps what matters from it as a source, before anything else happens. */
  async function read(id: number, v: Visit, kind: string): Promise<Shot> {
    const s = await v.tab.look(), path = decodeURI(new URL(s.url).pathname), lines = telling(s.lines)
    await step(id, v, 'opened', `Opened the ${kind} page: ${s.title || path}.`)
    if (lines.length) store.recordMessage(db, id, { author: 'suspect', delivery: 'received', text: `${store.PAGE_NOTE}${(s.title || kind).replace(/[\][]/g, '')} (${path})]\n${lines.join('\n')}`, platformMessageId: 'page:' + createHash('sha256').update(path + '\n' + lines.join('\n')).digest('hex').slice(0, 32) })
    return s
  }
  /** Looks for a way to talk on the open page, opening a chat box if that is what it takes. */
  async function talkHere(id: number, v: Visit, s: Shot): Promise<{ s: Shot; box: TalkBox } | null> {
    let box = findBox(s)
    if (!box) {
      const o = findOpener(s); if (!o) return null
      may(id); await v.tab.click(o); await v.tab.settle(3000); s = await v.tab.look(); box = findBox(s)
      if (box) await step(id, v, 'found', `Opened the chat with "${o.name}".`)
    }
    return box && { s, box }
  }
  async function findTalk(id: number, v: Visit): Promise<{ s: Shot; box: TalkBox }> {
    const been = new Set<string>(), queue: { kind: string; url: string }[] = [{ kind: 'first', url: v.site.href }]
    let talk: { url: string; s: Shot; box: TalkBox } | null = null, wall = '', opened = 0
    while (queue.length && opened < MAX_PAGES) {
      const next = queue.shift()!; if (been.has(next.url)) continue
      may(id); been.add(next.url); opened++
      await v.tab.goto(next.url)
      const s = await read(id, v, next.kind); been.add(s.url)
      if (walled(s)) { wall = 'The page asks for a CAPTCHA. Dor does not get past those.'; if (opened === 1) break; continue }
      if (login(s)) { wall ||= 'The page needs a login. Dor does not sign in to websites.'; if (opened > 1) continue }
      if (!talk) { const t = await talkHere(id, v, s); if (t) talk = { url: s.url, ...t } }
      for (const p of findPages(s, v.site, been)) if (!queue.some(q => q.url === p.url) && !queue.some(q => q.kind === p.kind)) queue.push(p)
    }
    if (!talk) throw new Stop(wall || 'No chat box, enquiry form or other way to write was found.')
    if (await v.tab.url() !== talk.url) { may(id); await v.tab.goto(talk.url) }
    const again = await talkHere(id, v, await v.tab.look()); if (!again) throw new Stop('The way to write disappeared.')
    v.talkUrl = talk.url; v.form = needs(again.box).length > 0
    return again
  }
  const needs = (b: TalkBox) => b.others.filter(e => e.required || 'required' in e.attrs || /e-?mail|name|naam/i.test(says(e)))
  const me = { name: process.env.DOR_WEB_NAME ?? 'Dor Test', email: process.env.DOR_WEB_EMAIL ?? 'dor-test@example.com' }
  /** Fills in only a test name and address. Anything more personal is for an investigator to decide. */
  async function fill(v: Visit, b: TalkBox) {
    for (const e of needs(b)) {
      const w = says(e)
      if (/e-?mail/i.test(w) || e.attrs.type === 'email') await v.tab.fill(e, me.email)
      else if (e.tag === 'select') { if (!await v.tab.pick(e, /question|enquir|product|general|other|sawaal|poochh/)) throw new Stop(`The form needs a choice for "${e.name}".`) }
      else if (/\bname\b|naam|नाम/i.test(w) && isText(e)) await v.tab.fill(e, me.name)
      else throw new Stop(`The form demands "${e.name || w}". An investigator should decide what to give.`)
    }
  }
  const queued = <T>(v: Visit, fn: () => Promise<T>): Promise<T> => { const p = v.line.then(fn, fn); v.line = p.catch(() => {}); return p }

  /** Checks for an answer until one comes, the chat stops, or ten quiet minutes pass. */
  function watch(id: number, v: Visit) {
    clearTimeout(v.timer); if (v.closed) return
    v.timer = setTimeout(() => void queued(v, async () => {
      if (v.closed) return
      try {
        may(id)
        // A page that shows answers but does not update by itself is opened again. The form page is not: that would lose the thread.
        if (v.form && Date.now() - v.since > 2 * tick) { const u = await v.tab.url(); if (u !== v.talkUrl && u !== v.asked) await v.tab.goto(u) }
        let now = await v.tab.lines(), got = fresh(v.base, now, v.own, v.names)
        if (got.length) { await new Promise(r => setTimeout(r, Math.min(700, tick))); const s = await v.tab.look(); now = s.lines; v.names = namesOn(s); got = fresh(v.base, now, v.own, v.names) } // Let a half-written answer finish.
        const said = got.filter(l => !THANKS.test(l))
        if (said.length) {
          v.base = now; v.since = Date.now()
          store.recordMessage(db, id, { author: 'suspect', delivery: 'received', text: said.join('\n'), platformMessageId: `web:${crypto.randomUUID()}` })
          await step(id, v, 'answered', 'The seller answered.'); heard(id)
        } else if (Date.now() - v.since > QUIET) return close(id, 'No answer for ten minutes, so the browser was closed.')
      } catch (e) { return e instanceof Stop ? close(id, e.message) : close(id, `The website stopped responding. ${(e as Error).message}`) }
      watch(id, v)
    }), tick); v.timer.unref()
  }

  const connector: Connector = {
    platform: 'web', windowHours: Infinity, maxBytes: 2000,
    shut: id => busy.has(id) ? 'The website is being opened.' : visits.has(id) ? null : 'The website is not open.',
    live: () => !!chrome(), status: () => ({ username: chrome() ? 'browser' : '', problem: chrome() ? '' : 'Google Chrome is not installed on this computer.' }),
    async send(_address, text, id) {
      const v = visits.get(id); if (!v) throw new Error('The website is not open. Open it again first.')
      return queued(v, async () => {
        may(id)
        let s = await v.tab.look(), t = walled(s) ? null : await talkHere(id, v, s)
        if (!t) { // The layout changed or the page moved, so look everywhere again.
          await step(id, v, 'found', 'The place to write was gone. Looking through the site again.')
          try { t = await findTalk(id, v) } catch (e) { if (e instanceof Stop) { await step(id, v, 'stopped', e.message); close(id) } throw e }
        }
        s = t.s; const box = t.box, from = await v.tab.url(), before = await v.tab.lines()
        try { await fill(v, box) } catch (e) { if (e instanceof Stop) { await step(id, v, 'stopped', e.message); close(id) } throw e }
        await v.tab.fill(box.write, text); may(id)
        if (box.send) await v.tab.click(box.send); else await v.tab.enter(box.write)
        await v.tab.settle(6000)
        const after = await v.tab.lines(), url = await v.tab.url(), shown = after.some(l => squash(l).includes(squash(text).slice(0, 60)))
        if (!shown && !fresh(before, after, [text]).length) throw new Error('The website did not show that it was sent.')
        v.asked = from !== url ? from : ''; v.form = v.form || from !== url; v.base = before; v.own.push(text); v.names = namesOn(await v.tab.look()); v.since = Date.now()
        await step(id, v, 'wrote', `Wrote in "${box.write.name || 'the message box'}" and used ${box.send ? `"${box.send.name || box.send.attrs.value || 'the send button'}"` : 'the Enter key'}.`)
        watch(id, v)
        return `web:${crypto.randomUUID()}`
      })
    },
  }
  return {
    connector, close, ready: () => !!chrome(), busy: id => busy.has(id),
    end() { for (const id of [...visits.keys()]) close(id, 'Website visits were stopped.'); void browser?.then(b => b.close(), () => {}) },
    async visit(id) {
      const c = store.getConversation(db, id), a = store.websiteOf(db, id)
      if (!a) throw new store.Refused('This chat is not about a website.')
      if (store.isOff(db, 'web')) throw new store.Refused('An admin has switched website visits off.')
      if (c.simulated) throw new store.Refused('This website is made up, so it cannot be opened.')
      if (c.status !== 'active') throw new store.Refused('Approve or resume the chat first.')
      const site = siteOf(a)
      if (busy.has(id)) throw new store.Refused('The website is already being opened.')
      close(id); busy.add(id); changed()
      let v: Visit | null = null
      try {
        const tab = await (await get()).tab((u, main) => !main || inside(u, site))
        v = { tab, site, talkUrl: site.href, form: false, base: [], own: store.getDetail(db, id).messages.filter(m => m.author !== 'suspect').map(m => m.text), names: [], since: Date.now(), closed: false, line: Promise.resolve(), asked: '' }
        visits.set(id, v)
        const { s, box } = await queued(v, () => findTalk(id, v!))
        store.openWebsite(db, id, site.href)
        await step(id, v, 'found', `${v.form ? 'Found an enquiry form' : 'Found a chat box'}: "${box.write.name || 'message'}".`)
        // A greeting in the chat box is the seller's first message. Without one, what the pages say is enough to begin.
        const greeting = v.form ? [] : fresh(v.base, s.lines, [], s.els.map(e => e.name)).filter(l => /\bhelp|hello|hi\b|welcome|namaste|assist/i.test(l) && l.length < 300 && !s.els.some(e => e.name === l)).slice(-1)
        if (greeting.length && !store.getDetail(db, id).messages.some(m => m.text === greeting[0])) store.recordMessage(db, id, { author: 'suspect', delivery: 'received', text: greeting[0], platformMessageId: `web:${crypto.randomUUID()}` })
        v.base = await tab.lines(); v.since = Date.now(); watch(id, v)
        if (!store.getDetail(db, id).messages.length) store.recordMessage(db, id, { author: 'suspect', delivery: 'received', text: `${store.PAGE_NOTE}${s.title.replace(/[\][]/g, '')} (${new URL(s.url).pathname})]\nNothing of note on the pages read.`, platformMessageId: 'page:none' })
        heard(id)
      } catch (e) {
        if (v && !v.closed) await step(id, v, 'stopped', (e as Error).message); else store.webStep(db, id, 'stopped', site.href, (e as Error).message)
        close(id)
      } finally { busy.delete(id); changed() }
    },
  }
}
