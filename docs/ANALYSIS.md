# What the brief asks for

Source of truth: [BRIEF.pdf](BRIEF.pdf). Section letters below are the brief's own.

It is a police hackathon specification, not a research paper. It asks for one product: an
investigator approves a conversation, an AI runs it inside set limits, every useful detail is
extracted with a link to the exact message it came from, and the findings are compared across
platforms and cases.

## The three rules that shape everything

1. **Nothing exists without its source message** (f, h, k, D7, D8). An identifier, a match, a
   fraud label and a profile line must all point to original messages. So the message is the
   root record, and it is never edited.
2. **The investigator decides; the AI proposes** (c, d, j, D4). Starting needs approval, anything
   outside scope needs fresh approval, and matches stay "pending" until someone accepts them.
3. **Never claim more than is true** (g, D1, D10). A shared phone number is not proof of one
   person. A simulator is not an integration. A connector without credentials is not operational.

## Requirements and where they are met

| Brief | Requirement | Phase |
|---|---|---|
| a | Six platform connectors, separate histories, link and contact detection, failures reported | 4 |
| b | Adaptive browser agent for shops; stops on CAPTCHA or login | 5 |
| c | Case creation, target accounts, objective, permitted scope | 1, 2 |
| d | Context-aware replies, no repeated questions, pause and escalate | 3 |
| e | Four coordinated agents that exchange information | 3 |
| f | 13 kinds of information; observed / claim / inference | 1 rules, 3 model |
| g | Cross-platform matching; exact kept apart from similar | 1 |
| h | Fraud pattern labels backed by quoted source | 1 rules, 3 model |
| i | One dashboard for platforms, conversations, findings, alerts | 2 |
| j | Approve, limit, take over, pause, stop, correct, audit | 1, 2 |
| k | Evidence-linked account profile | 2 |
| l | Evidence record, SHA-256, original kept apart from AI output | 1, 6 |
| m | PDF report, CSV and XLSX export | 6 |
| n | Shared connector contract, encrypted credentials, access control | 4, 7 |

## The six demonstrations that will be judged (section E)

| # | Must show | Hard part |
|---|---|---|
| 1 | Two live messaging platforms and two differently built shops | Instagram setup; adapting to unknown layouts |
| 2 | AI handles something unexpected | Cannot be a fixed question list |
| 3 | Several indicators, each linked to its message | Exact text positions, not just values |
| 4 | Same identifier in two conversations or platforms | Normalising formats before comparing |
| 5 | Pause, review, accept or reject a match | A rejected match must stay rejected |
| 6 | Export conversation, indicators, report | Hashes must be reproducible |

## Risks found, and the decision taken

| Risk | Decision |
|---|---|
| **8 GB of memory** on the development Mac limits what can be trained | Fine-tune a 1-2B model with QLoRA. Rules handle exact identifiers; the model handles language |
| **A small model will make mistakes** | It never has the last word: a separate scope guard checks each reply before sending, and investigators verify findings |
| **Instagram cannot open a conversation.** An app can reply only after the person writes first, normally within 24 hours, up to 1,000 bytes | The connector reports outbound contact as restricted, and engagements wait for a first message |
| **Instagram webhooks need the app set to Live**, and testers need roles on both the app and the account | Listed as an access requirement; status stays "pending" until a real message is received |
| **Meta's policy** asks for disclosure of automated chats where the law requires it | Demonstrations use consenting participants only, as D3 requires. Real use needs legal clearance |
| **Asking for an OTP or password**, even by accident | Hard-blocked in the guard and tested, not left to the prompt |
| **Wrongly linking people** | Matches name accounts, never individuals, and always carry the caution from section g |
| **Photos of real people beside the word "suspect"** | Never used. The app contains no photos at all; every picture is drawn by code from case data |
