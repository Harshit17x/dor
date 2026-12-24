import { Code, Dust, Eye } from '../Art.tsx'
import { Burst } from '../Burst.tsx'
import { Guard } from '../Guard.tsx'
import { Mark, Mask } from '../Cast.tsx'
import { Demo } from '../Demo.tsx'
import { Icon } from '../icons.tsx'
import { Logo } from '../Logo.tsx'
import { Orbit } from '../Orbit.tsx'
import { Link } from '../router.tsx'
import { ThemeToggle } from '../theme.tsx'

const COLLECTS = [['phone', 'contact', 'Phone number', 'Jis number par call ya WhatsApp karne ko bolte hain.'], ['upi', 'money', 'UPI ID', 'Paisa kahan mangwate hain.'], ['bank', 'money', 'Bank account', 'Account number aur IFSC code.'], ['url', 'identity', 'Website', 'Shop, trading app aur group ke link.'], ['name', 'identity', 'Naam', 'Apna naam kya batate hain, chahe baad mein badal dein.'], ['location', 'identity', 'Jagah', 'Jo shehar aur pata wo batate hain.']] as const
const RULES = ['Investigator ke approve kiye bina koi chat shuru nahi karta.', 'Password, PIN ya OTP kabhi nahi maangta.', 'Paisa kabhi nahi bhejta.', 'Do account ek hi insaan ke hain, ye khud tay nahi karta. Faisla aapka hai.']
const NOW = ['Asli Telegram par chat, jahan AI khud jawab deta hai', 'Apna AI model, jo English, Hindi aur Hinglish mein reply karta hai', 'Har AI reply par safety check', 'Cases, approval aur chat history', 'Phone number, UPI ID, website aur naam pakadna', 'Do accounts mein same detail dhoondhna', 'Activity log, jo dikhata hai ki kuch badla gaya ya nahi', 'Browser jo shop website kholkar chat karta hai, saath diye test shops par', 'PDF, Excel aur CSV report, har file ke fingerprint ke saath', 'Platform keys encrypt hokar save hoti hain']
const NEXT = ['Asli Instagram par pehli chat. Code ready hai, keys baaki hain', 'WhatsApp, Messenger aur X ko asli service ke saath chalana', 'Asli logon ke saath blind test']

export function Landing() {
  return (
    <div className="landing">
      <header className="nav"><Link to="/" className="brand"><Mark size={36} /><b>Dor <small lang="hi">डोर</small></b></Link><nav aria-label="Main"><a href="#how">Kaise kaam karta hai</a><a href="#ready">Kya ready hai</a><ThemeToggle /><Link to="/dashboard" className="btn primary">Dor kholein</Link></nav></header>
      <main id="main" tabIndex={-1}>
        <section className="hero"><Dust /><Orbit>
          <h1>Scammer <span className="inline"><Mask seed="@fastgain_desk" size={84} /></span> ko bolne do.<br />Saboot Dor rakhega.</h1>
          <p>Dor cybercrime investigators ke liye shaq wale scam accounts se chat karta hai, aur unka diya har phone number, UPI ID aur website save karta hai.</p>
          <div className="acts-row"><Link to="/dashboard" className="btn primary big">Dor kholein</Link><a href="#how" className="btn big soft">Kaise kaam karta hai</a></div>
        </Orbit></section>

        <section className="stage" aria-label="Dor app"><Code />
          <div className="window"><div className="titlebar"><i /><i /><i /><b>Dor</b><span>Asli app, banaye hue data ke saath. Click karke dekhein.</span></div><iframe src="/dashboard" name="dor-demo" title="Dor app, test data ke saath" loading="lazy" /></div></section>

        <section className="say"><h2>Har scam chat ek hi jagah <span className="inline trio"><Logo p="telegram" size={50} /><Logo p="instagram" size={50} /><Logo p="whatsapp" size={50} /></span>. Do accounts <span className="inline"><Mask seed="@stepkart.sale" size={52} /><Mask seed="@neha_hr_tasks" size={52} /></span> ne same UPI ID di? Dor aapko batata hai.</h2></section>

        <section className="how" id="how"><div className="how-head"><h2>Chat andar. Saboot bahar.</h2><p>Aap chat approve karke limit set karte hain. AI scammer ko baaton mein lagaye rakhta hai, aur har detail us message ke saath save hoti hai jismein wo mili.</p></div><Demo /></section>

        <section className="stage mid-stage"><Eye /><div className="sheet"><h2 lang="hi">जो लिखा, वो सबूत।</h2><p>Scammer jo type karta hai, Dor use sambhal kar rakhta hai.</p><ul>{COLLECTS.map(([k, tone, t, s]) => <li key={k}><i className={`tile ${tone}`}><Icon name={k} size={24} /></i><span><b>{t}</b><small>{s}</small></span></li>)}</ul></div></section>

        <section className="cards">
          <div className="pale night"><div><h2>AI ke liye pakke rules.</h2><ul>{RULES.map(r => <li key={r}><Icon name="shield" size={23} />{r}</li>)}</ul></div><Guard /></div>
          <div className="pale green"><div><h2>Control aapke haath mein.</h2><p>Chat kabhi bhi rokein, ya khud reply karein.</p></div>
            <div className="mini" aria-hidden="true"><div><span><b>AI replies</b><small>Dor jawab de raha hai</small></span><i className="switch on" /></div><div><span><b>Chat chalu</b><small>Kabhi bhi rokein</small></span><i className="switch on" /></div></div></div>
        </section>

        <section className="ready" id="ready"><h2>Aaj kya ready hai.</h2><div><div><h3>Chal raha hai, test data ke saath</h3><ul>{NOW.map(x => <li key={x}><Icon name="check" size={20} />{x}</li>)}</ul></div><div className="next"><h3>Aage ban raha hai</h3><ul>{NEXT.map(x => <li key={x}><i />{x}</li>)}</ul></div></div></section>

        <section className="stage end"><Burst /><div className="end-text"><h2 lang="hi">ठग बोलेगा, सबूत बनेगा।</h2><Link to="/dashboard" className="btn primary big">Dor kholein</Link></div></section>
      </main>
      <footer className="foot"><span>Dor (<span lang="hi">डोर</span>) wo dhaaga hai jo patang ko sambhalta hai.</span><span>Saare accounts aur numbers banaye hue hain.</span></footer>
    </div>
  )
}
