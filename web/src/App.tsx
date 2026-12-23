import { useEffect } from 'react'
import type { Overview } from '../../shared/types.ts'
import { useData } from './api.ts'
import { Icon } from './icons.tsx'
import { Link, usePath } from './router.tsx'
import { ThemeToggle } from './theme.tsx'
import { Today } from './pages/Today.tsx'
import { Cases, CasePage, NewCase } from './pages/Cases.tsx'
import { ConversationPage } from './pages/Conversation.tsx'
import { Matches } from './pages/Matches.tsx'
import { AccountPage } from './pages/Account.tsx'
import { Connections } from './pages/Connections.tsx'
import { RecordPage } from './pages/Record.tsx'
import { Empty } from './ui.tsx'

const NAV = [
  { to: '/', icon: 'today', label: 'Today', also: ['/conversations'] }, { to: '/cases', icon: 'cases', label: 'Cases', also: [] },
  { to: '/matches', icon: 'matches', label: 'Matches', also: ['/accounts'] }, { to: '/connections', icon: 'connections', label: 'Platforms', also: [] },
  { to: '/record', icon: 'record', label: 'Record', also: [] },
]

export function App() {
  const path = usePath().split('?')[0]
  const o = useData<Overview>('/overview')
  const seg = path.split('/').filter(Boolean)
  const id = Number(seg[1])
  let page = <Empty title="This page does not exist"><Link to="/" className="btn">Go to Today</Link></Empty>, title = 'Not found'
  if (!seg.length) { page = <Today o={o.data} error={o.error} />; title = 'Today' }
  else if (seg[0] === 'cases' && seg[1] === 'new') { page = <NewCase />; title = 'New case' }
  else if (seg[0] === 'cases' && id) { page = <CasePage key={id} id={id} />; title = 'Case' }
  else if (seg[0] === 'cases' && !seg[1]) { page = <Cases />; title = 'Cases' }
  else if (seg[0] === 'conversations' && id) { page = <ConversationPage key={id} id={id} />; title = 'Conversation' }
  else if (seg[0] === 'accounts' && id) { page = <AccountPage key={id} id={id} />; title = 'Account profile' }
  else if (seg[0] === 'matches') { page = <Matches />; title = 'Matches' }
  else if (seg[0] === 'connections') { page = <Connections />; title = 'Platforms' }
  else if (seg[0] === 'record') { page = <RecordPage />; title = 'Record' }
  useEffect(() => { document.title = `${title} · Dor` }, [title])
  const pending = o.data?.counts.pendingMatches ?? 0
  return (
    <div className="shell">
      <a className="skip" href="#main">Skip to content</a>
      <nav className="side" aria-label="Main">
        <Link to="/" className="brand"><img src="/mark.svg" alt="" width="30" height="30" /><span>Dor</span></Link>
        <ul>{NAV.map(n => {
          const on = n.to === '/' ? path === '/' || n.also.some(a => path.startsWith(a)) : path.startsWith(n.to) || n.also.some(a => path.startsWith(a))
          return <li key={n.to}><Link to={n.to} aria-current={on ? 'page' : undefined}><Icon name={n.icon} /><span>{n.label}</span>{n.to === '/matches' && pending > 0 && <b className="count" aria-label={`${pending} to review`}>{pending}</b>}</Link></li>
        })}</ul>
        <div className="side-foot"><ThemeToggle /></div>
      </nav>
      <main id="main" tabIndex={-1}><div className="page" key={path}>{page}</div></main>
    </div>
  )
}
