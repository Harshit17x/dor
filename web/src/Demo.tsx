import { useEffect, useRef, useState } from 'react'
import { Face } from './Cast.tsx'
import { Icon } from './icons.tsx'
import { still } from './motion.ts'

type Slot = 'amount' | 'upi' | 'phone'
const SAY: { who: 'them' | 'ai'; text: string; find?: [Slot, string] }[] = [
  { who: 'them', text: 'Sir, har hafte 40% profit. Sirf Rs 5,000 se start.', find: ['amount', 'Rs 5,000'] },
  { who: 'ai', text: 'Paisa kahan bhejna hota hai?' },
  { who: 'them', text: 'rk.trade@testupi par bhejo, phir screenshot do.', find: ['upi', 'rk.trade@testupi'] },
  { who: 'ai', text: 'Pehle kisi se phone par baat ho sakti hai?' },
  { who: 'them', text: 'WhatsApp karo +44 7700 900142 par.', find: ['phone', '+44 7700 900142'] },
]
const SLOTS: { k: Slot; label: string; tone: string }[] = [{ k: 'amount', label: 'Kitna maanga', tone: 'money' }, { k: 'upi', label: 'UPI ID', tone: 'money' }, { k: 'phone', label: 'Phone number', tone: 'contact' }]

/** The whole idea in about ten seconds: a scammer writes, details fly out of the chat, and one of them turns up again elsewhere. Plays once. */
export function Demo() {
  const box = useRef<HTMLDivElement>(null)
  const [run, setRun] = useState(0)
  const [shown, setShown] = useState(0)
  const [typing, setTyping] = useState(-1)
  const [got, setGot] = useState<Slot[]>([])
  const [linked, setLinked] = useState(false)
  useEffect(() => {
    if (still()) { setShown(SAY.length); setGot(SLOTS.map(s => s.k)); setLinked(true); return }
    let dead = false
    const wait = (ms: number) => new Promise<void>((ok, no) => setTimeout(() => dead ? no() : ok(), ms))
    const fly = async (slot: Slot) => {
      const root = box.current!, from = root.querySelector(`[data-from=${slot}]`)!, to = root.querySelector(`[data-to=${slot}]`)!
      const o = root.getBoundingClientRect(), a = from.getBoundingClientRect(), b = to.getBoundingClientRect()
      const el = document.createElement('span'); el.className = 'fly'; el.textContent = from.textContent
      el.style.cssText = `left:${a.left - o.left}px;top:${a.top - o.top}px`; root.append(el)
      const x = b.left - a.left, y = b.top - a.top
      await el.animate([{ transform: 'none' }, { transform: `translate(${x * .5}px,${y * .5 - 34}px) scale(1.12)`, offset: .5 }, { transform: `translate(${x}px,${y}px)` }], { duration: 720, easing: 'cubic-bezier(.5,0,.2,1)' }).finished.catch(() => {})
      el.remove()
    }
    setShown(0); setGot([]); setLinked(false); setTyping(-1)
    void (async () => {
      await wait(500)
      for (let i = 0; i < SAY.length; i++) {
        setTyping(i); await wait(SAY[i].who === 'ai' ? 750 : 600)
        setTyping(-1); setShown(i + 1); await wait(650)
        const f = SAY[i].find
        if (f) { await fly(f[0]); if (dead) return; setGot(g => [...g, f[0]]); await wait(450) }
      }
      await wait(350); setLinked(true)
    })().catch(() => {})
    return () => { dead = true; box.current?.querySelectorAll('.fly').forEach(e => e.remove()) }
  }, [run])
  return (
    <figure className="demo-wrap">
      <div className={`demo ${linked ? 'linked' : ''}`} ref={box} role="img" aria-label="Example: scammer paisa maangta hai. AI poochhta hai kahan bhejna hai. Amount, UPI ID aur phone number save hote hain, aur wahi UPI ID doosre account par bhi milti hai.">
        <div className="demo-chat"><header><Face a={{ handle: '@fastgain_desk', platform: 'telegram' }} size={42} /><div><b>@fastgain_desk</b><small>Telegram par suspect</small></div></header>
          {SAY.map((m, i) => {
            const [a, z] = m.find ? m.text.split(m.find[1]) : [m.text, '']
            return <p key={i} className={`${m.who} ${i < shown ? 'in' : typing === i ? 'in typing' : ''}`}><span>{a}{m.find && <mark data-from={m.find[0]} className={SLOTS.find(s => s.k === m.find![0])!.tone}>{m.find[1]}</mark>}{z}</span><i /><i /><i /></p>
          })}</div>
        <div className="demo-found"><header><b>Saboot jo mila</b></header>
          {SLOTS.map(s => <div key={s.k} className={`slot ${s.tone} ${got.includes(s.k) ? 'full' : ''} ${s.k === 'upi' ? 'shared' : ''}`}><small>{s.label}</small><b data-to={s.k}>{SAY.find(m => m.find?.[0] === s.k)!.find![1]}</b></div>)}
          <div className="demo-link"><Icon name="matches" size={20} /><p><b>Yahi UPI ID phir mili</b>Instagram par @stepkart.sale ne bhi yahi di.</p></div></div>
      </div>
      <figcaption>Banaye hue accounts ka example<button className="btn small ghost" onClick={() => setRun(run + 1)}><Icon name="replay" size={16} />Phir se dekhein</button></figcaption>
    </figure>
  )
}
