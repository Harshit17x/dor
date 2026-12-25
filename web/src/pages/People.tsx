import { useState } from 'react'
import type { Role, User } from '../../../shared/types.ts'
import { api, leave, useData } from '../api.ts'
import { fmtDay, ROLE, say } from '../labels.ts'
import { useMe } from '../me.tsx'
import { Dialog, Loading, Problem, useAction } from '../ui.tsx'
import { agree, read, Twice } from './Door.tsx'
import { t } from '../lang.tsx'

const ROLES = Object.keys(ROLE) as Role[]
export function People() {
  const me = useMe()!, { busy, error, act } = useAction(), [pw, setPw] = useState(false)
  return (
    <>
      <header className="page-head"><div><h1>{me.name}</h1><p>{ROLE[me.role][0]}. {ROLE[me.role][1]}</p></div><button className="btn" onClick={() => setPw(true)}>{t('Change password', 'Password badlein')}</button><button className="btn" disabled={busy} onClick={() => act(async () => { await api('/signout', { method: 'POST' }); leave() })}>Sign out</button></header>
      {error && <Problem text={say(error)} />}
      {me.role === 'admin' && <Team me={me} />}
      {pw && <NewPassword onClose={() => setPw(false)} />}
    </>
  )
}
function NewPassword({ onClose }: { onClose: () => void }) {
  const { busy, error, act } = useAction()
  return <Dialog title={t('Change password', 'Password badlein')} onClose={onClose}><form className="form" onSubmit={async e => { const f = read(e); if (await act(async () => { agree(f); await api('/password', { method: 'POST', body: f }) })) onClose() }}>
    <label>{t('Current password', 'Abhi ka password')}<input name="old" type="password" autoComplete="current-password" required /></label><Twice label={t('New password', 'Naya password')} />
    <p className="quiet">{t('You will be signed out on other computers.', 'Doosre computer par aap sign out ho jayenge.')}</p>{error && <Problem text={say(error)} />}
    <div className="row-end"><button type="button" className="btn" onClick={onClose}>{t('Cancel', 'Rehne dein')}</button><button className="btn primary" disabled={busy}>{t('Save', 'Save karein')}</button></div></form></Dialog>
}

function Team({ me }: { me: User }) {
  const { data, error: failed } = useData<User[]>('/admin/people'), { busy, error, act } = useAction(), [adding, setAdding] = useState(false), [reset, setReset] = useState<User | null>(null)
  const change = (u: User, body: object) => act(() => api(`/admin/people/${u.id}`, { method: 'PATCH', body }))
  if (!data) return failed ? <Problem text={failed} /> : <Loading />
  return (
    <section className="block"><div className="between"><h2>Team</h2><button className="btn primary small" onClick={() => setAdding(true)}>{t('Add a person', 'Naya insaan jodein')}</button></div>
      {error && <Problem text={say(error)} />}
      <ul className="people team">{data.map(u => <li key={u.id} className={u.off ? 'off' : ''}><i className="tile" aria-hidden="true">{u.name.slice(0, 1).toUpperCase()}</i><span><b>{u.name}{u.id === me.id && t(' (you)', ' (aap)')}</b><small>{u.off ? t('No access', 'Access band hai') : u.temp ? t('Has not set a password yet', 'Abhi apna password nahi banaya') : t(`Since ${fmtDay(u.at)}`, `${fmtDay(u.at)} se`)}</small></span>
        {u.id === me.id ? <span>{ROLE[u.role][0]}</span> : <><select aria-label={t(`What ${u.name} can do`, `${u.name} kya kar sakte hain`)} value={u.role} disabled={busy} onChange={e => change(u, { role: e.target.value })}>{ROLES.map(r => <option key={r} value={r}>{ROLE[r][0]}</option>)}</select>
          <button className="btn small ghost" onClick={() => setReset(u)}>{t('New password', 'Naya password')}</button><button className={`btn small ${u.off ? '' : 'danger'}`} disabled={busy} onClick={() => change(u, { off: !u.off })}>{u.off ? t('Give access', 'Access dein') : t('Remove access', 'Access band')}</button></>}</li>)}</ul>
      {adding && <Dialog title={t('Add a person', 'Naya insaan jodein')} onClose={() => setAdding(false)}><form className="form" onSubmit={async e => { const f = read(e); if (await act(async () => { agree(f); await api('/admin/people', { method: 'POST', body: f }) })) setAdding(false) }}>
        <label>{t('Name', 'Naam')}<input name="name" autoComplete="off" maxLength={40} required autoFocus /></label>
        <fieldset className="roles"><legend>{t('What they can do', 'Kya kar sakte hain')}</legend>{ROLES.map(r => <label key={r}><input type="radio" name="role" value={r} defaultChecked={r === 'investigator'} /><span><b>{ROLE[r][0]}</b><small>{ROLE[r][1]}</small></span></label>)}</fieldset>
        <Twice label={t('First password', 'Pehla password')} /><p className="quiet">{t('They set their own password when they first sign in.', 'Pehli baar sign in karke wo apna password banayenge.')}</p>{error && <Problem text={say(error)} />}
        <div className="row-end"><button type="button" className="btn" onClick={() => setAdding(false)}>{t('Cancel', 'Rehne dein')}</button><button className="btn primary" disabled={busy}>{t('Add', 'Jodein')}</button></div></form></Dialog>}
      {reset && <Dialog title={t(`New password for ${reset.name}`, `${reset.name} ka naya password`)} onClose={() => setReset(null)}><form className="form" onSubmit={async e => { const f = read(e); if (await act(async () => { agree(f); await api(`/admin/people/${reset.id}`, { method: 'PATCH', body: { password: f.password } }) })) setReset(null) }}>
        <Twice /><p className="quiet">{t('They will be signed out now and set their own password next time.', 'Wo abhi sign out ho jayenge aur agli baar apna password banayenge.')}</p>{error && <Problem text={say(error)} />}
        <div className="row-end"><button type="button" className="btn" onClick={() => setReset(null)}>{t('Cancel', 'Rehne dein')}</button><button className="btn primary" disabled={busy}>{t('Save', 'Save karein')}</button></div></form></Dialog>}
    </section>
  )
}
