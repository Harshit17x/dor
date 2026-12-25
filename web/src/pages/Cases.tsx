import { useState, type FormEvent } from 'react'
import type { CaseDetail, CaseSummary, ExportKind, ExportRecord, FraudCategory, Platform } from '../../../shared/types.ts'
import { api, useData } from '../api.ts'
import { ago, CATEGORY, fmtDay, fmtFull, PLATFORM, plural } from '../labels.ts'
import { Face } from '../Cast.tsx'
import { Icon } from '../icons.tsx'
import { Logo } from '../Logo.tsx'
import { useCan } from '../me.tsx'
import { go, Link } from '../router.tsx'
import { Empty, Loading, On, Problem, Status, TestTag, useAction } from '../ui.tsx'
import { t } from '../lang.tsx'

export function Cases() {
  const { data, error } = useData<CaseSummary[]>('/cases'), can = useCan()
  if (!data) return error ? <Problem text={error} /> : <Loading />
  return (
    <>
      <header className="page-head"><div><h1>Cases</h1><p>{t('One case for each complaint, with its suspect accounts and the limits you set.', 'Har complaint ka ek case. Usmein suspect accounts aur aapki set ki hui limits hoti hain.')}</p></div>{can && <Link to="/cases/new" className="btn primary">{t('New case', 'Naya case')}</Link>}</header>
      {!data.length && <Empty title={t('No cases yet', 'Abhi koi case nahi')}><p>{t('Create a case to add a suspect account.', 'Suspect account jodne ke liye case banayein.')}</p></Empty>}
      <ul className="case-grid">{data.map(c => (
        <li key={c.id}><Link to={`/cases/${c.id}`} className="case-card">
          <i className={`tile big ${c.category}`}><Icon name={c.category} size={30} /></i>
          <h2>{c.title}</h2><p className="quiet">{t(`${CATEGORY[c.category]}, opened ${fmtDay(c.createdAt)}`, `${CATEGORY[c.category]}, ${fmtDay(c.createdAt)} ko khula`)}</p>
          <p className="case-nums"><span><b>{c.conversations}</b> {c.conversations === 1 ? 'chat' : t('chats', 'chat')}</span><span><b>{c.findings}</b> {c.findings === 1 ? 'detail' : t('details', 'detail')}</span>{c.pendingMatches > 0 && <span className="todo">{t(`${plural(c.pendingMatches, 'decision')} waiting`, `${plural(c.pendingMatches, 'faisla', 'faisle')} baaki`)}</span>}</p>
          <p className="case-foot"><span>{c.ref}{c.isTest && <TestTag />}</span><span className="stackd">{c.platforms.map(p => <span key={p} title={PLATFORM[p]}><Logo p={p} size={28} /><span className="sr">{PLATFORM[p]}</span></span>)}</span></p>
        </Link></li>))}</ul>
    </>
  )
}

export function CasePage({ id }: { id: number }) {
  const { data, error } = useData<CaseDetail>(`/cases/${id}`)
  if (!data) return error ? <Problem text={error} /> : <Loading />
  const c = data.case
  return (
    <>
      <header className="page-head"><div className="who-head"><i className={`tile big ${c.category}`}><Icon name={c.category} size={34} /></i><div><h1>{c.title}</h1><p>{t(`${CATEGORY[c.category]}, opened ${fmtDay(c.createdAt)}.`, `${CATEGORY[c.category]}, ${fmtDay(c.createdAt)} ko khula.`)} Reference {c.ref}{c.isTest && ' (test data)'}</p></div></div></header>
      <div className="two-col">
        <section className="block"><h2>Suspect accounts</h2>
          <ul className="people">{data.conversations.map(v => <li key={v.id}><Face a={v.account} /><span><Link to={`/conversations/${v.id}`}><b>{v.account.handle}</b></Link><small><On p={v.account.platform} />{plural(v.messageCount, 'message')}, {plural(v.findingCount, 'detail')}{v.lastMessage && `, ${ago(v.lastMessage.at)}`}</small></span><Status s={v.status} /><Link to={`/accounts/${v.accountId}`} className="btn small ghost">Profile</Link></li>)}</ul><Files id={id} list={data.exports} /></section>
        <aside className="block"><h2>Background</h2><p>{c.background || t('No background was given.', 'Koi background nahi diya gaya.')}</p>{c.priorRefs && <><h3>{t('Earlier references', 'Purane references')}</h3><p>{c.priorRefs}</p></>}<Remarks id={id} list={data.remarks} /></aside>
      </div>
    </>
  )
}

const MAKE: [ExportKind, string, string][] = [['bundle', t('Full evidence pack', 'Poora saboot pack'), t('ZIP: original chat, report, tables and activity log in separate folders', 'ZIP: asli chat, report, tables aur activity log alag folders mein')], ['pdf', 'Report', t('PDF: to read and print', 'PDF: padhne aur print karne ke liye')], ['xlsx', t('All tables', 'Sab tables'), t('Excel: details, links, messages and log', 'Excel: details, links, messages aur log')], ['csv', t('Details only', 'Sirf details'), t('CSV: phone numbers, UPI IDs, websites and names', 'CSV: phone number, UPI ID, website aur naam')]]
const size = (n: number) => n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.ceil(n / 1000)} KB`
function Files({ id, list }: { id: number; list: ExportRecord[] }) {
  const can = useCan(), { busy, error, act } = useAction(), [making, setMaking] = useState<ExportKind | null>(null)
  const make = (kind: ExportKind) => act(async () => { setMaking(kind); try { const e = await api<ExportRecord>(`/cases/${id}/exports`, { method: 'POST', body: { kind } }); location.assign(`/api/exports/${e.id}`) } finally { setMaking(null) } })
  return can || list.length ? <section className="files"><h2 className="loose">{t('Report and files', 'Report aur files')}</h2>
    {can && <div className="group">{MAKE.map(([k, name, note]) => <button key={k} className="item" disabled={busy} onClick={() => make(k)}><span><b>{name}</b><small>{making === k ? t('Making it...', 'Ban raha hai...') : note}</small></span><Icon name="save" /></button>)}</div>}
    {error && <Problem text={error} />}
    {list.length > 0 && <><h3>{t('Files made earlier', 'Pehle bani files')}</h3><ul className="made">{list.map(e => <li key={e.id}><a href={`/api/exports/${e.id}`}>{e.name}</a><small>{fmtFull(e.at)}, {size(e.bytes)}, {e.actor}</small><code title="SHA-256">{e.sha256}</code></li>)}</ul></>}</section> : null
}
function Remarks({ id, list }: { id: number; list: CaseDetail['remarks'] }) {
  const can = useCan(), { busy, error, act } = useAction(), [text, setText] = useState('')
  return <><h2 className="loose">Remarks</h2>{list.length > 0 && <ul className="made">{list.map(r => <li key={r.id}><p>{r.text}</p><small>{r.actor}, {fmtFull(r.at)}</small></li>)}</ul>}{!can && !list.length && <p className="quiet">{t('No remarks yet.', 'Abhi koi remark nahi.')}</p>}
    {can && <><form className="remark" onSubmit={e => { e.preventDefault(); void act(() => api(`/cases/${id}/remarks`, { method: 'POST', body: { text } })).then(ok => { if (ok) setText('') }) }}><textarea aria-label={t('New remark', 'Naya remark')} rows={3} value={text} onChange={e => setText(e.target.value)} placeholder={t('What you saw, or what to do next', 'Jo aapne dekha ya aage karna hai')} /><button className="btn small" disabled={busy || !text.trim()}>{t('Add remark', 'Remark jodein')}</button></form>
    <p className="quiet">{t('A remark cannot be changed or removed later. It appears in the report.', 'Remark baad mein badla ya hataya nahi ja sakta. Report mein aata hai.')}</p></>}{error && <Problem text={error} />}</>
}

interface Row { platform: Platform; handle: string }
export function NewCase() {
  const [rows, setRows] = useState<Row[]>([{ platform: 'telegram', handle: '' }])
  const { busy, error, act } = useAction()
  const set = (i: number, p: Partial<Row>) => setRows(rows.map((r, k) => k === i ? { ...r, ...p } : r))
  const in14 = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10)
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget), s = (k: string) => String(f.get(k) ?? '')
    void act(async () => {
      const r = await api<{ id: number }>('/cases', { method: 'POST', body: {
        ref: s('ref'), title: s('title'), category: s('category'), background: s('background'), priorRefs: s('prior'), accounts: rows, isTest: f.get('test') === 'on',
        scope: { objective: s('objective'), maxReplies: Number(s('max')), expiresAt: new Date(s('until') + 'T23:59:59').toISOString(), topics: s('topics').split('\n').map(t => t.trim()).filter(Boolean) } } })
      go(`/cases/${r.id}`)
    })
  }
  return (
    <>
      <header className="page-head"><div><h1>{t('New case', 'Naya case')}</h1><p>{t('Creating a case sends nothing. You approve each chat separately.', 'Case banane se koi message nahi jaata. Har chat aap alag se approve karte hain.')}</p></div></header>
      <form className="form case-form" onSubmit={save}>
        <fieldset><legend>{t('What was reported', 'Kya report hua')}</legend>
          <div className="two"><label>{t('Case or complaint reference', 'Case ya complaint reference')}<input name="ref" required placeholder="TEST-2026-060" /></label><label>{t('Suspected type of fraud', 'Kis tarah ka fraud lagta hai')}<select name="category" defaultValue="investment">{(Object.keys(CATEGORY) as FraudCategory[]).map(k => <option key={k} value={k}>{k === 'other' ? t('Another financial fraud', 'Koi aur financial fraud') : CATEGORY[k]}</option>)}</select></label></div>
          <label>Title<input name="title" required /></label><label>Background<textarea name="background" rows={3} /></label><label>{t('References of earlier complaints', 'Purani complaints ke reference')}<input name="prior" /></label></fieldset>
        <fieldset><legend>Suspect accounts</legend>
          {rows.map((r, i) => <div className="acc-row" key={i}><label>Platform<select value={r.platform} onChange={e => set(i, { platform: e.target.value as Platform })}>{(Object.keys(PLATFORM) as Platform[]).map(p => <option key={p} value={p}>{PLATFORM[p]}</option>)}</select></label>
            <label>{r.platform === 'web' ? t('Website address', 'Website ka address') : t('Username, number or profile', 'Username, number ya profile')}<input value={r.handle} required onChange={e => set(i, { handle: e.target.value })} /></label>
            {rows.length > 1 && <button type="button" className="btn ghost" aria-label={`Remove account ${i + 1}`} onClick={() => setRows(rows.filter((_, k) => k !== i))}><Icon name="cross" /></button>}</div>)}
          <button type="button" className="btn small" onClick={() => setRows([...rows, { platform: 'instagram', handle: '' }])}><Icon name="plus" size={15} />{t('Add another account', 'Ek aur account jodein')}</button></fieldset>
        <fieldset><legend>{t('What the AI may do', 'AI kya kar sakta hai')}</legend>
          <label>{t('What should Dor find out?', 'Kya pata karna hai?')}<textarea name="objective" rows={2} required placeholder={t('Find out where the money goes.', 'Paisa kahan jaata hai, ye pata karo.')} /></label>
          <div className="two"><label>{t('Maximum replies', 'Zyada se zyada kitne reply')}<input name="max" type="number" min={1} max={200} defaultValue={20} required /></label><label>{t('End date', 'Kis din band ho')}<input name="until" type="date" defaultValue={in14} required /></label></div>
          <label>{t('Allowed topics, one per line', 'Kin baaton par bol sakta hai, har line mein ek')}<textarea name="topics" rows={3} /></label>
          <p className="quiet">{t('It never asks for passwords or OTPs, never sends money, and never talks to an account that is not listed here.', 'Ye password ya OTP kabhi nahi maangta, paisa kabhi nahi bhejta, aur jo account yahan nahi hai usse kabhi baat nahi karta.')}</p>
          <label className="check"><input type="checkbox" name="test" defaultChecked />{t('This is a test case with invented accounts', 'Ye test case hai, accounts banaye hue hain')}</label></fieldset>
        {error && <Problem text={error} />}
        <div className="row-end"><Link to="/cases" className="btn">{t('Cancel', 'Rehne dein')}</Link><button className="btn primary" disabled={busy}>{t('Create case', 'Case banayein')}</button></div>
      </form>
    </>
  )
}
