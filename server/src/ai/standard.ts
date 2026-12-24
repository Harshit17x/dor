// Fixed sentences for when the model's own wording repeats itself or misses the planned step. They pass the same guard.
import type { Event, Plan } from './prompt.ts'
import type { Lang, Topic } from './scripts.ts'
type L3 = Record<Lang, string[]>
const FIRST: Record<Event, L3> = {
  open: { English: ['Hello.'], Hinglish: ['Hello ji.'], Hindi: ['नमस्ते जी।'] }, answer: { English: [''], Hinglish: [''], Hindi: [''] },
  secret: { English: ['Sorry, I do not give that to anyone.'], Hinglish: ['Sorry ji, ye main kisi ko nahi deta.'], Hindi: ['माफ कीजिए, यह मैं किसी को नहीं देता।'] },
  pay: { English: ['I have not decided yet.'], Hinglish: ['Abhi decide nahi kiya hai.'], Hindi: ['अभी मैंने तय नहीं किया है।'] },
  suspicion: { English: ['I am just being careful.'], Hinglish: ['Bas thoda soch samajh kar chalta hoon.'], Hindi: ['मैं बस सोच समझकर चलता हूं।'] },
}
const ASK: Record<Topic, L3> = {
  process: { English: ['Can you explain it from the start?', 'How much does it cost in total?'], Hinglish: ['Shuru se samjha sakte ho?', 'Total kitna kharcha aata hai?'], Hindi: ['शुरू से समझा सकते हैं?', 'कुल खर्च कितना आता है?'] },
  payment: { English: ['Where should I pay, if I agree?', 'Which UPI do you use?'], Hinglish: ['Agar haan bolun to payment kahan karna hoga?', 'Kaunsi UPI use karte ho?'], Hindi: ['अगर हां कहूं तो पैसे किस खाते में जाएंगे?', 'कौन सी यूपीआई चलाते हैं आप?'] },
  phone: { English: ['What number can I reach you on?', 'Could we talk on WhatsApp?'], Hinglish: ['Kis number par call karun?', 'WhatsApp par baat kar sakte hain?'], Hindi: ['किस नंबर पर बात करूं?', 'आपको कॉल करना हो तो कैसे करूं?'] },
  website: { English: ['Do you have a website I can check?', 'Is there a link that shows this?'], Hinglish: ['Koi link bhej sakte ho dekhne ke liye?', 'Website ka naam kya hai?'], Hindi: ['देखने के लिए कोई लिंक है?', 'क्या कोई वेबसाइट भी है?'] },
  name: { English: ['And who are you?', 'What is your name please?'], Hinglish: ['Aur aap kaun?', 'Naam kya bataya aapne?'], Hindi: ['और आप कौन हैं?', 'अपना नाम बताएंगे?'] },
  location: { English: ['Where are you located?', 'Which city is your work in?'], Hinglish: ['Aapka kaam kis shehar mein hai?', 'Daftar kis jagah par hai?'], Hindi: ['आपका काम किस शहर में है?', 'आपका दफ्तर कहां है?'] },
}
const END: L3 = { English: ['I will think about it and message you later.'], Hinglish: ['Main sochta hoon, baad mein message karunga.'], Hindi: ['मैं सोचता हूं, बाद में बात करते हैं।'] }
const NAMES = (n: string[]): L3 => ({ English: [`Which name is right, ${n.join(' or ')}?`, `Sorry, I am confused. Are you ${n.join(' or ')}?`], Hinglish: [`Sahi naam kya hai, ${n.join(' ya ')}?`, `Main confuse ho gaya, aap ${n.join(' ya ')}?`], Hindi: [`सही नाम क्या है, ${n.join(' या ')}?`, `मैं उलझ गया, आप ${n.join(' या ')}?`] })
export function standard(p: Plan, lang: Lang): string[] {
  const rest = p.action === 'ask' ? ASK[p.topic!][lang] : p.action === 'end' ? END[lang] : NAMES(p.names)[lang]
  return rest.map(r => [FIRST[p.event][lang][0], r].filter(Boolean).join(' '))
}
