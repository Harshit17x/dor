// Dor's screens are in English, or in Hinglish at the press of a button. Only labels change: chats and records stay as they were written.
let saved: string | null = null
try { saved = localStorage.getItem('dor-lang') } catch { /* private mode: English */ }
export const EN = saved !== 'hinglish'
document.documentElement.lang = EN ? 'en' : 'hi-Latn'
export const t = (en: string, hinglish: string) => EN ? en : hinglish
export function LangToggle() {
  const label = EN ? 'Hinglish mein dekhein' : 'Show in English'
  // The labels are read once when the page loads, so changing the language loads it again.
  const swap = () => { try { localStorage.setItem('dor-lang', EN ? 'hinglish' : 'en'); location.reload() } catch { /* private mode: nowhere to remember it */ } }
  return <button className="circle lang" onClick={swap} aria-label={label} title={label} lang={EN ? 'hi' : 'en'}>{EN ? 'हि' : 'EN'}</button>
}
