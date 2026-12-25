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
import { EN, LangToggle, t } from '../lang.tsx'

const COLLECTS = [['phone', 'contact', 'Phone number', t('The number they ask you to call or WhatsApp.', 'Jis number par call ya WhatsApp karne ko bolte hain.')], ['upi', 'money', 'UPI ID', t('Where they want the money sent.', 'Paisa kahan mangwate hain.')], ['bank', 'money', 'Bank account', t('Account number and IFSC code.', 'Account number aur IFSC code.')], ['url', 'identity', 'Website', t('Links to shops, trading apps and groups.', 'Shop, trading app aur group ke link.')], ['name', 'identity', t('Name', 'Naam'), t('The names they give, even if they change them later.', 'Apna naam kya batate hain, chahe baad mein badal dein.')], ['location', 'identity', t('Place', 'Jagah'), t('The city and address they mention.', 'Jo shehar aur pata wo batate hain.')]] as const
const RULES = [t("Never starts a chat without an investigator's approval.", 'Investigator ke approve kiye bina koi chat shuru nahi karta.'), t('Never asks for a password, PIN or OTP.', 'Password, PIN ya OTP kabhi nahi maangta.'), t('Never sends money.', 'Paisa kabhi nahi bhejta.'), t('Never decides that two accounts belong to one person. That is your decision.', 'Do account ek hi insaan ke hain, ye khud tay nahi karta. Faisla aapka hai.')]
const NOW = [t('Chats on real Telegram, where the AI answers by itself', 'Asli Telegram par chat, jahan AI khud jawab deta hai'), t('Our own AI model, which replies in English, Hindi and Hinglish', 'Apna AI model, jo English, Hindi aur Hinglish mein reply karta hai'), t('A safety check on every AI reply', 'Har AI reply par safety check'), t('Cases, approvals and chat history', 'Cases, approval aur chat history'), t('Finding phone numbers, UPI IDs, websites and names', 'Phone number, UPI ID, website aur naam pakadna'), t('Finding the same detail in two accounts', 'Do accounts mein same detail dhoondhna'), t('An activity log that shows if anything was changed', 'Activity log, jo dikhata hai ki kuch badla gaya ya nahi'), t('A browser that opens shop websites and chats, on the included test shops', 'Browser jo shop website kholkar chat karta hai, saath diye test shops par'), t('PDF, Excel and CSV reports, with a fingerprint for every file', 'PDF, Excel aur CSV report, har file ke fingerprint ke saath'), t('Platform keys are saved encrypted', 'Platform keys encrypt hokar save hoti hain')]
const NEXT = [t('The first chat on real Instagram. The code is ready, the keys are missing', 'Asli Instagram par pehli chat. Code ready hai, keys baaki hain'), t('Running WhatsApp, Messenger and X with the real services', 'WhatsApp, Messenger aur X ko asli service ke saath chalana'), t('A blind test with real people', 'Asli logon ke saath blind test')]

export function Landing() {
  return (
    <div className="landing">
      <header className="nav"><Link to="/" className="brand"><Mark size={36} /><b>Dor <small lang="hi">डोर</small></b></Link><nav aria-label="Main"><a href="#how">{t('How it works', 'Kaise kaam karta hai')}</a><a href="#ready">{t('What works', 'Kya ready hai')}</a><LangToggle /><ThemeToggle /><Link to="/dashboard" className="btn primary">{t('Open Dor', 'Dor kholein')}</Link></nav></header>
      <main id="main" tabIndex={-1}>
        <section className="hero"><Dust /><Orbit>
          <h1>{t('Let the scammer', 'Scammer')} <span className="inline"><Mask seed="@fastgain_desk" size={84} /></span> {t('talk.', 'ko bolne do.')}<br />{t('Dor keeps the evidence.', 'Saboot Dor rakhega.')}</h1>
          <p>{t('Dor chats with suspected scam accounts for cybercrime investigators, and saves every phone number, UPI ID and website they give.', 'Dor cybercrime investigators ke liye shaq wale scam accounts se chat karta hai, aur unka diya har phone number, UPI ID aur website save karta hai.')}</p>
          <div className="acts-row"><Link to="/dashboard" className="btn primary big">{t('Open Dor', 'Dor kholein')}</Link><a href="#how" className="btn big soft">{t('How it works', 'Kaise kaam karta hai')}</a></div>
        </Orbit></section>

        <section className="stage" aria-label="Dor app"><Code />
          <div className="window"><div className="titlebar"><i /><i /><i /><b>Dor</b><span>{t('The real app, with invented data. Click around.', 'Asli app, banaye hue data ke saath. Click karke dekhein.')}</span></div><iframe src="/dashboard" name="dor-demo" title={t('Dor app, with test data', 'Dor app, test data ke saath')} loading="lazy" /></div></section>

        <section className="say"><h2>{t('Every scam chat in one place', 'Har scam chat ek hi jagah')} <span className="inline trio"><Logo p="telegram" size={50} /><Logo p="instagram" size={50} /><Logo p="whatsapp" size={50} /></span>. {t('Two accounts', 'Do accounts')} <span className="inline"><Mask seed="@stepkart.sale" size={52} /><Mask seed="@neha_hr_tasks" size={52} /></span> {t('gave the same UPI ID? Dor tells you.', 'ne same UPI ID di? Dor aapko batata hai.')}</h2></section>

        <section className="how" id="how"><div className="how-head"><h2>{t('Chat in. Evidence out.', 'Chat andar. Saboot bahar.')}</h2><p>{t('You approve the chat and set the limits. The AI keeps the scammer talking, and every detail is saved with the message it came from.', 'Aap chat approve karke limit set karte hain. AI scammer ko baaton mein lagaye rakhta hai, aur har detail us message ke saath save hoti hai jismein wo mili.')}</p></div><Demo /></section>

        <section className="stage mid-stage"><Eye /><div className="sheet"><h2 lang={EN ? undefined : 'hi'}>{t('What they write is evidence.', 'जो लिखा, वो सबूत।')}</h2><p>{t('Whatever the scammer types, Dor keeps safe.', 'Scammer jo type karta hai, Dor use sambhal kar rakhta hai.')}</p><ul>{COLLECTS.map(([k, tone, t, s]) => <li key={k}><i className={`tile ${tone}`}><Icon name={k} size={24} /></i><span><b>{t}</b><small>{s}</small></span></li>)}</ul></div></section>

        <section className="cards">
          <div className="pale night"><div><h2>{t('Firm rules for the AI.', 'AI ke liye pakke rules.')}</h2><ul>{RULES.map(r => <li key={r}><Icon name="shield" size={23} />{r}</li>)}</ul></div><Guard /></div>
          <div className="pale green"><div><h2>{t('You stay in control.', 'Control aapke haath mein.')}</h2><p>{t('Pause a chat at any time, or reply yourself.', 'Chat kabhi bhi rokein, ya khud reply karein.')}</p></div>
            <div className="mini" aria-hidden="true"><div><span><b>AI replies</b><small>{t('Dor is answering', 'Dor jawab de raha hai')}</small></span><i className="switch on" /></div><div><span><b>{t('Chat running', 'Chat chalu')}</b><small>{t('Pause at any time', 'Kabhi bhi rokein')}</small></span><i className="switch on" /></div></div></div>
        </section>

        <section className="ready" id="ready"><h2>{t('What works today.', 'Aaj kya ready hai.')}</h2><div><div><h3>{t('Working, with test data', 'Chal raha hai, test data ke saath')}</h3><ul>{NOW.map(x => <li key={x}><Icon name="check" size={20} />{x}</li>)}</ul></div><div className="next"><h3>{t('Coming next', 'Aage ban raha hai')}</h3><ul>{NEXT.map(x => <li key={x}><i />{x}</li>)}</ul></div></div></section>

        <section className="stage end"><Burst /><div className="end-text"><h2 lang={EN ? undefined : 'hi'}>{t('Scammers talk. Evidence builds.', 'ठग बोलेगा, सबूत बनेगा।')}</h2><Link to="/dashboard" className="btn primary big">{t('Open Dor', 'Dor kholein')}</Link></div></section>
      </main>
      <footer className="foot"><span>Dor (<span lang="hi">डोर</span>) {t('is the thread that holds a kite.', 'wo dhaaga hai jo patang ko sambhalta hai.')}</span><span>{t('All accounts and numbers are invented.', 'Saare accounts aur numbers banaye hue hain.')}</span></footer>
    </div>
  )
}
