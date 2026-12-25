import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { ConversationSummary, Overview } from '../../shared/types.ts'
import { Face, Mark } from './Cast.tsx'
import { Icon } from './icons.tsx'
import { Logo } from './Logo.tsx'
import { useCan, useMe } from './me.tsx'
import { go, Link } from './router.tsx'
import { ThemeToggle } from './theme.tsx'
import { LangToggle, t } from './lang.tsx'

interface Shell { o: Overview | null; panel: boolean; setPanel: (b: boolean) => void; openMenu: () => void }
const Ctx = createContext<Shell>(null!)
export const useShell = () => useContext(Ctx)
/** On the first page the app runs in a frame, so its logo must not open the first page again inside itself. */
export const framed = window.top !== window.self
export const wide = () => innerWidth >= 1100

const line = (c: ConversationSummary) => c.status === 'awaiting_approval' ? t('Waiting for your approval', 'Approve karna baaki hai') : c.status === 'paused' ? t('Paused, ready to resume', 'Ruki hui, chalu karein') : c.held ? t('AI reply held back', 'AI reply roka gaya') : c.lastMessage?.text ?? t('No messages yet', 'Abhi koi message nahi')
export const waits = (c: ConversationSummary) => c.status === 'awaiting_approval' || c.status === 'paused' || c.held

export function Shell({ path, o, children }: { path: string; o: Overview | null; children: ReactNode }) {
  const [panel, setPanel] = useState(wide)
  const [menu, setMenu] = useState(false), can = useCan(), me = useMe()
  useEffect(() => { setMenu(false); if (!wide()) setPanel(false) }, [path])
  useEffect(() => {
    if (!menu) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false) }
    addEventListener('keydown', key); return () => removeEventListener('keydown', key)
  }, [menu])
  const here = (to: string) => path === to || path.startsWith(to + '/') ? 'page' as const : undefined
  const pending = o?.counts.pendingMatches ?? 0
  const find = () => { setMenu(false); if (path !== '/dashboard') go('/dashboard'); setTimeout(() => document.getElementById('find')?.focus({ preventScroll: true }), 60) }
  return (
    <Ctx value={{ o, panel, setPanel, openMenu: () => setMenu(true) }}>
      <div className={`app ${menu ? 'menu' : ''}`}>
        <button className="shade" aria-label={t('Close the menu', 'Menu band karein')} tabIndex={menu ? 0 : -1} onClick={() => setMenu(false)} />
        <aside className="sidebar" aria-label="Chats and pages">
          <div className="side-top">{framed ? <span className="brand"><Mark size={30} /><b>Dor <small lang="hi">डोर</small></b></span> : <Link to="/" className="brand" aria-label="Dor, main page"><Mark size={30} /><b>Dor <small lang="hi">डोर</small></b></Link>}
            <button className="circle" onClick={find} aria-label={t('Search', 'Khojein')} title={t('Search', 'Khojein')}><Icon name="search" size={20} /></button>{can && <Link to="/cases/new" className="circle" aria-label={t('New case', 'Naya case')} title={t('New case', 'Naya case')}><Icon name="plus" size={20} /></Link>}</div>
          <nav className="rows" aria-label="Chats">
            <Link to="/dashboard" className="row" aria-current={here('/dashboard')}><Mark size={42} /><span><b>Dor</b><small className={pending ? 'wait' : ''}>{pending ? t(`${pending} waiting for your decision`, `${pending} faisle aapke liye`) : t('Overview of all chats', 'Saari chats ka haal')}</small></span>{pending > 0 && <i className="dot" />}</Link>
            {o?.conversations.map(c => <Link key={c.id} to={`/conversations/${c.id}`} className="row" aria-current={here(`/conversations/${c.id}`)}><Face a={c.account} size={42} /><span><b>{c.account.handle}</b><small className={waits(c) ? 'wait' : ''}>{line(c)}</small></span>{waits(c) && <i className="dot" />}</Link>)}
          </nav>
          <nav className="links" aria-label="Pages">
            <Link to="/cases" aria-current={here('/cases')}><Icon name="cases" size={20} />Cases</Link>
            <Link to="/matches" aria-current={here('/matches')}><Icon name="matches" size={20} />{t('Linked accounts', 'Jude hue accounts')}{pending > 0 && <b key={pending} className="count" aria-label={t(`${pending} decisions waiting`, `${pending} faisle baaki`)}>{pending}</b>}</Link>
            <Link to="/record" aria-current={here('/record')}><Icon name="record" size={20} />Activity log</Link>
            {me && me.id > 0 && <Link to="/people" aria-current={here('/people')}><Icon name="user" size={20} />{me.role === 'admin' ? t('You and your team', 'Aap aur team') : me.name}</Link>}
          </nav>
          <div className="side-end"><ThemeToggle /><LangToggle /><Link to="/connections" className="btn apps" aria-current={here('/connections')}>Platforms<span><Logo p="telegram" size={22} /><Logo p="instagram" size={22} /><Logo p="whatsapp" size={22} /></span></Link></div>
        </aside>
        <main id="main" tabIndex={-1}>{children}</main>
      </div>
    </Ctx>
  )
}
export const MenuButton = () => { const { openMenu } = useShell(); return <button className="circle menu-btn" onClick={openMenu} aria-label={t('Open the menu', 'Menu kholein')}><Icon name="menu" size={20} /></button> }

/** A chat in the middle, and everything known about it on the right. */
export function Split({ face, name, note, end, children, side }: { face: (size: number) => ReactNode; name: string; note?: ReactNode; end?: ReactNode; children: ReactNode; side: ReactNode }) {
  const { panel, setPanel } = useShell()
  return (
    <div className={`split ${panel ? 'with-side' : ''}`}>
      <section className="mid" aria-label={name}>
        <div className="mid-top"><MenuButton /><h1><button className="who-pill" onClick={() => setPanel(!panel)} aria-expanded={panel} title={panel ? t('Hide details', 'Details chhupayein') : t('Show details', 'Details dekhein')}>{face(28)}{name}</button></h1></div>
        {children}
      </section>
      {panel && <><button className="shade side-shade" aria-label="Close details" onClick={() => setPanel(false)} />
        <aside className="side" aria-label={`About ${name}`}><div className="side-acts">{end}<button className="circle" onClick={() => setPanel(false)} aria-label={t('Close details', 'Details band karein')} title={t('Close details', 'Details band karein')}><Icon name="cross" size={19} /></button></div>
          <div className="side-face">{face(84)}<h2>{name}</h2>{note}</div>{side}</aside></>}
    </div>
  )
}
