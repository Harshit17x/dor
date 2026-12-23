// Everything about one case as files: a report to read, tables to work with, and the untouched original record.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { html, raw } from 'hono/html'
import type { ConversationDetail, ExportKind, Finding, FindingKind, FraudCategory, Match, Platform } from '../../shared/types.ts'
import { summary } from './ai/agents.ts'
import { openBrowser } from './browser.ts'
import type { DB } from './db.ts'
import { csv, xlsx, zip, type Cell, type File, type Sheet } from './files.ts'
import * as store from './store.ts'

const PLATFORM: Record<Platform, string> = { telegram: 'Telegram', instagram: 'Instagram', whatsapp: 'WhatsApp', messenger: 'Messenger', x: 'X', web: 'Shop website' }
const KIND: Record<FindingKind, string> = { name: 'Name', phone: 'Phone number', email: 'Email address', handle: 'Account link', upi: 'UPI ID', bank: 'Bank account', ifsc: 'IFSC code', wallet: 'Crypto wallet', url: 'Website', location: 'Place', organisation: 'Company', amount: 'Amount' }
const FRAUD: Record<FraudCategory, string> = { investment: 'Investment or trading fraud', employment: 'Fake job', task: 'Task scam', ecommerce: 'Fake shop', customer_care: 'Fake customer care', loan: 'Loan fraud', other: 'Other online financial fraud' }
const BASIS = { observed: 'Seen in the message', claim: 'Their claim, not verified', inference: 'AI inference' }, VERDICT = { pending: 'Pending', accepted: 'Accepted', rejected: 'Rejected' }
const HOW = { rule: 'Fixed rule', model: 'AI model', investigator: 'Investigator' }, STATUS = { awaiting_approval: 'Pending approval', active: 'Active', paused: 'Paused', completed: 'Completed', failed: 'Failed' }
const AUTHOR = { suspect: 'Account', ai: 'AI', investigator: 'Investigator' }
const CAUTION = 'A shared detail links accounts. It does not show that one person runs them.'
const ist = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
const when = (s: string) => ist.format(new Date(s))
const shown = (f: Finding) => f.correctedValue ?? f.value
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex')
export const LEAD = 'AI-generated observations are leads until an investigator verifies them.'

export function gather(db: DB, caseId: number) {
  const { case: c, conversations, remarks } = store.getCase(db, caseId), chats = conversations.map(x => store.getDetail(db, x.id)).reverse()
  const platforms = new Map(store.overview(db, { ready: false, note: '' }).connections.map(x => [x.platform, x.status]))
  const matches = [...new Map(chats.flatMap(d => d.matches).map(m => [m.id, m])).values()]
  return { c, chats, remarks, matches, audit: store.caseAudit(db, caseId), agents: chats.map(d => store.agentLog(db, d.conversation.id)), profiles: [...new Set(chats.map(d => d.conversation.accountId))].map(a => store.getAccount(db, a)), check: store.verifyRecords(db), platforms, summaries: chats.map(d => summary(db, d.conversation.id)) }
}
type Gathered = ReturnType<typeof gather>

/** What a person should do next. Built from what is on record, never written by the AI model. */
export function followUps(g: Gathered): string[] {
  const live = g.chats.flatMap(d => d.findings).filter(f => f.verification !== 'rejected'), of = (...k: FindingKind[]) => [...new Set(live.filter(f => k.includes(f.kind)).map(shown))].join(', ')
  const pay = of('upi', 'bank', 'wallet'), phone = of('phone'), site = of('url'), mail = of('email'), accounts = g.chats.filter(d => d.conversation.account.platform !== 'web').map(d => `${d.conversation.account.handle} (${PLATFORM[d.conversation.account.platform]})`).join(', ')
  const pending = live.filter(f => f.verification === 'pending').length, links = g.matches.filter(m => m.status === 'pending').length, odd = g.chats.filter(d => d.contradictions.length)
  return [
    pay && `Ask the payment providers who holds: ${pay}.`, phone && `Ask the telecom operators for subscriber details of: ${phone}.`, site && `Record registration and hosting details of: ${site}.`, mail && `Ask the email providers to preserve records of: ${mail}.`,
    accounts && `Ask the platforms to preserve records of: ${accounts}.`, links && `Decide on ${links} suggested link${links > 1 ? 's' : ''} between accounts.`, pending && `Verify ${pending} detail${pending > 1 ? 's' : ''} still marked pending.`,
    ...odd.map(d => `Clear up the different answers ${d.conversation.account.handle} gave for ${d.contradictions.map(c => KIND[c.kind].toLowerCase()).join(' and ')}.`),
  ].filter((s): s is string => !!s)
}

/** Connected means a real message was received and answered. */
const integration = (g: Gathered, d: ConversationDetail) => d.conversation.simulated ? 'Simulated, not a live platform' : g.platforms.get(d.conversation.account.platform) === 'connected' ? 'Connected' : g.platforms.get(d.conversation.account.platform) === 'restricted' ? 'Run on our own test shops only' : 'Not connected'

// ---------- tables ----------
function sheets(g: Gathered): Sheet[] {
  const ref = g.c.ref, chat = (d: ConversationDetail): Cell[] => [ref, PLATFORM[d.conversation.account.platform], d.conversation.account.handle]
  const other = (m: Match, id: number) => m.a.conversationId === id ? m.b : m.a, text = new Map(g.chats.flatMap(d => d.messages.map(m => [m.id, m.text] as const)))
  return [
    { name: 'Summary', head: ['Case reference', 'Platform', 'Account', 'Integration status', 'Conversation status', 'Messages', 'AI replies', 'Identifiers', 'Associated accounts', 'Suggested fraud type', 'Behaviour seen', 'Names, places, companies given', 'Evidence reference', 'AI assessment', 'Human verification', 'Test data'],
      rows: g.chats.map((d, i) => { const live = d.findings.filter(f => f.verification !== 'rejected'), soft = (f: Finding) => ['name', 'location', 'organisation'].includes(f.kind), n = (v: string) => d.findings.filter(f => f.verification === v).length; return [...chat(d), integration(g, d), STATUS[d.conversation.status], d.messages.length, d.conversation.repliesUsed, [...new Set(live.filter(f => !soft(f)).map(f => `${KIND[f.kind]}: ${shown(f)}`))].join('\n'), [...new Set(d.matches.filter(m => m.status !== 'rejected').map(m => { const o = other(m, d.conversation.id); return `${o.account.handle} (${o.caseRef}, ${m.strength}, ${m.status})` }))].join('\n'), d.suggestions[0] ? FRAUD[d.suggestions[0].category] : d.ai.type ? FRAUD[d.ai.type] : '', [...new Set(d.signals.map(s => s.label))].join('\n'), [...new Set(live.filter(soft).map(f => `${KIND[f.kind]}: ${shown(f)} (${VERDICT[f.verification]})`))].join('\n'), d.messages.length ? `M${d.messages[0].id} to M${d.messages.at(-1)!.id}` : '', g.summaries[i], `${n('accepted')} accepted, ${n('rejected')} rejected, ${n('pending')} pending`, d.conversation.simulated ? 'Yes' : g.c.isTest ? 'Test case' : 'No'] }) },
    { name: 'Identifiers', head: ['Case reference', 'Platform', 'Account', 'Kind', 'Value', 'As written', 'Normalised', 'Basis', 'Found by', 'Verification', 'Note', 'Source message', 'Source text', 'From character', 'To character'],
      rows: g.chats.flatMap(d => d.findings.map(f => [...chat(d), KIND[f.kind], shown(f), f.value, f.normalized, BASIS[f.basis], HOW[f.method], VERDICT[f.verification], f.note, `M${f.messageId}`, text.get(f.messageId), f.start, f.end])) },
    { name: 'Links', head: ['Kind', 'Value', 'Strength', 'Reason', 'Decision', 'Note', 'Account A', 'Case A', 'Message A', 'Text A', 'Account B', 'Case B', 'Message B', 'Text B', 'Caution'],
      rows: g.matches.map(m => [KIND[m.kind], m.value, m.strength === 'exact' ? 'Exact match' : 'Similar only', m.reason, VERDICT[m.status], m.note, m.a.account.handle, m.a.caseRef, `M${m.a.messageId}`, m.a.quote, m.b.account.handle, m.b.caseRef, `M${m.b.messageId}`, m.b.quote, CAUTION]) },
    { name: 'Fraud signs', head: ['Case reference', 'Platform', 'Account', 'Suggested type', 'Sign', 'Words', 'Source message'], rows: g.chats.flatMap(d => d.signals.map(s => [...chat(d), FRAUD[s.category], s.label, text.get(s.messageId)?.slice(s.start, s.end), `M${s.messageId}`])) },
    { name: 'AI actions', head: ['Case reference', 'Platform', 'Account', 'Time (UTC)', 'Agent', 'About message', 'Result'], rows: g.chats.flatMap((d, i) => g.agents[i].map(a => [...chat(d), a.at, a.agent, a.messageId && `M${a.messageId}`, JSON.stringify(a.result)])) },
    { name: 'Website steps', head: ['Case reference', 'Platform', 'Account', 'Time (UTC)', 'Step', 'Address', 'What happened', 'Picture SHA-256'], rows: g.chats.flatMap(d => d.web.map(w => [...chat(d), w.at, w.action, w.url, w.detail, w.photo])) },
    { name: 'Remarks', head: ['Case reference', 'Time (UTC)', 'By', 'Remark'], rows: g.remarks.map(r => [ref, r.at, r.actor, r.text]) },
  ]
}
const originals = (g: Gathered): Sheet => ({ name: 'Original messages', head: ['Reference', 'Case reference', 'Platform', 'Account', 'Conversation', 'Number', 'From', 'Text', 'Time (UTC)', 'Delivery', 'Platform message id', 'Previous SHA-256', 'SHA-256'],
  rows: g.chats.flatMap(d => d.messages.map(m => [`M${m.id}`, g.c.ref, PLATFORM[d.conversation.account.platform], d.conversation.account.handle, d.conversation.id, m.seq, AUTHOR[m.author], m.text, m.sentAt, m.delivery, m.platformMessageId, m.prevHash, m.hash])) })
const log = (g: Gathered): Sheet => ({ name: 'Activity log', head: ['Entry', 'Time (UTC)', 'By', 'Action', 'About', 'Detail', 'Previous SHA-256', 'SHA-256'], rows: g.audit.map(a => [a.id, a.at, a.actor, a.action, a.target, JSON.stringify(a.detail), a.prevHash, a.hash]) })

// ---------- the report ----------
const font = (family: string, file: string, range: string) => { const p = `node_modules/@fontsource-variable/${file}.woff2`; return existsSync(p) ? `@font-face{font-family:${family};font-weight:100 900;src:url(data:font/woff2;base64,${readFileSync(p).toString('base64')});unicode-range:${range}}` : '' }
const CSS = () => `${font('Onest', 'onest/files/onest-latin-wght-normal', 'U+0-FF,U+2000-206F')}${font('Onest', 'onest/files/onest-latin-ext-wght-normal', 'U+100-2FF,U+20A0-20C0')}${font('Anek', 'anek-devanagari/files/anek-devanagari-devanagari-wght-normal', 'U+900-97F,U+200C-200D')}
@page{size:A4;margin:16mm 16mm 18mm}*{box-sizing:border-box}body{font:10pt/1.45 Onest,Anek,system-ui,sans-serif;color:#141612;margin:0}h1{font-size:23pt;line-height:1.15;margin:0 0 4pt;letter-spacing:-.4pt}h2{font-size:13.5pt;margin:22pt 0 7pt;padding-bottom:4pt;border-bottom:1.5pt solid #141612;break-after:avoid}h3{font-size:10.5pt;margin:12pt 0 4pt;break-after:avoid}p{margin:0 0 6pt}
table{width:100%;border-collapse:collapse;margin:0 0 8pt}th{font-weight:650;text-align:left;font-size:8.5pt;color:#4b5046;border-bottom:.75pt solid #9aa092;padding:3pt 6pt 3pt 0;vertical-align:bottom}tbody th{vertical-align:top;border-bottom:.5pt solid #d8dbd2;padding-top:5pt}td{border-bottom:.5pt solid #d8dbd2;padding:4pt 6pt 4pt 0;vertical-align:top;overflow-wrap:anywhere}tr{break-inside:avoid}thead{display:table-header-group}
.top{display:flex;justify-content:space-between;font-size:9pt;color:#4b5046;margin-bottom:26pt}.top b{color:#141612}.lead{font-size:11pt;color:#4b5046}.test{background:#FFE3D6;padding:7pt 10pt;border-radius:6pt;font-weight:600;margin:12pt 0}.note{background:#EEF6DF;padding:7pt 10pt;border-radius:6pt;margin:0 0 8pt}.ai{background:#F1EEFC;padding:7pt 10pt;border-radius:6pt;margin:0 0 6pt;break-inside:avoid}.ai small,small{color:#4b5046;font-size:8.5pt}mark{background:#DDF3B6;border-radius:2pt;padding:0 1pt}.mono{font-family:ui-monospace,Menlo,monospace;font-size:8pt}.v{font-weight:650}q{quotes:'“' '”'}ol,ul{margin:0 0 8pt;padding-left:22pt}li{margin-bottom:3pt}.no{color:#777}.shots{display:grid;grid-template-columns:1fr 1fr;gap:9pt}.shots figure{margin:0;break-inside:avoid}.shots img{width:100%;border:.5pt solid #bbb;border-radius:4pt}.new{break-before:page}`
const quote = (t: string, a: number, b: number) => { const from = Math.max(0, a - 70), to = Math.min(t.length, b + 70); return html`<q>${from ? '…' : ''}${t.slice(from, a)}<mark>${t.slice(a, b)}</mark>${t.slice(b, to)}${to < t.length ? '…' : ''}</q>` }

export async function reportHtml(g: Gathered, by: string, at: string, photos: string | null): Promise<string> {
  const { c, chats } = g, texts = new Map(chats.flatMap(d => d.messages.map(m => [m.id, m.text] as const))), live = chats.flatMap(d => d.findings.map(f => ({ f, d }))).filter(x => x.f.verification !== 'rejected')
  const groups = [...Map.groupBy(live, x => `${x.f.kind}|${x.f.normalized}`).values()].sort((a, b) => Number(a[0].f.kind === 'amount') - Number(b[0].f.kind === 'amount')), kept = g.matches.filter(m => m.status !== 'rejected'), side = (m: Match, k: 'a' | 'b') => `${m[k].account.handle} (${PLATFORM[m[k].account.platform]}, ${m[k].caseRef}, M${m[k].messageId})`, next = followUps(g), rejected = chats.flatMap(d => d.findings).filter(f => f.verification === 'rejected').length
  const pictures = (d: ConversationDetail) => photos ? [...new Map(d.web.filter(w => w.photo && existsSync(join(photos, w.photo + '.jpg'))).map(w => [w.photo, w])).values()].slice(0, 6) : []
  return String(await html`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${c.ref} investigation report</title><style>${raw(CSS())}</style></head><body>
<div class="top"><b>Dor</b><span>${c.ref}. Made ${when(at)} IST by ${by}</span></div>
<h1>${c.title}</h1><p class="lead">Investigation report. ${FRAUD[c.category]}.</p>
${c.isTest ? html`<p class="test">Test data. Every person, account and identifier in this report is invented.</p>` : ''}
<p class="note">This report is investigative intelligence. It does not identify any person. ${LEAD}</p>

<h2>1. Case</h2><table><tbody><tr><th style="width:32%">Reference</th><td>${c.ref}</td></tr><tr><th>Suspected category</th><td>${FRAUD[c.category]}</td></tr><tr><th>Opened</th><td>${when(c.createdAt)} IST</td></tr><tr><th>Background</th><td>${c.background || 'None given.'}</td></tr><tr><th>Earlier references</th><td>${c.priorRefs || 'None given.'}</td></tr></tbody></table>

<h2>2. Platforms and accounts</h2><table><thead><tr><th>Account</th><th>Platform</th><th>Conversation</th><th>Messages</th><th>AI replies</th></tr></thead><tbody>${chats.map(d => html`<tr><td class="v">${d.conversation.account.handle}${d.conversation.account.displayName ? html`<br><small>Shown as “${d.conversation.account.displayName}”</small>` : ''}</td><td>${PLATFORM[d.conversation.account.platform]}<br><small>${integration(g, d)}</small></td><td>${STATUS[d.conversation.status]}</td><td>${d.messages.length}</td><td>${d.conversation.repliesUsed}</td></tr>`)}</tbody></table>

<h2>3. Conversation summaries</h2>${chats.map((d, i) => html`<div class="ai"><b>${d.conversation.account.handle}</b><br>${g.summaries[i]}<br><small>Written by Dor from saved details only. ${d.messages.length ? `Source: M${d.messages[0].id} to M${d.messages.at(-1)!.id}, ${when(d.messages[0].sentAt)} to ${when(d.messages.at(-1)!.sentAt)} IST.` : 'No messages yet.'}</small></div>`)}

<h2>4. Identifiers</h2>${groups.length ? html`<table><thead><tr><th style="width:27%">Value</th><th style="width:16%">Kind and basis</th><th style="width:12%">Checked</th><th>Source</th></tr></thead><tbody>${groups.map(l => html`<tr><td class="v">${shown(l[0].f)}${l.length > 1 ? html`<br><small>Given ${l.length} times</small>` : ''}</td><td>${KIND[l[0].f.kind]}<br><small>${BASIS[l[0].f.basis]}${l[0].f.method === 'model' ? ', read by AI' : ''}</small></td><td>${VERDICT[(l.find(x => x.f.verification === 'accepted') ?? l[0]).f.verification]}</td><td>${l.slice(0, 2).map(({ f, d }) => html`<div>M${f.messageId}, ${d.conversation.account.handle}: ${quote(texts.get(f.messageId)!, f.start, f.end)}</div>`)}${l.length > 2 ? html`<small>Also ${l.slice(2).map(x => 'M' + x.f.messageId).join(', ')}</small>` : ''}</td></tr>`)}</tbody></table>` : html`<p>None found yet.</p>`}${rejected ? html`<p><small>${rejected} rejected by an investigator and left out here. The data files list them.</small></p>` : ''}

<h2>5. Linked accounts</h2><p class="note">${CAUTION}</p>${kept.length ? html`<table><thead><tr><th style="width:27%">Shared detail</th><th>Accounts</th><th style="width:13%">Strength</th><th style="width:12%">Decision</th></tr></thead><tbody>${[...Map.groupBy(kept, m => `${m.kind}|${m.value}`).values()].map(l => l.map((m, i) => html`<tr><td class="v">${i ? '' : html`${m.value}<br><small>${KIND[m.kind]}</small>`}</td><td>${side(m, 'a')}<br>${side(m, 'b')}</td><td>${m.strength === 'exact' ? 'Exact' : 'Similar only'}</td><td>${VERDICT[m.status]}${m.note ? html`<br><small>${m.note}</small>` : ''}</td></tr>`))}</tbody></table>` : html`<p>None found.</p>`}

<h2>6. Suggested type of fraud</h2>${chats.filter(d => d.signals.length || d.ai.type).map(d => html`<h3>${d.conversation.account.handle}</h3>${d.ai.type ? html`<p>The AI model reads this as: ${FRAUD[d.ai.type]}. For an investigator to confirm.</p>` : ''}${d.signals.length ? html`<ul>${d.signals.slice(0, 8).map(s => html`<li>${s.label} (${FRAUD[s.category]}), M${s.messageId}: ${quote(texts.get(s.messageId)!, s.start, s.end)}</li>`)}</ul>` : html`<p>No typical wording was found, so read the conversation before relying on this.</p>`}`)}${chats.some(d => d.signals.length || d.ai.type) ? '' : html`<p>None yet.</p>`}

<h2>7. Contradictions and open questions</h2>${g.profiles.map(p => html`<h3>${p.account.handle}</h3><ul>${p.contradictions.map(k => html`<li>Different answers for ${KIND[k.kind].toLowerCase()}: ${k.findings.map(f => `${shown(f)} (M${f.messageId})`).join(', ')}.</li>`)}${p.openQuestions.filter(q => !q.startsWith('Which')).map(q => html`<li>${q}</li>`)}${p.contradictions.length + p.openQuestions.length ? '' : html`<li>None.</li>`}</ul>`)}

<h2>8. Not verified yet</h2>${live.some(x => x.f.verification === 'pending') ? html`<p>${[...new Set(live.filter(x => x.f.verification === 'pending').map(x => `${KIND[x.f.kind]} ${shown(x.f)}`))].join('; ')}.</p>` : html`<p>Everything has been checked.</p>`}

<h2>9. Recommended next steps</h2>${next.length ? html`<ol>${next.map(n => html`<li>${n}</li>`)}</ol><p><small>Requests to providers need the proper legal process. Suggested by fixed rules from the details above.</small></p>` : html`<p>None yet.</p>`}

<h2>10. Investigator remarks</h2>${g.remarks.length ? html`<ul>${g.remarks.map(r => html`<li>${r.text} <small>${r.actor}, ${when(r.at)} IST</small></li>`)}</ul>` : html`<p>None.</p>`}

<h2 class="new">Annex A. Original conversations</h2><p>Exactly as received and sent. Times are IST.</p>${chats.filter(d => d.messages.length).map(d => html`<h3>${d.conversation.account.handle}, ${PLATFORM[d.conversation.account.platform]}</h3><table><thead><tr><th style="width:9%">Ref</th><th style="width:17%">Time</th><th style="width:13%">From</th><th>Text</th><th style="width:13%">SHA-256</th></tr></thead><tbody>${d.messages.map(m => html`<tr><td>M${m.id}</td><td>${when(m.sentAt)}</td><td>${store.fromPage(m.text) ? 'Web page' : AUTHOR[m.author]}${m.delivery === 'failed' ? html`<br><small>Not delivered</small>` : ''}</td><td style="white-space:pre-wrap">${m.text}</td><td class="mono">${m.hash.slice(0, 12)}</td></tr>`)}</tbody></table>`)}
${chats.some(d => d.web.length) ? html`<h2>Annex B. Website visits</h2>${chats.filter(d => d.web.length).map(d => html`<h3>${d.conversation.account.handle}</h3><ol>${d.web.map(w => html`<li>${when(w.at)}: ${w.detail} <small>${w.url}</small></li>`)}</ol><div class="shots">${pictures(d).map(w => html`<figure><img src="data:image/jpeg;base64,${readFileSync(join(photos!, w.photo + '.jpg')).toString('base64')}"><figcaption><small>${w.detail} <span class="mono">${w.photo!.slice(0, 12)}</span></small></figcaption></figure>`)}</div>`)}` : ''}
<h2>Record check</h2><p>${g.check.ok ? `When this report was made, every fingerprint was recomputed and nothing had been changed: ${g.check.messages} messages and ${g.check.audit} log entries in the whole system.` : `The record check failed at ${g.check.brokenAt}. Something was changed after it was saved.`}</p><p><small>Each message and log entry carries a SHA-256 fingerprint that includes the one before it.</small></p>
</body></html>`)
}

export async function pdf(page: string): Promise<Buffer> {
  const b = await openBrowser()
  // The report needs nothing from outside, so the browser may load nothing at all.
  try { return await (await b.tab(() => false)).pdf(page) } finally { b.close() }
}

const README = (ref: string, at: string, by: string, test: boolean) => `Case ${ref}
Exported ${at} by ${by}${test ? '\nTEST DATA: every person, account and identifier is invented.' : ''}

1-original   What was sent and received, unchanged. Website pictures are in "pages", named by their SHA-256.
2-analysis   What Dor and its AI made of it, and what investigators decided. ${LEAD}
3-log        Everything the AI, the system and investigators did in this case.

To check that no file was changed, open a terminal in this folder and run:
  shasum -a 256 -c SHA256SUMS.txt

To check a message: its SHA-256 is that of the JSON list [previous SHA-256, conversation, number, author, text, platform
message id, time, delivery], as in 1-original/messages.json. The first message uses 64 zeros as the previous one.
In CSV files, a cell that begins with = + - or @ has ' in front, so it cannot run as a formula. The JSON and Excel files are exact.
`
/** Makes one export, saves it under its own fingerprint, and records it. */
export async function makeExport(db: DB, caseId: number, kind: ExportKind, by: string, dirs: { exports: string; photos: string | null }): Promise<number> {
  const g = gather(db, caseId), at = new Date().toISOString(), day = new Date(at), base = `${g.c.ref.replace(/[^\w-]+/g, '-')}_${at.slice(0, 19).replace(/[:T]/g, '-')}`
  let data: Buffer, name: string
  if (kind === 'xlsx') { data = xlsx([...sheets(g), originals(g), log(g)], day); name = `${base}.xlsx` }
  else if (kind === 'csv') { data = csv(sheets(g)[1]); name = `${base}_identifiers.csv` }
  else if (kind === 'pdf') { data = await pdf(await reportHtml(g, by, at, dirs.photos)); name = `${base}_report.pdf` }
  else {
    const tables = sheets(g), raw = originals(g), text = (s: string) => Buffer.from(s), csvs = (dir: string, l: Sheet[]) => l.map(s => ({ name: `${dir}/${s.name.toLowerCase().replaceAll(' ', '-')}.csv`, data: csv(s) }))
    const shots = dirs.photos ? [...new Set(g.chats.flatMap(d => d.web.map(w => w.photo)).filter((p): p is string => !!p))].filter(p => existsSync(join(dirs.photos!, p + '.jpg'))) : []
    const files: File[] = [
      { name: 'README.txt', data: text(README(g.c.ref, at, by, g.c.isTest)) },
      { name: '1-original/messages.json', data: text(JSON.stringify({ case: g.c.ref, exportedAt: at, conversations: g.chats.map(d => ({ id: d.conversation.id, platform: d.conversation.account.platform, account: d.conversation.account.handle, simulated: d.conversation.simulated, messages: d.messages })) }, null, 1)) },
      { name: '1-original/messages.csv', data: csv(raw) }, ...shots.map(p => ({ name: `1-original/pages/${p}.jpg`, data: readFileSync(join(dirs.photos!, p + '.jpg')) })),
      { name: '2-analysis/report.pdf', data: await pdf(await reportHtml(g, by, at, dirs.photos)) }, { name: '2-analysis/intelligence.xlsx', data: xlsx(tables, day) }, ...csvs('2-analysis', tables), ...csvs('3-log', [log(g)]),
    ]
    data = zip([...files, { name: 'SHA256SUMS.txt', data: text(files.map(f => `${sha(f.data)}  ${f.name}\n`).join('')) }], day); name = `${base}.zip`
  }
  mkdirSync(dirs.exports, { recursive: true, mode: 0o700 })
  const print = sha(data); writeFileSync(join(dirs.exports, print), data, { mode: 0o600 })
  return store.addExport(db, caseId, { kind, name, sha256: print, bytes: data.length, at }, by)
}
export function readExport(db: DB, id: number, dir: string): { name: string; kind: ExportKind; data: Buffer } {
  const e = store.getExport(db, id), path = join(dir, e.sha256)
  if (!existsSync(path)) throw new store.Refused('The file is no longer on this computer. Make a new export.', 404)
  const data = readFileSync(path)
  if (sha(data) !== e.sha256) throw new store.Refused('This file was changed after it was made, so it is not offered. Make a new export.')
  return { name: e.name, kind: e.kind, data }
}
