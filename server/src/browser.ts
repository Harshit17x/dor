// A controlled browser: the Chrome already on this computer, with a temporary profile and no saved logins.
// It is driven through Chrome's own DevTools protocol over a private pipe, so it opens no port.
import { spawn, type ChildProcess } from 'node:child_process'
import { lookup } from 'node:dns/promises'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { isIP } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Writable, Readable } from 'node:stream'

const PLACES = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']
export const chrome = () => PLACES.find(p => p && existsSync(p)) ?? null

/** Addresses inside this computer or its network. A hostile page must not reach them through the browser. */
export function isPrivate(host: string): boolean {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '')
  if (isIP(h) === 4) { const [a, b] = h.split('.').map(Number); return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && b === 168) || a >= 224 }
  if (isIP(h) === 6) return /^(?:::1?$|f[cd]|fe[89ab]|::ffff:)/.test(h)
  return !h.includes('.') || /\.(?:localhost|local|internal|lan|home|arpa)$/.test(h)
}
const known = new Map<string, Promise<boolean>>()
function leadsInside(host: string): Promise<boolean> {
  if (isPrivate(host)) return Promise.resolve(true)
  if (isIP(host.replace(/^\[|\]$/g, ''))) return Promise.resolve(false)
  let p = known.get(host)
  if (!p) { known.set(host, p = lookup(host, { all: true }).then(l => l.some(a => isPrivate(a.address)), () => false)); setTimeout(() => known.delete(host), 60_000).unref() }
  return p
}

export interface El { role: string; name: string; required: boolean; multiline: boolean; attrs: Record<string, string>; tag: string; node: number; session: string }
export interface Shot { lines: string[]; els: El[]; frames: string[]; url: string; title: string }
type Json = Record<string, any>

// Reads the visible text the way a person would see it, line by line, including text inside web components.
const READ = `(() => { const out = ['']; const nl = () => { if (out.at(-1).trim()) out.push('') };
  const walk = n => { if (n.nodeType === 3) { out[out.length - 1] += n.data.replace(/\\s+/g, ' '); return } if (n.nodeType !== 1 && n.nodeType !== 11) return;
    if (n.nodeType === 1) { if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SELECT|TEXTAREA|SVG)$/i.test(n.tagName)) return; const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden') return; if (n.tagName === 'BR') return nl();
      const block = !/^(inline|contents)/.test(s.display); if (block) nl(); for (const c of (n.shadowRoot ?? n).childNodes) if (c.tagName === 'SLOT') c.assignedNodes().forEach(walk); else walk(c); if (block) nl() } else n.childNodes.forEach(walk) };
  if (document.body) walk(document.body); return { lines: out.map(l => l.trim()).filter(Boolean).slice(0, 1500).map(l => l.slice(0, 1000)), ready: document.readyState } })()`

export interface Tab {
  goto(url: string): Promise<void>; look(): Promise<Shot>; lines(): Promise<string[]>; url(): Promise<string>
  click(e: El): Promise<void>; fill(e: El, text: string): Promise<void>; pick(e: El, like: RegExp): Promise<boolean>; enter(e: El): Promise<void>; photo(): Promise<Buffer>
  settle(ms?: number): Promise<void>; pdf(html: string): Promise<Buffer>; close(): Promise<void>
}
export interface Browser { tab(allow: (u: URL, main: boolean) => boolean): Promise<Tab>; close(): void; alive(): boolean }

export async function openBrowser(): Promise<Browser> {
  const path = chrome()
  if (!path) throw new Error('Google Chrome is not installed on this computer.')
  const profile = mkdtempSync(join(tmpdir(), 'dor-browser-'))
  const child: ChildProcess = spawn(path, ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-component-update', '--disable-default-apps', '--mute-audio', '--use-mock-keychain', '--password-store=basic', '--deny-permission-prompts', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp', ...(process.env.CHROME_ARGS?.split(' ').filter(Boolean) ?? []), 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] })
  const to = child.stdio[3] as Writable, from = child.stdio[4] as Readable
  const waiting = new Map<number, { ok: (j: Json) => void; no: (e: Error) => void }>(), ears = new Set<(m: Json) => void>()
  let n = 0, rest = Buffer.alloc(0), dead = false
  const end = () => {
    if (dead) return; dead = true
    for (const w of waiting.values()) w.no(new Error('The browser closed.')); waiting.clear()
    setTimeout(() => rmSync(profile, { recursive: true, force: true, maxRetries: 3 }), 500).unref()
  }
  child.on('exit', end); child.on('error', end); to.on('error', () => {})
  from.on('data', (d: Buffer) => {
    rest = Buffer.concat([rest, d])
    for (let i; (i = rest.indexOf(0)) >= 0; rest = rest.subarray(i + 1)) {
      const m = JSON.parse(rest.subarray(0, i).toString()) as Json, w = waiting.get(m.id)
      if (w) { waiting.delete(m.id); if (m.error) w.no(new Error(m.error.message)); else w.ok(m.result) } else ears.forEach(f => f(m))
    }
  })
  const send = (method: string, params: Json = {}, sessionId?: string) => new Promise<Json>((ok, no) => {
    if (dead) return no(new Error('The browser closed.'))
    const id = ++n, t = setTimeout(() => { waiting.delete(id); no(new Error('The website did not respond in time.')) }, 30_000)
    waiting.set(id, { ok: j => { clearTimeout(t); ok(j) }, no: e => { clearTimeout(t); no(e) } })
    to.write(JSON.stringify({ id, method, params, sessionId }) + '\0')
  })
  const quiet = (method: string, params: Json = {}, sessionId?: string) => send(method, params, sessionId).catch(() => ({}) as Json)
  const kill = () => { if (!dead) { child.kill(); setTimeout(() => child.kill('SIGKILL'), 2000).unref() } }
  await send('Browser.getVersion').catch(e => { kill(); throw e })

  async function tab(allow: (u: URL, main: boolean) => boolean): Promise<Tab> {
    // Each chat gets its own cookies and storage, thrown away at the end.
    const { browserContextId } = await send('Target.createBrowserContext', { disposeOnDetach: true })
    await quiet('Browser.setDownloadBehavior', { behavior: 'deny', browserContextId })
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId, width: 1280, height: 900 })
    const { sessionId: main } = await send('Target.attachToTarget', { targetId, flatten: true })
    const sessions = new Set<string>([main])
    async function prepare(s: string) {
      await Promise.all([quiet('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, s), quiet('Page.enable', {}, s), quiet('Accessibility.enable', {}, s), quiet('DOM.enable', {}, s)])
      await quiet('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true }, s); await quiet('Runtime.runIfWaitingForDebugger', {}, s)
    }
    const hear = (m: Json) => {
      const s = m.sessionId as string, p = m.params as Json
      if (m.method === 'Target.targetCreated' || !sessions.has(s)) return
      if (m.method === 'Target.attachedToTarget') { if (p.targetInfo.type === 'iframe') { sessions.add(p.sessionId); void prepare(p.sessionId) } else void quiet('Runtime.runIfWaitingForDebugger', {}, p.sessionId) }
      else if (m.method === 'Target.detachedFromTarget') sessions.delete(p.sessionId)
      else if (m.method === 'Page.javascriptDialogOpening') void quiet('Page.handleJavaScriptDialog', { accept: false }, s)
      else if (m.method === 'Fetch.requestPaused') void (async () => {
        let ok = false
        try { const u = new URL(p.request.url), top = p.resourceType === 'Document' && s === main && p.frameId === targetId; ok = /^(data|blob):$/.test(u.protocol) || (/^https?:$/.test(u.protocol) && allow(u, top) && (allow(u, true) || !await leadsInside(u.hostname))) } catch {}
        await quiet(ok ? 'Fetch.continueRequest' : 'Fetch.failRequest', ok ? { requestId: p.requestId } : { requestId: p.requestId, errorReason: 'BlockedByClient' }, s)
      })()
    }
    ears.add(hear); await prepare(main)
    /** Every frame on the page, in every process, with a private script context the page cannot tamper with. */
    async function frames() {
      const out: { session: string; id: string; url: string }[] = []
      for (const s of [...sessions]) {
        const walk = (t: Json) => { if (t) { out.push({ session: s, id: t.frame.id, url: t.frame.url }); (t.childFrames ?? []).forEach(walk) } }
        walk((await quiet('Page.getFrameTree', {}, s)).frameTree)
      }
      return out.slice(0, 25)
    }
    async function read() {
      const fs = await frames(), all = await Promise.all(fs.map(async f => {
        const { executionContextId: contextId } = await quiet('Page.createIsolatedWorld', { frameId: f.id }, f.session)
        return contextId ? (await quiet('Runtime.evaluate', { expression: READ, contextId, returnByValue: true }, f.session)).result?.value as { lines: string[]; ready: string } | undefined : undefined
      }))
      return { fs, lines: all.flatMap(x => x?.lines ?? []), ready: all[0]?.ready === 'complete' }
    }
    const on = async (e: El, fn: string, args: unknown[] = []) => {
      const { object } = await send('DOM.resolveNode', { backendNodeId: e.node }, e.session)
      return (await send('Runtime.callFunctionOn', { objectId: object.objectId, functionDeclaration: fn, arguments: args.map(value => ({ value })), returnByValue: true, userGesture: true }, e.session)).result?.value
    }
    const nap = (ms: number) => new Promise(r => setTimeout(r, ms))
    const tab: Tab = {
      async goto(url) {
        const r = await send('Page.navigate', { url }, main)
        if (r.errorText) throw new Error(r.errorText.includes('BLOCKED_BY_CLIENT') ? 'The page is outside the approved website.' : `The website could not be opened (${r.errorText.replace('net::', '')}).`)
        await tab.settle()
      },
      /** Waits until the page has loaded and its text stops changing. */
      async settle(ms = 5000) {
        const stop = Date.now() + ms; let last = '', same = 0
        while (Date.now() < stop && same < 2) { await nap(200); const r = await read(), t = r.lines.join('\n'); if (r.ready && t === last) same++; else same = 0; last = t }
      },
      lines: async () => (await read()).lines,
      url: async () => (await send('Page.getFrameTree', {}, main)).frameTree.frame.url,
      async look() {
        const { fs, lines } = await read(), els: El[] = []
        for (const f of fs) {
          const { nodes = [] } = await quiet('Accessibility.getFullAXTree', { frameId: f.id }, f.session)
          // Chrome lists these level by level. Reading order is what tells which button belongs to which box.
          const byId = new Map((nodes as Json[]).map(x => [x.nodeId, x])), order: Json[] = [], stack = nodes[0] ? [nodes[0] as Json] : []
          while (stack.length) { const x = stack.pop()!; order.push(x); for (const c of [...(x.childIds ?? [])].reverse()) { const k = byId.get(c); if (k) stack.push(k) } }
          for (const x of order) {
            if (x.ignored || !x.backendDOMNodeId) continue
            const prop = (k: string) => (x.properties ?? []).find((p: Json) => p.name === k)?.value?.value, role = String(x.role?.value ?? ''), editable = !!prop('editable')
            if (!/^(button|link|textbox|searchbox|combobox|checkbox|radio|spinbutton|listbox|heading|menuitem)$/.test(role) && !(editable && prop('focusable'))) continue
            if (prop('disabled')) continue
            els.push({ role: editable && !/box/.test(role) ? 'textbox' : role, name: String(x.name?.value ?? '').trim(), required: !!prop('required'), multiline: !!prop('multiline') || prop('editable') === 'richtext', attrs: {}, tag: '', node: x.backendDOMNodeId, session: f.session })
          }
        }
        await Promise.all(els.filter(e => e.role !== 'heading').slice(0, 300).map(async e => { const { node } = await quiet('DOM.describeNode', { backendNodeId: e.node }, e.session); if (node) { e.tag = node.nodeName.toLowerCase(); for (let i = 0; i < (node.attributes?.length ?? 0); i += 2) e.attrs[node.attributes[i]] = node.attributes[i + 1] } }))
        const h = await quiet('Page.getNavigationHistory', {}, main), at = h.entries?.[h.currentIndex]
        return { lines, els, frames: fs.map(f => f.url), url: at?.url ?? '', title: at?.title ?? '' }
      },
      async click(e) { await on(e, 'function () { this.scrollIntoView({ block: "center" }); this.click() }') },
      async fill(e, text) {
        await send('DOM.focus', { backendNodeId: e.node }, e.session)
        await on(e, 'function () { if (this.select) this.select(); else getSelection().selectAllChildren(this) }')
        await send('Input.insertText', { text }, e.session)
      },
      async pick(e, like) { return await on(e, 'function (re) { if (!this.options) return false; const o = [...this.options].filter(o => o.value && !o.disabled), x = o.find(o => new RegExp(re, "i").test(o.text)) ?? o.at(-1); if (!x) return false; this.value = x.value; this.dispatchEvent(new Event("input", { bubbles: true })); this.dispatchEvent(new Event("change", { bubbles: true })); return true }', [like.source]) },
      async enter(e) {
        await send('DOM.focus', { backendNodeId: e.node }, e.session)
        const key = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' }
        await send('Input.dispatchKeyEvent', { type: 'keyDown', ...key }, e.session); await send('Input.dispatchKeyEvent', { type: 'keyUp', ...key }, e.session)
      },
      photo: async () => Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 72 }, main)).data, 'base64'),
      async pdf(html) {
        await send('Page.setDocumentContent', { frameId: targetId, html }, main); await tab.settle()
        return Buffer.from((await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="width:100%;font:8px sans-serif;color:#666;padding:0 16mm;text-align:right"><span class="pageNumber"></span> / <span class="totalPages"></span></div>', generateTaggedPDF: true }, main)).data, 'base64')
      },
      async close() { ears.delete(hear); await quiet('Target.disposeBrowserContext', { browserContextId }) },
    }
    return tab
  }
  return { tab, close: kill, alive: () => !dead }
}
