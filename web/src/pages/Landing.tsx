import { Brand } from '../Header.tsx'
import { Demo } from '../Demo.tsx'
import { Badge, Icon } from '../icons.tsx'
import { Link } from '../router.tsx'
import { ThemeToggle } from '../theme.tsx'

const RULES = ['It never starts a chat until an investigator approves it.', 'It never asks for a password, PIN or OTP.', 'It never sends money.', 'It never says two accounts are the same person. An investigator decides that.']
const NOW = ['Cases, approvals and chat history', 'Finding phone numbers, UPI IDs, websites and names in messages', 'Spotting the same detail on two accounts', 'An activity log that shows if anything was changed']
const NEXT = ['Our own trained AI model that writes the replies', 'Live Telegram and Instagram accounts', 'Checking suspicious shop websites', 'PDF and Excel reports']

export function Landing() {
  return (
    <div className="landing">
      <header className="top bare"><Brand to="/" /><div className="top-end"><ThemeToggle /><Link to="/dashboard" className="btn">Open dashboard</Link></div></header>
      <main id="main" tabIndex={-1}>
        <section className="hero">
          <div className="hero-text"><h1>The AI that lets scammers talk, and keeps the evidence.</h1>
            <p>Dor helps cybercrime investigators. It chats with a suspected scam account, saves every phone number, UPI ID and website they give away, and shows when another account uses the same ones.</p>
            <div className="hero-acts"><Link to="/dashboard" className="btn primary big">Open the dashboard<Icon name="arrow" size={20} /></Link><a href="#how" className="btn big ghost">How it works</a></div></div>
          <Demo />
        </section>

        <section className="steps" id="how"><h2>How it works</h2>
          <ol>
            <li><div className="pic pic-approve" aria-hidden="true"><p>Find out where payments are sent</p><p>20 replies at most</p><p>Stops on 6 January</p><span><Icon name="check" size={18} />Approved</span></div>
              <h3>1. You approve</h3><p>Name the suspect account and set what the AI may talk about, and for how long.</p></li>
            <li><div className="pic pic-chat" aria-hidden="true"><i className="a" /><i className="b" /><i className="a short" /><i className="b short" /></div>
              <h3>2. The AI chats</h3><p>It replies like an interested customer. You can pause it or take over at any moment.</p></li>
            <li><div className="pic pic-find" aria-hidden="true"><p>Pay to <mark className="money">rk.trade@testupi</mark> or call <mark className="contact">+44 7700 900142</mark>, website <mark className="identity">fastgain.example</mark></p></div>
              <h3>3. Details are saved</h3><p>Each one stays attached to the exact message it came from, so it can be checked.</p></li>
            <li><div className="pic pic-link" aria-hidden="true"><Badge p="telegram" size={58} /><span className="join"><Icon name="matches" size={20} /></span><Badge p="instagram" size={58} /></div>
              <h3>4. Accounts are linked</h3><p>When two accounts give the same detail, Dor shows you both messages and you decide.</p></li>
          </ol></section>

        <section className="rules"><h2>Rules the AI has to follow</h2><ul>{RULES.map(r => <li key={r}><Icon name="shield" size={26} />{r}</li>)}</ul></section>

        <section className="stand"><h2>What is ready today</h2>
          <div><div><h3>Working now, with test data</h3><ul>{NOW.map(x => <li key={x}><Icon name="check" size={20} />{x}</li>)}</ul></div>
            <div className="next"><h3>Being built next</h3><ul>{NEXT.map(x => <li key={x}><i />{x}</li>)}</ul></div></div>
          <Link to="/dashboard" className="btn primary big">Open the dashboard<Icon name="arrow" size={20} /></Link></section>
      </main>
      <footer className="foot">Dor (डोर) means thread. Every detail stays tied to the message it came from.</footer>
    </div>
  )
}
