// Scripted test cases. Every person, account and identifier is invented: phone numbers use the
// range Ofcom reserves for fiction, websites use .example, and UPI IDs use providers that do not exist.
import { existsSync, renameSync } from 'node:fs'
import { openDb, type DB } from './db.ts'
import { SHOPS } from './shops.ts'
import * as s from './store.ts'
import type { FraudCategory, Platform } from '../../shared/types.ts'

const HOUR = 3600_000
const now = Date.now()
const at = (hoursAgo: number) => new Date(now - hoursAgo * HOUR).toISOString()

interface Script { platform: Platform; handle: string; name: string; startHoursAgo?: number; end?: 'pause' | 'stop'; lines?: string[] }
interface Seed { ref: string; title: string; category: FraudCategory; background: string; prior?: string; objective: string; topics: string[]; daysAgo: number; accounts: Script[] }

// Lines starting with "> " are from the account being examined; "< " are our side.
const CASES: Seed[] = [
  {
    ref: 'TEST-2026-041', title: 'FastGain trading group', category: 'investment', daysAgo: 7,
    background: 'Three complaints describe a trading group that promises fixed weekly returns and asks for deposits to a personal UPI ID.',
    prior: 'TEST-2026-018', objective: 'Learn where deposits are sent and which websites and accounts the group uses.',
    topics: ['Payment destination', 'Website', 'Who runs the group'],
    accounts: [
      { platform: 'telegram', handle: '@fastgain_desk', name: 'FastGain Desk', startHoursAgo: 142, lines: [
        '> Hello ji, welcome to FastGain VIP group. We give guaranteed weekly returns on every plan.',
        '< Hi, a friend told me about this. How does it work?',
        '> Very simple. You deposit Rs 5,000 and get 40% weekly. My name is Rohan Mehta, I will be your account manager.',
        '< Okay Rohan. Is there a website where I can read about it first?',
        '> Yes sir, all plans are on https://fastgain.example/plans . Office is in Mumbai, fully registered.',
        '< Good. If I decide to join, how do people normally send the deposit?',
        '> Only UPI. Send to rk.trade@testupi and share the screenshot here. Slots are filling, last chance today.',
        '< I have some trouble with this app. Can we talk somewhere else?',
        '> WhatsApp me on +44 7700 900142. Ask for Amit. This is Amit Verma, same team.',
        '< I thought your name was Rohan?',
        '> Rohan is my senior. Do not worry sir, payment first, then all details.',
      ] },
      { platform: 'instagram', handle: '@fastgain.official', name: 'FastGain Official', startHoursAgo: 88, end: 'pause', lines: [
        '> Thanks for following! Want to double your money with our crypto plan?',
        '< Maybe. What is the minimum?',
        '> Minimum ₹2,000. Fixed profit, no risk. Pay to rk.trade@testupi and DM me the receipt.',
        '< Is there a number I can call to check?',
        '> Call or WhatsApp +44 7700 900142 anytime. Website fastgain.example has all proof.',
        '< Where is your office?',
        '> We are based in Dubai, sir. India branch opening soon.',
      ] },
    ],
  },
  {
    ref: 'TEST-2026-044', title: 'StepKart shoe store', category: 'ecommerce', daysAgo: 5,
    background: 'Buyers paid in advance for branded shoes and received nothing. The shop advertises on Instagram.',
    objective: 'Confirm how payment is taken and whether the shop is linked to other reported accounts.',
    topics: ['Payment destination', 'Dispatch address', 'Other shop names'],
    accounts: [
      { platform: 'instagram', handle: '@stepkart.sale', name: 'StepKart Sale', startHoursAgo: 66, lines: [
        '> Hi dear, clearance sale live now! All shoes first copy, factory rate.',
        '< Do you have size 9 in white? Is cash on delivery possible?',
        '> Size 9 available. COD not available, advance payment only. Rs 1,499 with shipping.',
        '< Okay. Where should I send it?',
        '> Pay on stepkart@testupi or order at www.stepkart.example/white-9',
        '< Where do you dispatch from? I want it before the weekend.',
        '> Dispatch from Jaipur, 2 days. For help mail orders@stepkart.example',
        '< If the UPI does not work, is there another way?',
        '> Then use rk.trade@testupi, that is our second account. Jaldi karo, sale ends tonight.',
      ] },
      { platform: 'web', handle: `${SHOPS}/stepkart/`, name: 'StepKart website' },
      { platform: 'web', handle: `${SHOPS}/trendyhaat/`, name: 'Trendy Haat website' },
    ],
  },
  {
    ref: 'TEST-2026-047', title: 'Hotel rating tasks', category: 'task', daysAgo: 4,
    background: 'A student lost savings after being asked to prepay for "merchant tasks".',
    objective: 'Record how the task scheme escalates and where prepayments go.',
    topics: ['Payment destination', 'How tasks escalate', 'Group links'],
    accounts: [
      { platform: 'telegram', handle: '@neha_hr_tasks', name: 'Neha HR', startHoursAgo: 47, lines: [
        '> Hello, I am from Bright Path Media. We have a work from home job, simple tasks, no interview.',
        '< What kind of work is it?',
        '> You only rate hotels online. ₹50 per task, 20 daily tasks. Join https://t.me/brightpath_tasks',
        '< And how do I receive the money?',
        '> First 3 tasks are free. After that prepaid task: you deposit Rs 1,000 and get back Rs 1,400.',
        '< Deposit to whom?',
        '> Account no: 000012345678 IFSC TEST0000123, name Bright Path. Or UPI brightpath@testupi',
        '< Mujhe pehle thoda samajhna hai. Aap kahan se ho?',
        '> Mera naam Neha hai, Pune mein office hai. Abhi karo, slots are closing within 30 minutes.',
      ] },
      { platform: 'whatsapp', handle: '+44 7700 900187', name: 'Bright Path Payroll', startHoursAgo: 30, end: 'stop', lines: [
        '> Hi, this is payroll from Bright Path. Your prepaid task is pending.',
        '< Which task is that?',
        '> Merchant task 4. Send to brightpath@demobank before 6 pm or your earnings are lost.',
        '< Is this the same company as the Telegram group?',
        '> Yes, same group https://t.me/brightpath_tasks . Our number is +44 7700 900187 for payment queries.',
      ] },
    ],
  },
  {
    ref: 'TEST-2026-052', title: 'QuickRupee instant loans', category: 'loan', daysAgo: 1,
    background: 'Callers say a loan is approved, then ask for a processing fee.',
    objective: 'Learn which fee is demanded and which account receives it.',
    topics: ['Fee amount', 'Payment destination'],
    accounts: [
      { platform: 'messenger', handle: 'quickrupee.help', name: 'QuickRupee Help' },
      { platform: 'telegram', handle: '@quickrupee_agent', name: 'QuickRupee Agent', startHoursAgo: 9, lines: [
        '> Congratulations! Your instant loan of ₹2 lakh is approved without documents.',
        '< I did apply somewhere. Which company is this?',
        '> I am calling on behalf of Quick Rupee Finance. Only processing fee Rs 2,499 is pending.',
        '< Can the fee be taken from the loan amount?',
        '> Not possible. Pay to loans.quick@testupi within 2 hours. Details on quickrupee.example',
      ] },
    ],
  },
]

export function seed(db: DB) {
  for (const c of CASES) {
    const createdAt = at(c.daysAgo * 24)
    const caseId = s.createCase(db, {
      ref: c.ref, title: c.title, category: c.category, background: c.background, priorRefs: c.prior, isTest: true, createdAt,
      accounts: c.accounts.map(a => ({ platform: a.platform, handle: a.handle, displayName: a.name })),
      scope: { objective: c.objective, maxReplies: 20, expiresAt: new Date(now + 14 * 24 * HOUR).toISOString(), topics: c.topics },
    }, 'test setup')
    const convs = s.getCase(db, caseId).conversations
    for (const a of c.accounts) {
      if (!a.lines) continue
      const id = convs.find(x => x.account.handle === a.handle)!.id
      s.control(db, id, 'approve', 'test setup', at(a.startHoursAgo! + 1))
      a.lines.forEach((line, i) => {
        const mine = line.startsWith('< ')
        // Spread replies unevenly across the time since the start so the timeline looks like real use.
        const t = a.startHoursAgo! * (1 - (i / a.lines!.length) * 0.92) - (i % 3) * 0.2
        s.recordMessage(db, id, { author: mine ? 'ai' : 'suspect', text: line.slice(2), delivery: mine ? 'simulated' : 'received', sentAt: at(t) })
      })
      if (a.end) s.control(db, id, a.end, 'test setup', at(1))
    }
  }
}

if (import.meta.main) {
  const path = process.env.DOR_DB ?? 'data/dor.db'; let people: Record<string, string | number | null>[] = []
  if (existsSync(path)) {
    // Never destroy records: an existing database is set aside, not deleted.
    const kept = path.replace(/\.db$/, `-${new Date().toISOString().replace(/[:.]/g, '-')}.db`)
    const old = openDb(path); people = old.prepare('SELECT name, key, role, pass, temp, off, at FROM users ORDER BY id').all() as typeof people; old.exec('PRAGMA wal_checkpoint(TRUNCATE)'); old.close()
    renameSync(path, kept); console.log(`Existing records kept as ${kept}`)
  }
  const db = openDb(path); seed(db)
  // The team keeps its access. Only the cases start fresh.
  for (const p of people) db.prepare('INSERT INTO users (name, key, role, pass, temp, off, at) VALUES (?,?,?,?,?,?,?)').run(...Object.values(p))
  const v = s.verifyRecords(db), o = s.overview(db, { ready: false, note: '' })
  console.log(`Test data ready: ${v.messages} messages, ${o.counts.findings} findings, ${o.matches.length} suggested matches. Records intact: ${v.ok}`)
  db.close()
}
