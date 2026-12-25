import { useState, type FormEvent, type ReactNode } from 'react'
import type { Me } from '../../../shared/types.ts'
import { api } from '../api.ts'
import { Mark } from '../Cast.tsx'
import { say } from '../labels.ts'
import { Link } from '../router.tsx'
import { ThemeToggle } from '../theme.tsx'
import { Problem, useAction } from '../ui.tsx'
import { LangToggle, t } from '../lang.tsx'

/** Asks for a new password twice, so a typing slip cannot lock anyone out. */
export const Twice = ({ label = 'Password' }: { label?: string }) => <>
  <label>{label}<input name="password" type="password" autoComplete="new-password" minLength={10} maxLength={200} required /><small className="quiet">{t('At least 10 characters. Do not use your name.', 'Kam se kam 10 characters. Naam mat likhein.')}</small></label>
  <label>{t('Same password again', 'Wahi password phir se')}<input name="again" type="password" autoComplete="new-password" required /></label></>
export const read = (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; return f }
export const agree = (f: Record<string, string>) => { if (f.password !== f.again) throw new Error(t('The two passwords are different.', 'Dono password alag hain.')) }

/** The way in: first-time setup, signing in, or replacing a password an admin chose. */
export function Door({ me, done }: { me: Me; done: () => void }) {
  const { busy, error, act } = useAction(), [sent, setSent] = useState(false)
  const kind = me.setup ? 'setup' : me.user ? 'password' : 'signin'
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    const f = read(e)
    if (await act(async () => { if (kind !== 'signin') agree(f); await api(`/${kind}`, { method: 'POST', body: f }) })) { setSent(true); done() }
  }
  const T: Record<typeof kind, [string, ReactNode, string]> = {
    setup: [t('Create the first admin', 'Pehla admin banayein'), t('The admin adds other people and connects platforms. This name will show in the activity log.', 'Admin baaki logon ko jodta hai aur platforms connect karta hai. Activity log mein yahi naam dikhega.'), t('Start Dor', 'Dor shuru karein')],
    signin: [t('Sign in', 'Sign in karein'), t('Your name is saved with everything you do.', 'Aapke har kaam par aapka naam save hota hai.'), 'Sign in'],
    password: [t('Set your password', 'Apna password banayein'), t('An admin gave you the old password. Only you should know the new one.', 'Purana password admin ne diya tha. Naya sirf aapko pata hona chahiye.'), t('Save password', 'Password save karein')],
  }
  return (
    <div className="door"><header><Link to="/" className="brand" aria-label="Dor, main page"><Mark size={34} /><b>Dor <small lang="hi">डोर</small></b></Link><LangToggle /><ThemeToggle /></header>
      <main id="main" tabIndex={-1}><form className="form" key={kind} onSubmit={submit}>
        <div><h1>{T[kind][0]}</h1><p>{T[kind][1]}</p></div>
        {kind === 'setup' && me.needsCode && <label>Setup code<input name="code" autoComplete="off" required /><small className="quiet">{t('It is printed where Dor was started.', 'Jahan Dor start kiya, wahan likha hai.')}</small></label>}
        {kind !== 'password' && <label>{t('Name', 'Naam')}<input name="name" autoComplete="username" autoCapitalize="none" maxLength={40} required autoFocus /></label>}
        {kind === 'password' && <label>{t('Current password', 'Abhi ka password')}<input name="old" type="password" autoComplete="current-password" required autoFocus /></label>}
        {kind === 'signin' ? <label>Password<input name="password" type="password" autoComplete="current-password" required /></label> : <Twice label={kind === 'password' ? t('New password', 'Naya password') : 'Password'} />}
        {error && <Problem text={say(error)} />}
        <button className="btn primary big" disabled={busy || sent}>{busy ? t('Please wait...', 'Ruk jaiye...') : T[kind][2]}</button>
        {kind === 'signin' && <p className="quiet">{t('Forgot your password? An admin can give you a new one.', 'Password bhool gaye? Admin naya de sakta hai.')}</p>}
      </form></main></div>
  )
}
