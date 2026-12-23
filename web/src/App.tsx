import { useCallback, useEffect, useState } from 'react'
import type { Me, Overview, User } from '../../shared/types.ts'
import { api, demo, onLeave, useData } from './api.ts'
import { MeCtx, useMe } from './me.tsx'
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
import { Door } from './pages/Door.tsx'
import { People } from './pages/People.tsx'
import { Empty, Loading, Problem } from './ui.tsx'

export function App() {
  const at = usePath().split('?')[0], path = at === '/' && framed ? '/dashboard' : at
  const first = path === '/'
  useEffect(() => { if (first) document.title = 'Dor: scam chat se saboot' }, [first])
  return <><a className="skip" href="#main">Seedha content par jayein</a>{first ? <Landing /> : demo ? <MeCtx value={VISITOR}><Product path={path} /></MeCtx> : <Gate path={path} />}</>
}
const VISITOR: User = { id: 0, name: 'demo', role: 'viewer', temp: false, off: false, at: '' }

/** Nothing of a case is asked for until the server says who this is. */
function Gate({ path }: { path: string }) {
  const [me, setMe] = useState<Me | null>(null), [error, setError] = useState('')
  const load = useCallback(() => { api<Me>('/me').then(m => { setMe(m); setError('') }, e => setError(e.message)) }, [])
  useEffect(() => { load(); return onLeave(load) }, [load])
  const u = me?.user, open = u && !u.temp
  useEffect(() => { if (me && !open) document.title = 'Sign in · Dor' }, [me, open])
  if (!me) return error ? <div className="door"><main id="main"><Problem text={error} /><button className="btn" onClick={load}>Phir se koshish karein</button></main></div> : <Loading />
  return open ? <MeCtx value={u}><Product path={path} /></MeCtx> : <Door key={`${me.setup}${!!u}`} me={me} done={load} />
}

function Product({ path }: { path: string }) {
  const o = useData<Overview>('/overview'), me = useMe()!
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
  else if (seg[0] === 'people' && me.id > 0) { page = <People />; title = 'Aap aur team' }
  useEffect(() => { document.title = `${title} · Dor` }, [title])
  return <Shell path={path} o={o.data}>{chat ? page : <div className="pane" key={path}><MenuButton /><div className="page">{page}</div></div>}</Shell>
}
