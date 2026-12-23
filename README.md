# Dor

*Dor* (डोर) means thread. Dor is an investigator-controlled honeypot for online fraud cases. Every
finding is tied by a visible thread to the exact words it came from.

- [What the brief asks for](docs/ANALYSIS.md)
- [Build plan](docs/PLAN.md)
- [Original brief](docs/BRIEF.pdf)
- [Photo credits](docs/PHOTO-CREDITS.md)

## Status

| Phase | State |
|---|---|
| 1. Core and evidence record | Done |
| 2. Interface | Done |
| 3. Own model and four agents | Not started. No AI replies are sent yet |
| 4. Telegram and Instagram | Not started. No platform is connected |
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

Open http://localhost:5173. Running `npm run seed` again starts fresh and keeps the old records in `data/`.

For a single production server on http://localhost:8787: `npm run build`, then `npm start`.

## Check it

```bash
npm test
npm run typecheck
```
