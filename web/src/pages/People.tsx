import { useState } from 'react'
import type { Role, User } from '../../../shared/types.ts'
import { api, leave, useData } from '../api.ts'
import { fmtDay, ROLE, say } from '../labels.ts'
import { useMe } from '../me.tsx'
import { Dialog, Loading, Problem, useAction } from '../ui.tsx'
import { agree, read, Twice } from './Door.tsx'

const ROLES = Object.keys(ROLE) as Role[]
export function People() {
  const me = useMe()!, { busy, error, act } = useAction(), [pw, setPw] = useState(false)
  return (
    <>
      <header className="page-head"><div><h1>{me.name}</h1><p>{ROLE[me.role][0]}. {ROLE[me.role][1]}</p></div><button className="btn" onClick={() => setPw(true)}>Password badlein</button><button className="btn" disabled={busy} onClick={() => act(async () => { await api('/signout', { method: 'POST' }); leave() })}>Sign out</button></header>
      {error && <Problem text={say(error)} />}
      {me.role === 'admin' && <Team me={me} />}
      {pw && <NewPassword onClose={() => setPw(false)} />}
    </>
  )
}
function NewPassword({ onClose }: { onClose: () => void }) {
  const { busy, error, act } = useAction()
  return <Dialog title="Password badlein" onClose={onClose}><form className="form" onSubmit={async e => { const f = read(e); if (await act(async () => { agree(f); await api('/password', { method: 'POST', body: f }) })) onClose() }}>
    <label>Abhi ka password<input name="old" type="password" autoComplete="current-password" required /></label><Twice label="Naya password" />
    <p className="quiet">Doosre computer par aap sign out ho jayenge.</p>{error && <Problem text={say(error)} />}
    <div className="row-end"><button type="button" className="btn" onClick={onClose}>Rehne dein</button><button className="btn primary" disabled={busy}>Save karein</button></div></form></Dialog>
}

function Team({ me }: { me: User }) {
  const { data, error: failed } = useData<User[]>('/admin/people'), { busy, error, act } = useAction(), [adding, setAdding] = useState(false), [reset, setReset] = useState<User | null>(null)
  const change = (u: User, body: object) => act(() => api(`/admin/people/${u.id}`, { method: 'PATCH', body }))
  if (!data) return failed ? <Problem text={failed} /> : <Loading />
  return (
    <section className="block"><div className="between"><h2>Team</h2><button className="btn primary small" onClick={() => setAdding(true)}>Naya insaan jodein</button></div>
      {error && <Problem text={say(error)} />}
      <ul className="people team">{data.map(u => <li key={u.id} className={u.off ? 'off' : ''}><i className="tile" aria-hidden="true">{u.name.slice(0, 1).toUpperCase()}</i><span><b>{u.name}{u.id === me.id && ' (aap)'}</b><small>{u.off ? 'Access band hai' : u.temp ? 'Abhi apna password nahi banaya' : `${fmtDay(u.at)} se`}</small></span>
        {u.id === me.id ? <span>{ROLE[u.role][0]}</span> : <><select aria-label={`${u.name} kya kar sakte hain`} value={u.role} disabled={busy} onChange={e => change(u, { role: e.target.value })}>{ROLES.map(r => <option key={r} value={r}>{ROLE[r][0]}</option>)}</select>
          <button className="btn small ghost" onClick={() => setReset(u)}>Naya password</button><button className={`btn small ${u.off ? '' : 'danger'}`} disabled={busy} onClick={() => change(u, { off: !u.off })}>{u.off ? 'Access dein' : 'Access band'}</button></>}</li>)}</ul>
      {adding && <Dialog title="Naya insaan jodein" onClose={() => setAdding(false)}><form className="form" onSubmit={async e => { const f = read(e); if (await act(async () => { agree(f); await api('/admin/people', { method: 'POST', body: f }) })) setAdding(false) }}>
        <label>Naam<input name="name" autoComplete="off" maxLength={40} required autoFocus /></label>
        <fieldset className="roles"><legend>Kya kar sakte hain</legend>{ROLES.map(r => <label key={r}><input type="radio" name="role" value={r} defaultChecked={r === 'investigator'} /><span><b>{ROLE[r][0]}</b><small>{ROLE[r][1]}</small></span></label>)}</fieldset>
        <Twice label="Pehla password" /><p className="quiet">Pehli baar sign in karke wo apna password banayenge.</p>{error && <Problem text={say(error)} />}
        <div className="row-end"><button type="button" className="btn" onClick={() => setAdding(false)}>Rehne dein</button><button className="btn primary" disabled={busy}>Jodein</button></div></form></Dialog>}
      {reset && <Dialog title={`${reset.name} ka naya password`} onClose={() => setReset(null)}><form className="form" onSubmit={async e => { const f = read(e); if (await act(async () => { agree(f); await api(`/admin/people/${reset.id}`, { method: 'PATCH', body: { password: f.password } }) })) setReset(null) }}>
        <Twice /><p className="quiet">Wo abhi sign out ho jayenge aur agli baar apna password banayenge.</p>{error && <Problem text={say(error)} />}
        <div className="row-end"><button type="button" className="btn" onClick={() => setReset(null)}>Rehne dein</button><button className="btn primary" disabled={busy}>Save karein</button></div></form></Dialog>}
    </section>
  )
}
