# Dor

*Dor* (डोर) means thread. Dor is an investigator-controlled honeypot for online fraud cases. Every
finding stays tied to the exact message it came from.

- [What the brief asks for](docs/ANALYSIS.md)
- [Build plan](docs/PLAN.md)
- [Original brief](docs/BRIEF.pdf)

## Status

| Phase | State |
|---|---|
| 1. Core and evidence record | Done |
| 2. Interface | Done |
| 3. Own model and four agents | Done, on test chats. [Results and limits](training/README.md#results) |
| 4. Telegram and Instagram | Instagram is built and tested against a pretend Instagram, not the real one. It needs your keys: [setup steps](docs/INSTAGRAM.md). Telegram is not started. No platform is connected |
| 5. Shop websites | Not started |
| 6. Reports and export | Not started |
| 7. Security and submission | Not started. There is no sign-in, so the server accepts local connections only |

All included cases are scripted test data with invented people, accounts and identifiers.

## Run it

Needs Node 24 or later.

```bash
npm install
npm run seed
npm run dev:server
```

In a second terminal:

```bash
npm run dev:web
```

Open http://localhost:5173 for the main page, then **Open Dor**. Running `npm run seed` again starts fresh and keeps the old records in `data/`.

For a single production server on http://localhost:8787: `npm run build`, then `npm start`.

## The AI model

The model runs on this computer and is not stored in git. [training/README.md](training/README.md) says how to download and train it
(about 40 minutes on an 8 GB M2). Without it, everything except AI replies still works.

To see it: open a test chat that is running and press **Practise with a test scammer**.

## Blind test with volunteers

People you know play the scammer in their own words, using invented details they write on a secret card first. Dor is then
scored against the card. With Dor running:

```bash
npm run blind
```

```bash
npm run blind -- score
```

## Check it

```bash
npm test
npm run typecheck
```
