import { useEffect } from 'react'
import type { Overview } from '../../shared/types.ts'
import { useData } from './api.ts'
import { Header } from './Header.tsx'
import { Link, usePath } from './router.tsx'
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
  const path = usePath().split('?')[0]
  const first = path === '/'
  useEffect(() => { if (first) document.title = 'Dor: evidence from scam chats' }, [first])
  return <><a className="skip" href="#main">Skip to content</a>{first ? <Landing /> : <Product path={path} />}</>
}

function Product({ path }: { path: string }) {
  const o = useData<Overview>('/overview')
  const seg = path.split('/').filter(Boolean)
  const id = Number(seg[1])
  let page = <Empty title="This page does not exist"><Link to="/dashboard" className="btn">Go to the dashboard</Link></Empty>, title = 'Not found'
  if (seg[0] === 'dashboard') { page = <Dashboard o={o.data} error={o.error} />; title = 'Dashboard' }
  else if (seg[0] === 'cases' && seg[1] === 'new') { page = <NewCase />; title = 'New case' }
  else if (seg[0] === 'cases' && id) { page = <CasePage key={id} id={id} />; title = 'Case' }
  else if (seg[0] === 'cases' && !seg[1]) { page = <Cases />; title = 'Cases' }
  else if (seg[0] === 'conversations' && id) { page = <ConversationPage key={id} id={id} />; title = 'Conversation' }
  else if (seg[0] === 'accounts' && id) { page = <AccountPage key={id} id={id} />; title = 'Account profile' }
  else if (seg[0] === 'matches') { page = <Matches />; title = 'Linked accounts' }
  else if (seg[0] === 'connections') { page = <Connections />; title = 'Platforms' }
  else if (seg[0] === 'record') { page = <RecordPage />; title = 'Activity log' }
  useEffect(() => { document.title = `${title} · Dor` }, [title])
  return (
    <>
      <Header path={path} pending={o.data?.counts.pendingMatches ?? 0} />
      <main id="main" tabIndex={-1}><div className="page" key={path}>{page}</div></main>
    </>
  )
}
