# Submission

The nine items of section F of the brief. Anything missing says so.

## 1. Working application and source code
This repository. Tests: `npm test`.

## 2. Installation and deployment
[README](../README.md#run-it). The [AI model](../README.md#the-ai-model): our trained part is included, and the base model is a separate 1.7 GB download. The [Docker version](../README.md#run-it-in-docker) was built and tested on an Apple chip Mac. It has not been tried on Linux or Windows.

## 3. Platform connectors
| Platform | State | Guide |
|---|---|---|
| Telegram | **Works with the real service** since 24 December 2026 | [TELEGRAM.md](TELEGRAM.md) |
| Instagram | Built. Never used with the real service | [INSTAGRAM.md](INSTAGRAM.md) |
| WhatsApp, Messenger, X | Built. Never used with the real service | Keys are listed in `.env.example` |
| Shop websites | Works on two included test shops. Never used on another site | [WEBSITES.md](WEBSITES.md) |

Every connector follows one contract, `Connector` in `server/src/deliver.ts`. A new platform is one file and one entry in
`server/src/platforms.ts`. The app shows "Connected" only after a real message was received and answered.

## 4. APIs, permissions and outside services
| Service | Used for | Permission needed |
|---|---|---|
| Telegram Bot API | Receiving and answering | A bot token |
| Instagram API with Instagram Login | Receiving and answering | `instagram_business_basic`, `instagram_business_manage_messages` |
| WhatsApp Cloud API | Receiving and answering | A business number and its token |
| Messenger Platform | Receiving and answering | `pages_messaging` |
| X API v2 | Receiving and answering | Permission to read and write direct messages |
| Google Chrome, on this computer | Shop websites and PDF reports | None |
| Qwen3.5-2B, trained further by us | AI replies and reading | None. It runs on this computer. No outside AI service is used |

## 5. Evidence of live integrations
| Platform | Evidence |
|---|---|
| Telegram | On 24 December 2026 Dor received 7 messages through its bot, answered all 7 with its own AI model and recorded them. The other side was the project's owner, using invented details. The record check passed |
| Second platform | **Missing.** The brief asks for two |

The evidence pack of a case holds each message with the platform's own message id, time and delivery state. The pack of the Telegram chat
is not in this repository, because it contains the tester's username.

## 6. Demonstration accounts and test environment
- `npm run seed` loads made-up cases. They are marked as test data everywhere.
- Two test shops run at http://127.0.0.1:8790 while Dor is running. The index page changes their layout, to show that the browser agent adapts.
- **Test scammer ke saath practice**, inside a test chat, plays a scammer who goes off script.
- Dor opens without sign-in, so no demonstration account is needed.
- **Missing:** Telegram and Instagram accounts for the demonstration.

## 7. Sample records and extracted intelligence
[evidence-pack.zip](../sample/evidence-pack.zip), [tables.xlsx](../sample/tables.xlsx) and [identifiers.csv](../sample/identifiers.csv), from made-up data. `npm run sample` makes them again.

## 8. Example investigation report
[report.pdf](../sample/report.pdf), from the same data.

## 9. Known limits and access still needed
**Access needed**
- A Telegram bot token
- An Instagram professional account, a Meta app set to Live, and testers added to both
- A public HTTPS address for Instagram, WhatsApp and Messenger, pointing at port 8788 only

**Limits**
- One real chat has been held, with the project's owner. Test results come from scripts we wrote. No blind test with people has been done yet.
- The AI names the right kind of fraud in 70% of test chats, so it is shown as a suggestion only.
- Photos, voice notes and files are noted, not downloaded.
- The AI model needs a Mac with an Apple chip.
- Case records on disk are readable by this computer's user, and are not encrypted by Dor. Turn on FileVault. Platform keys are encrypted.
- The record check finds a changed message or log entry. It cannot stop someone with full control of the computer from rebuilding the whole record.
- Sign-in is off by default, so anyone using this computer can open every case. Rule 9 of the brief asks for access controls: use `DOR_LOGIN=on` for real case data.
- For more than one computer, put Dor behind HTTPS and set `DOR_ORIGIN` to its address. This has not been tried.
- Checked in Chrome only: not Safari, Firefox, a screen reader or a real phone.

## How access is protected
Roles, passwords and sessions apply only with `DOR_LOGIN=on`. The rest always applies. Dor turns sign-in on by itself when `DOR_ORIGIN` is set
or when it listens to other computers. Without sign-in, the activity log names every person "Investigator".

| | |
|---|---|
| Roles | A viewer reads. An investigator works on cases. An admin also manages people, keys and switches |
| Passwords | Stored as scrypt hashes. After five wrong tries the name is locked for a while. A password chosen by an admin must be replaced at first sign-in |
| Sessions | End after 12 hours, on sign-out, on a password change, and at once when access is removed |
| Activity | Every action is logged, with the person's name when sign-in is on. Entries cannot be edited or deleted through Dor |
| Platform keys | AES-256-GCM. The key that opens them is in `~/.dor/key`, outside the project. Keys are never shown again |
| Outside connections | Live platforms and website visits can be switched off. Each is checked again before every send |
| Other websites | Requests from other pages and unknown addresses are refused |
