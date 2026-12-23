import { useState, type FormEvent } from 'react'
import type { Case, CaseSummary, ConversationSummary, FraudCategory, Platform } from '../../../shared/types.ts'
import { api, useData } from '../api.ts'
import { ago, CATEGORY, fmtDay, PLATFORM, plural } from '../labels.ts'
import { Face } from '../Cast.tsx'
import { Icon } from '../icons.tsx'
import { Logo } from '../Logo.tsx'
import { go, Link } from '../router.tsx'
import { Empty, Loading, On, Problem, Status, TestTag, useAction } from '../ui.tsx'

export function Cases() {
  const { data, error } = useData<CaseSummary[]>('/cases')
  if (!data) return error ? <Problem text={error} /> : <Loading />
  return (
    <>
      <header className="page-head"><div><h1>Cases</h1><p>One case for each complaint. A case holds the suspect accounts and the limits you set.</p></div><Link to="/cases/new" className="btn primary">New case</Link></header>
      {!data.length && <Empty title="No cases yet"><p>Create one to add a suspect account.</p></Empty>}
      <ul className="case-grid">{data.map(c => (
        <li key={c.id}><Link to={`/cases/${c.id}`} className="case-card">
          <i className={`tile big ${c.category}`}><Icon name={c.category} size={30} /></i>
          <h2>{c.title}</h2><p className="quiet">{CATEGORY[c.category]}, opened {fmtDay(c.createdAt)}</p>
          <p className="case-nums"><span><b>{c.conversations}</b> {c.conversations === 1 ? 'chat' : 'chats'}</span><span><b>{c.findings}</b> details</span>{c.pendingMatches > 0 && <span className="todo">{plural(c.pendingMatches, 'link')} to review</span>}</p>
          <p className="case-foot"><span>{c.ref}{c.isTest && <TestTag />}</span><span className="stackd">{c.platforms.map(p => <span key={p} title={PLATFORM[p]}><Logo p={p} size={28} /><span className="sr">{PLATFORM[p]}</span></span>)}</span></p>
        </Link></li>))}</ul>
    </>
  )
}

export function CasePage({ id }: { id: number }) {
  const { data, error } = useData<{ case: Case; conversations: ConversationSummary[] }>(`/cases/${id}`)
  if (!data) return error ? <Problem text={error} /> : <Loading />
  const c = data.case
  return (
    <>
      <header className="page-head"><div className="who-head"><i className="tile big"><Icon name={c.category} size={34} /></i><div><h1>{c.title}</h1><p>{CATEGORY[c.category]}, opened {fmtDay(c.createdAt)}. Reference {c.ref}{c.isTest && ' (test data)'}</p></div></div></header>
      <div className="two-col">
        <section className="block"><h2>Suspect accounts</h2>
          <ul className="people">{data.conversations.map(v => <li key={v.id}><Face a={v.account} /><span><Link to={`/conversations/${v.id}`}><b>{v.account.handle}</b></Link><small><On p={v.account.platform} />{plural(v.messageCount, 'message')}, {plural(v.findingCount, 'detail')}{v.lastMessage && `, ${ago(v.lastMessage.at)}`}</small></span><Status s={v.status} /><Link to={`/accounts/${v.accountId}`} className="btn small ghost">Profile</Link></li>)}</ul></section>
        <aside className="block"><h2>Background</h2><p>{c.background || 'No background was given.'}</p>{c.priorRefs && <><h3>Earlier references</h3><p>{c.priorRefs}</p></>}</aside>
      </div>
    </>
  )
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
      <header className="page-head"><div><h1>New case</h1><p>Nothing is sent when you create a case. You approve each chat separately.</p></div></header>
      <form className="form case-form" onSubmit={save}>
        <fieldset><legend>What was reported</legend>
          <div className="two"><label>Case or complaint reference<input name="ref" required placeholder="TEST-2026-060" /></label><label>Suspected type<select name="category" defaultValue="investment">{(Object.keys(CATEGORY) as FraudCategory[]).map(k => <option key={k} value={k}>{k === 'other' ? 'Other financial fraud' : CATEGORY[k]}</option>)}</select></label></div>
          <label>Title<input name="title" required /></label><label>Background<textarea name="background" rows={3} /></label><label>Earlier complaint references<input name="prior" /></label></fieldset>
        <fieldset><legend>Suspect accounts</legend>
          {rows.map((r, i) => <div className="acc-row" key={i}><label>Platform<select value={r.platform} onChange={e => set(i, { platform: e.target.value as Platform })}>{(Object.keys(PLATFORM) as Platform[]).map(p => <option key={p} value={p}>{PLATFORM[p]}</option>)}</select></label>
            <label>{r.platform === 'web' ? 'Website address' : 'Username, number or profile'}<input value={r.handle} required onChange={e => set(i, { handle: e.target.value })} /></label>
            {rows.length > 1 && <button type="button" className="btn ghost" aria-label={`Remove account ${i + 1}`} onClick={() => setRows(rows.filter((_, k) => k !== i))}><Icon name="cross" /></button>}</div>)}
          <button type="button" className="btn small" onClick={() => setRows([...rows, { platform: 'instagram', handle: '' }])}><Icon name="plus" size={15} />Add another account</button></fieldset>
        <fieldset><legend>What the AI may do</legend>
          <label>What should it find out?<textarea name="objective" rows={2} required placeholder="Learn where payments are sent." /></label>
          <div className="two"><label>Most replies it may send<input name="max" type="number" min={1} max={200} defaultValue={20} required /></label><label>Stop on<input name="until" type="date" defaultValue={in14} required /></label></div>
          <label>Topics it may talk about, one per line<textarea name="topics" rows={3} /></label>
          <p className="quiet">It never asks for passwords or OTPs, never pays, and never contacts an account that is not listed here.</p>
          <label className="check"><input type="checkbox" name="test" defaultChecked />This is a test case with invented accounts</label></fieldset>
        {error && <Problem text={error} />}
        <div className="row-end"><Link to="/cases" className="btn">Cancel</Link><button className="btn primary" disabled={busy}>Create case</button></div>
      </form>
    </>
  )
}
