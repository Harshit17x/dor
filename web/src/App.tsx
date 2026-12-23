import { useEffect } from 'react'
import type { Overview } from '../../shared/types.ts'
import { useData } from './api.ts'
import { Link, usePath } from './router.tsx'
import { framed, MenuButton, Shell } from './Shell.tsx'
import { Landing } from './pages/Landing.tsx'
import { Dashboard } from './pages/Dashboard.tsx'
import { Cases, CasePage, NewCase } from './pages/Cases.tsx'
import { ConversationPage } from './pages/Conversation.tsx'
import { Matches } from './pages/Matches.tsx'
import { AccountPage } from './pages/Account.tsx'
import { Connections } from './pages/Connections.tsx'
import { RecordPage } from './pages/Record.tsx'
import { Empty } from './ui.tsx'

export function App() {
  const at = usePath().split('?')[0], path = at === '/' && framed ? '/dashboard' : at
  const first = path === '/'
  useEffect(() => { if (first) document.title = 'Dor: scam chat se saboot' }, [first])
  return <><a className="skip" href="#main">Seedha content par jayein</a>{first ? <Landing /> : <Product path={path} />}</>
}

function Product({ path }: { path: string }) {
  const o = useData<Overview>('/overview')
  const seg = path.split('/').filter(Boolean)
  const id = Number(seg[1])
  let page = <Empty title="Ye page nahi hai"><Link to="/dashboard" className="btn">Dor par jayein</Link></Empty>, title = 'Nahi mila', chat = false
  if (seg[0] === 'dashboard') { page = <Dashboard o={o.data} error={o.error} />; title = 'Haal'; chat = true }
  else if (seg[0] === 'conversations' && id) { page = <ConversationPage key={id} id={id} />; title = 'Chat'; chat = true }
  else if (seg[0] === 'cases' && seg[1] === 'new') { page = <NewCase />; title = 'Naya case' }
  else if (seg[0] === 'cases' && id) { page = <CasePage key={id} id={id} />; title = 'Case' }
  else if (seg[0] === 'cases' && !seg[1]) { page = <Cases />; title = 'Cases' }
  else if (seg[0] === 'accounts' && id) { page = <AccountPage key={id} id={id} />; title = 'Account profile' }
  else if (seg[0] === 'matches') { page = <Matches />; title = 'Jude hue accounts' }
  else if (seg[0] === 'connections') { page = <Connections />; title = 'Platforms' }
  else if (seg[0] === 'record') { page = <RecordPage />; title = 'Activity log' }
  useEffect(() => { document.title = `${title} · Dor` }, [title])
  return <Shell path={path} o={o.data}>{chat ? page : <div className="pane" key={path}><MenuButton /><div className="page">{page}</div></div>}</Shell>
}
