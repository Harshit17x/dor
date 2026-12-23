# Dor

*Dor* (डोर) means thread. Dor is an investigator-controlled honeypot for online fraud cases. Every
finding stays tied to the exact message it came from.

- [What to submit, and where it is](docs/SUBMISSION.md)
- [What the brief asks for](docs/ANALYSIS.md), the [build plan](docs/PLAN.md) and the [original brief](docs/BRIEF.pdf)

## Status

| Phase | State |
|---|---|
| 1. Core and evidence record | Done |
| 2. Interface | Done |
| 3. Own model and four agents | Done, on test chats. [Results and limits](training/README.md#results) |
| 4. Live platforms | Telegram, Instagram, WhatsApp, Messenger and X are built and tested against pretend services. **None has been used for real**: they need your keys. [Telegram](docs/TELEGRAM.md) takes about two minutes, [Instagram](docs/INSTAGRAM.md) longer |
| 5. Shop websites | Done, on the two included test shops. [How it works](docs/WEBSITES.md) |
| 6. Reports and export | Done: PDF, Excel, CSV and a full evidence pack. [Sample](sample/) |
| 7. Security and submission | Sign-in, roles, encrypted keys and switches are done. The Docker files are written but have never been built |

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

Open http://localhost:5173 and choose **Dor kholein**. The first time, you make the admin account. The admin adds everyone else under **Aap aur team**.

The app inside the main page is a made-up, read-only copy, so visitors never see real cases.

Reports and shop websites need Google Chrome. Running `npm run seed` again starts fresh, keeps the team, and keeps the old records in `data/`.

For a single production server on http://localhost:8787: `npm run build`, then `npm start`.

## The AI model

The model runs on this computer and is not stored in git. [training/README.md](training/README.md) says how to download and train it
(about 40 minutes on an 8 GB M2). Without it, everything except AI replies still works.

To see it: open a test chat that is running and press **Test scammer ke saath practice**.

## Blind test with volunteers

People you know play the scammer in their own words, using invented details they write on a secret card first. Dor is then
scored against the card. On the computer where Dor runs:

```bash
npm run blind
```

```bash
npm run blind -- score
```

## Run it in Docker

Not built or tested yet. The model needs a Mac, so it stays outside the container. Put 20 or more random characters in `.env` as `DOR_MODEL_KEY`, then:

```bash
npm run model:serve
```

In a second terminal:

```bash
docker compose up --build
```

Open http://127.0.0.1:8787. The first admin needs the setup code printed in that terminal.

## Check it

```bash
npm test
npm run typecheck
```
