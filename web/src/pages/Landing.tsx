import { Kite, Mask } from '../Cast.tsx'
import { Demo } from '../Demo.tsx'
import { Icon } from '../icons.tsx'
import { Logo } from '../Logo.tsx'
import { Orbit } from '../Orbit.tsx'
import { Link } from '../router.tsx'
import { Sky } from '../Sky.tsx'
import { ThemeToggle } from '../theme.tsx'

const COLLECTS = [['phone', 'Phone numbers', 'Every number they ask you to call or WhatsApp.'], ['upi', 'UPI IDs', 'Where they want the money sent.'], ['bank', 'Bank accounts', 'Account numbers and IFSC codes.'], ['url', 'Websites', 'Shops, trading apps and group links.'], ['name', 'Names', 'What they call themselves, even when the story changes.'], ['location', 'Places', 'Cities and addresses they mention.']] as const
const RULES = ['It never starts a chat until an investigator approves it.', 'It never asks for a password, PIN or OTP.', 'It never sends money.', 'It never decides that two accounts are one person. You do.']
const NOW = ['Our own AI model that replies in English, Hindi and Hinglish', 'A safety check on every AI reply', 'Cases, approvals and chat history', 'Finding phone numbers, UPI IDs, websites and names', 'Spotting the same detail on two accounts', 'An activity log that shows if anything was changed']
const NEXT = ['Live Telegram and Instagram', 'Checking suspicious shop websites', 'PDF and Excel reports']

export function Landing() {
  return (
    <div className="landing">
      <header className="nav"><Link to="/" className="brand"><Kite size={34} /><b>Dor</b></Link><nav aria-label="Main"><a href="#how">How it works</a><a href="#ready">What is ready</a><ThemeToggle /><Link to="/dashboard" className="btn primary">Open Dor</Link></nav></header>
      <main id="main" tabIndex={-1}>
        <section className="hero"><Orbit>
          <h1>Let scammers <span className="inline"><Mask seed="@fastgain_desk" size={84} /></span> talk.<br />Keep the evidence.</h1>
          <p>Dor chats with suspected scam accounts for cybercrime investigators, and saves every phone number, UPI ID and website they give away.</p>
          <div className="acts-row"><Link to="/dashboard" className="btn primary big">Open Dor</Link><a href="#how" className="btn big soft">How it works</a></div>
        </Orbit></section>

        <section className="stage" aria-label="The Dor app"><Sky />
          <div className="window"><div className="titlebar"><i /><i /><i /><b>Dor</b><span>The real app with test data. Click around.</span></div><iframe src="/dashboard" title="The Dor app, running with test data" loading="lazy" /></div></section>

        <section className="say"><h2>One place for every scam chat <span className="inline trio"><Logo p="telegram" size={50} /><Logo p="instagram" size={50} /><Logo p="whatsapp" size={50} /></span>. When two accounts <span className="inline"><Mask seed="@stepkart.sale" size={52} /><Mask seed="@neha_hr_tasks" size={52} /></span> give the same UPI ID, Dor tells you.</h2></section>

        <section className="how" id="how"><div className="how-head"><h2>A chat goes in. Evidence comes out.</h2><p>You approve the chat and set its limits. The AI keeps the scammer talking, and each detail is saved with the exact message it came from.</p></div><Demo /></section>

        <section className="stage mid-sky"><Sky /><div className="sheet"><h2>What it collects.</h2><p>If they type it, Dor keeps it.</p><ul>{COLLECTS.map(([k, t, s]) => <li key={k}><i className="tile"><Icon name={k} size={24} /></i><span><b>{t}</b><small>{s}</small></span></li>)}</ul></div></section>

        <section className="cards">
          <div className="pale"><h3>The AI has rules</h3><ul>{RULES.map(r => <li key={r}><Icon name="shield" size={23} />{r}</li>)}</ul></div>
          <div className="pale"><h3>You stay in charge</h3><p>Pause a chat or reply yourself at any moment.</p>
            <div className="mini" aria-hidden="true"><div><span><b>AI replies</b><small>Dor is answering</small></span><i className="switch on" /></div><div><span><b>Chat running</b><small>Pause it at any time</small></span><i className="switch on" /></div></div></div>
        </section>

        <section className="ready" id="ready"><h2>What is ready today.</h2><div><div><h3>Working now, with test data</h3><ul>{NOW.map(x => <li key={x}><Icon name="check" size={20} />{x}</li>)}</ul></div><div className="next"><h3>Being built next</h3><ul>{NEXT.map(x => <li key={x}><i />{x}</li>)}</ul></div></div></section>

        <section className="stage end"><Sky /><div className="end-text"><Kite size={96} /><h2>See it catch one.</h2><Link to="/dashboard" className="btn primary big">Open Dor</Link></div></section>
      </main>
      <footer className="foot"><span>Dor (डोर) is the string that holds a kite.</span><span>All accounts and numbers shown are invented.</span></footer>
    </div>
  )
}
