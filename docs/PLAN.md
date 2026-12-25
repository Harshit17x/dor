# Build plan

Each phase ends with something that runs, passing tests and a local commit.

## Decisions

| Topic | Choice | Reason |
|---|---|---|
| Interface | A main page with the platforms circling the headline, then one chat window: chats and pages on the left, the chat in the middle, details on the right | Judges must understand it in seconds. Tapping a detail shows the exact words it came from, which keeps rule 1 visible |
| AI | Our own fine-tuned local model | Case data never leaves the machine (D9) |
| Live platforms | Telegram and Instagram | Chosen by the project owner |
| Server | Node, TypeScript, Hono, SQLite | One process can hold connectors, agents and the browser |
| Web | React, Vite, plain CSS tokens | Full control of the look; no template |
| Live updates | Server-sent events | Simple and one-directional |

## Phase 1: Core and evidence record (done)
Cases, accounts, approved scope, conversations. Append-only messages and audit log, each chained
by SHA-256. Rule-based extraction with exact text positions, matching, fraud signals.
**Done when** tests prove tampering is detected and a shared UPI ID links two conversations.

## Phase 2: Interface (done)
Main page, Dor's summary, chat with its details beside it, cases, matches, account profile, connections, audit.
Rebuilt on 23 December 2026 as one window, after the layout of dusk.bot. All characters, the logo, the dotted artwork and the light burst are drawn in code. Platform logo shapes come from Simple Icons (CC0).
The look follows references chosen by the project owner: black, phosphor green and dotted artwork, with the orange logo and pastel tiles that tell kinds of detail and fraud apart. It is set at the top of `web/src/styles.css`; the logo and artwork carry their own copies. The logo is a kite-shaped shield with the letter ड from डोर, whose outline comes from Anek Devanagari (SIL Open Font License).
The site and app are in Hinglish with Hindi headings. Chat summaries, held-reply reasons and error messages stay in English.
Light and dark themes with an animated change. Test data is labelled as test data everywhere.
**Done when** every control works against the real server in both themes.

## Phase 3: Our own model and the four agents (done, on test chats)
1. Build a training set: English, Hindi and Hinglish, six fraud types, four tasks (reply and next
   action, soft extraction, fraud type, summary). Hold out entire scenarios for testing.
2. Measure the untrained base model first, so improvement is provable.
3. QLoRA fine-tune with MLX, batch size 1, checkpointing on. Start at 0.8B, go to 2B if memory allows.
4. Conversation, extraction, correlation and reporting agents, passing results through a shared log.
5. Scope guard: blocks OTP, password and payment requests, unapproved accounts, over-limit sending.
6. A simulated suspect that goes off script, for repeatable testing.
**Done when** the trained model beats the base on held-out scenarios and the guard passes every
blocked-request test. If it does not beat it, the report says so.

**Result:** replies that can be sent on the first try went from 41% to 91% on scam scripts it was not trained on, using the 2B model. All 35 blocked-request tests pass.
Two changes from the plan: ordinary code picks the next step, because the small model kept asking for things it already
had; and the summary is built from saved details, not written by the model. See [training/README.md](../training/README.md).

## Phase 4: Live platforms (Telegram works, Instagram waiting for keys)
One connector contract. Telegram (Bot API), Instagram, WhatsApp and Messenger (Meta) and X, each tested against a simulated service.
**Needs from the owner:** a Telegram bot token; an Instagram professional account and Meta app.
**Done when** Telegram and Instagram have each received a real message, replied and recorded it. Telegram did on 24 December 2026. **Instagram has not yet.**

## Phase 5: Shop websites (done, on our own test shops)
Two test shops built differently (chat widget; enquiry form). A browser agent works from page roles
and meaning rather than fixed selectors, records each step, and stops at a CAPTCHA or login.
**Done when** the same agent completes both, and still works after a layout change. Reached, in real Chrome.

## Phase 6: Reports and export (done)
PDF report, CSV and Excel, and an evidence pack that keeps the original record apart from AI output, with SHA-256 for every file.

## Phase 7: Security and submission (done)
Optional sign-in with three roles (off unless `DOR_LOGIN=on`), an activity log, encrypted platform keys, switches for live platforms and websites, a read-only
demo for visitors, and [the nine items of section F](SUBMISSION.md). The Docker version was built and tested on 23 December 2026: sign-in, the real model,
both test shops, all four report files, the delivery port, and records kept after the container is replaced.
