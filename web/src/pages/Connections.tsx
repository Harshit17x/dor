import type { Outside, Overview, Platform } from '../../../shared/types.ts'
import { useRef } from 'react'
import { api, useData } from '../api.ts'
import { KEY, say } from '../labels.ts'
import { Icon } from '../icons.tsx'
import { Logo } from '../Logo.tsx'
import { useMe } from '../me.tsx'
import { Loading, Problem, Switch, useAction } from '../ui.tsx'
import { t } from '../lang.tsx'
const S = { connected: 'Connected', restricted: t('Test only', 'Sirf test'), pending: t('Not connected', 'Connected nahi'), error: 'Error' }
const F = { ready: t('Working', 'Chal raha hai'), built: t('Built, not run live', 'Bana hai, live nahi chala'), planned: t('Not built yet', 'Abhi bana nahi'), not_supported: t('The platform does not offer this', 'Platform ye nahi deta') }

export function Connections() {
  const { data, error } = useData<Overview>('/overview'), admin = useMe()?.role === 'admin'
  if (!data) return error ? <Problem text={error} /> : <Loading />
  const live = data.connections.filter(x => x.status === 'connected').length
  return (
    <>
      <header className="page-head"><div><h1>Platforms</h1><p>{t(`${live} of ${data.connections.length} connected. A platform counts as connected only after it has received a real message and answered it.`, `${data.connections.length} mein se ${live} connected. Platform tabhi connected maana jaata hai jab usne asli message lekar uska jawab diya ho.`)}</p></div></header>
      {admin ? <Managed o={data} /> : <List o={data} />}
    </>
  )
}
function Managed({ o }: { o: Overview }) {
  const { data, error: failed, reload } = useData<Outside>('/admin/outside'), { busy, error, act } = useAction()
  if (!data) return failed ? <Problem text={failed} /> : <Loading />
  const turn = (name: 'live' | 'web', on: boolean) => act(() => api('/admin/outside', { method: 'POST', body: { name, on } })).then(reload)
  return <><div className="group outs">
    <Switch label="Live platforms" note={t('When off, no message comes in or goes out', 'Band karne par koi message na aayega, na jayega')} on={data.live} disabled={busy} onChange={() => turn('live', !data.live)} />
    <Switch label={t('Website visits', 'Website kholna')} note={t('When off, the browser opens no website', 'Band karne par browser koi website nahi kholega')} on={data.web} disabled={busy} onChange={() => turn('web', !data.web)} /></div>
    <p className="quiet outs-note">{t('The AI runs on this computer. Dor sends no chats to an outside AI company.', 'AI isi computer par chalta hai. Dor chat kisi bahar ki AI company ko nahi bhejta.')}</p>
    {error && <Problem text={say(error)} />}{data.problem && <Problem text={say(data.problem)} />}
    <List o={o} out={data} reload={reload} /></>
}
const List = ({ o, out, reload }: { o: Overview; out?: Outside; reload?: () => void }) => (
  <ul className="plats">{o.connections.map(c => (
    <li key={c.platform}><details><summary><Logo p={c.platform} size={46} /><span><b>{c.name}</b><small>{say(c.summary)}</small></span><span className={`plug ${c.status}`}><i />{S[c.status]}</span><Icon name="down" size={20} /></summary>
      <div className="plat"><div><h3>{t('What it needs', 'Kya chahiye')}</h3><ul className="plain">{c.needs.map(n => <li key={n}>{n}</li>)}</ul></div>
        <div><h3>{t('What it can do', 'Kya kar sakta hai')}</h3><dl>{c.functions.map(f => <div key={f.name}><dt>{say(f.name)}</dt><dd>{F[f.state]}</dd></div>)}<div><dt>{t('Send the first message', 'Pehla message bhejna')}</dt><dd>{c.canStart ? t('Allowed by the platform', 'Platform allow karta hai') : t('No, they must write first', 'Nahi, pehle wo likhenge')}</dd></div></dl></div>
        {out && c.platform !== 'web' && <Keys p={c.platform} out={out} reload={reload!} />}</div></details></li>))}</ul>
)
/** Keys go in and never come back out: the page only learns which ones are filled. */
function Keys({ p, out, reload }: { p: Platform; out: Outside; reload: () => void }) {
  const { busy, error, act } = useAction(), form = useRef<HTMLFormElement>(null), k = out.platforms.find(x => x.platform === p)!
  return <form ref={form} className="form keys" autoComplete="off" onSubmit={async e => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); if (await act(() => api(`/admin/keys/${p}`, { method: 'POST', body: f }))) { form.current?.reset(); reload() } }}>
    <h3>Keys</h3><p className="quiet">{k.from === 'saved' ? t('The keys are saved encrypted. They are never shown here again.', 'Keys encrypt karke save hain. Yahan wapas nahi dikhtin.') : k.from === 'env' ? t('The keys in the .env file are in use. Keys entered here will replace them.', 'Abhi .env file ki keys chal rahi hain. Yahan bharenge to ye chalengi.') : t('Keys are encrypted when saved and never shown again.', 'Save karne par keys encrypt hoti hain aur wapas nahi dikhtin.')}</p>
    {k.keys.map(x => <label key={x.name}>{KEY[x.name] ?? x.name}{x.optional && t(' (optional)', ' (zaroori nahi)')}<input name={x.name} type="password" autoComplete="new-password" spellCheck={false} placeholder={x.set ? t('Filled in. Enter a new one to change it', 'Bhari hui hai. Badalni ho to nayi likhein') : t('Empty', 'Khaali')} /></label>)}
    {error && <Problem text={say(error)} />}
    <div className="row-end">{(k.from === 'saved' || out.problem) && <button type="button" className="btn danger" disabled={busy} onClick={() => act(() => api(`/admin/keys/${p}`, { method: 'DELETE' })).then(reload)}>{t('Remove saved keys', 'Save ki hui keys hatayein')}</button>}<button className="btn primary" disabled={busy}>{t('Save and connect', 'Save karke connect karein')}</button></div></form>
}
