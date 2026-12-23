import { useState, type FormEvent } from 'react'
import type { Case, CaseSummary, ConversationSummary, FraudCategory, Platform } from '../../../shared/types.ts'
import { api, useData } from '../api.ts'
import { ago, CATEGORY, fmtDay, PLATFORM, plural } from '../labels.ts'
import { Icon, Weave } from '../icons.tsx'
import { go, Link } from '../router.tsx'
import { Empty, Loading, On, Problem, Status, TestTag, useAction } from '../ui.tsx'

export function Cases() {
  const { data, error } = useData<CaseSummary[]>('/cases')
  if (!data) return error ? <Problem text={error} /> : <Loading />
  return (
    <>
      <header className="page-head"><h1>Cases</h1><Link to="/cases/new" className="btn primary"><Icon name="plus" />New case</Link></header>
      {!data.length && <Empty title="No cases yet"><p>A case holds the accounts to engage and the limits you approve.</p></Empty>}
      <ul className="case-grid">{data.map(c => (
        <li key={c.id}><Link to={`/cases/${c.id}`} className="case-card">
          <img src={`/photos/${c.category}.jpg`} alt="" loading="lazy" />
          <div><p className="ref mono">{c.ref}{c.isTest && <TestTag />}</p><h2>{c.title}</h2><p className="quiet">{CATEGORY[c.category]}, opened {fmtDay(c.createdAt)}</p>
            <p className="case-nums"><span>{plural(c.conversations, 'conversation')}</span><span>{plural(c.findings, 'finding')}</span>{c.pendingMatches > 0 && <b>{plural(c.pendingMatches, 'match', 'matches')} to review</b>}</p>
            <p className="case-on">{c.platforms.map(p => <span key={p} title={PLATFORM[p]}><Icon name={p} size={16} /><span className="sr">{PLATFORM[p]}</span></span>)}</p></div>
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
      <header className="hero small"><img src={`/photos/${c.category}.jpg`} alt="" /><div className="hero-text"><p className="mono">{c.ref}</p><h1>{c.title}</h1><p>{CATEGORY[c.category]}, opened {fmtDay(c.createdAt)}{c.isTest && '. Test data'}</p></div></header>
      <div className="two-col">
        <section className="card"><h2>Accounts in this case</h2>
          <ul className="people">{data.conversations.map(v => <li key={v.id}><Weave seed={v.account.handle} /><span><Link to={`/conversations/${v.id}`}><b>{v.account.handle}</b></Link><small><On p={v.account.platform} />{plural(v.messageCount, 'message')}, {plural(v.findingCount, 'finding')}{v.lastMessage && `, ${ago(v.lastMessage.at)}`}</small></span><Status s={v.status} /><Link to={`/accounts/${v.accountId}`} className="btn small ghost">Profile</Link></li>)}</ul></section>
        <aside className="card"><h2>Background</h2><p>{c.background || 'No background was given.'}</p>{c.priorRefs && <><h3>Earlier references</h3><p className="mono">{c.priorRefs}</p></>}</aside>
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
      <header className="page-head"><h1>New case</h1></header>
      <form className="form case-form" onSubmit={save}>
        <fieldset className="card"><legend>What was reported</legend>
          <div className="two"><label>Case or complaint reference<input name="ref" required placeholder="TEST-2026-060" /></label><label>Suspected type<select name="category" defaultValue="investment">{(Object.keys(CATEGORY) as FraudCategory[]).map(k => <option key={k} value={k}>{k === 'other' ? 'Other financial fraud' : CATEGORY[k]}</option>)}</select></label></div>
          <label>Title<input name="title" required /></label><label>Background<textarea name="background" rows={3} /></label><label>Earlier complaint references<input name="prior" /></label></fieldset>
        <fieldset className="card"><legend>Accounts to engage</legend>
          {rows.map((r, i) => <div className="acc-row" key={i}><label>Platform<select value={r.platform} onChange={e => set(i, { platform: e.target.value as Platform })}>{(Object.keys(PLATFORM) as Platform[]).map(p => <option key={p} value={p}>{PLATFORM[p]}</option>)}</select></label>
            <label>{r.platform === 'web' ? 'Website address' : 'Username, number or profile'}<input value={r.handle} required onChange={e => set(i, { handle: e.target.value })} /></label>
            {rows.length > 1 && <button type="button" className="btn ghost" aria-label={`Remove account ${i + 1}`} onClick={() => setRows(rows.filter((_, k) => k !== i))}><Icon name="cross" /></button>}</div>)}
          <button type="button" className="btn small" onClick={() => setRows([...rows, { platform: 'instagram', handle: '' }])}><Icon name="plus" size={15} />Add another account</button></fieldset>
        <fieldset className="card"><legend>What the AI may do</legend>
          <label>Objective<textarea name="objective" rows={2} required placeholder="Learn where payments are sent." /></label>
          <div className="two"><label>AI reply limit<input name="max" type="number" min={1} max={200} defaultValue={20} required /></label><label>Approval ends<input name="until" type="date" defaultValue={in14} required /></label></div>
          <label>Permitted topics, one per line<textarea name="topics" rows={3} /></label>
          <p className="quiet">It never asks for passwords or OTPs, never pays, and never contacts an account that is not listed here.</p>
          <label className="check"><input type="checkbox" name="test" defaultChecked />This is a test case with invented accounts</label></fieldset>
        {error && <Problem text={error} />}
        <div className="row-end"><Link to="/cases" className="btn">Cancel</Link><button className="btn primary" disabled={busy}>Create case</button></div>
      </form>
    </>
  )
}
