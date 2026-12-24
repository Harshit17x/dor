# Dor

*Dor* (डोर) means thread. Dor is an investigator-controlled honeypot for online fraud cases. Every
finding stays tied to the exact message it came from.

- [What to submit, and where it is](docs/SUBMISSION.md)
- [What the brief asks for](docs/ANALYSIS.md), the [build plan](docs/PLAN.md) and the [original brief](docs/BRIEF.pdf)

## Screenshots

![Dor landing page](docs/screenshots/landing.png)

| Overview | Cases |
|---|---|
| ![Overview dashboard](docs/screenshots/dashboard.png) | ![Cases list](docs/screenshots/cases.png) |

| Conversation & extracted details | Linked accounts across cases |
|---|---|
| ![Conversation view with extracted findings and controls](docs/screenshots/conversation.png) | ![Linked accounts matching view](docs/screenshots/matches.png) |

![Case detail page with accounts, remarks, and exports](docs/screenshots/case-detail.png)

| Sample PDF report — summary | Sample PDF report — identifiers |
|---|---|
| ![Sample PDF investigation report page 1](docs/screenshots/report-page-1.png) | ![Sample PDF investigation report page 2](docs/screenshots/report-page-2.png) |

## Status

| Phase | State |
|---|---|
| 1. Core and evidence record | Done |
| 2. Interface | Done |
| 3. Own model and four agents | Done, on test chats. [Results and limits](training/README.md#results) |
| 4. Live platforms | Telegram, Instagram, WhatsApp, Messenger and X are built and tested against pretend services. **None has been used for real**: they need your keys. [Telegram](docs/TELEGRAM.md) takes about two minutes, [Instagram](docs/INSTAGRAM.md) longer |
| 5. Shop websites | Done, on the two included test shops. [How it works](docs/WEBSITES.md) |
| 6. Reports and export | Done: PDF, Excel, CSV and a full evidence pack. [Sample](sample/) |
| 7. Security and submission | Done: encrypted keys, switches, optional sign-in with roles, and a Docker version tested on an Apple chip Mac |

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

Open http://localhost:5173 and choose **Dor kholein**. It opens directly, without sign-in.

Anyone using this computer can then open every case. To ask for a name and password, put `DOR_LOGIN=on` in `.env` and restart Dor.

The app inside the main page is a made-up, read-only copy, so visitors never see real cases.

Reports and shop websites need Google Chrome. Running `npm run seed` again starts fresh, keeps the team, and keeps the old records in `data/`.

For a single production server on http://localhost:8787: `npm run build`, then `npm start`.

## The AI model

Our trained part is in `training/adapters/dor` (21 MB). It works on top of Qwen3.5-2B, a separate 1.7 GB download. You need a Mac
with an Apple chip and [uv](https://docs.astral.sh/uv/). Run these once:

```bash
uv venv training/.venv --python 3.14
```

```bash
uv pip install --python training/.venv/bin/python -r training/requirements.txt
```

```bash
training/.venv/bin/hf download mlx-community/Qwen3.5-2B-4bit --revision 674aaa7240b91e8012fcad5d791b7dfe5ba90207 --local-dir training/models/base-2b
```

No training is needed. [training/README.md](training/README.md) shows how the model was trained and scored. Without the model,
everything except AI replies still works.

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

Tested with Docker Desktop on an Apple chip Mac. The first build downloads a few hundred MB and the finished image is about 1.5 GB.
The model needs a Mac, so it stays outside the container. The Docker version keeps its own records, separate from `data/`.

Stop `npm run dev` first, because both use port 8787. Then, once only, make the password that Dor and the model share:

```bash
echo "DOR_MODEL_KEY=$(openssl rand -hex 24)" >> .env
```

Start the model:

```bash
npm run model:serve
```

In a second terminal:

```bash
docker compose up --build
```

Open http://127.0.0.1:8787. `docker compose down` stops Dor and keeps the
records. Adding `-v` deletes them for good.

The two test shops work for Dor's own browser, but you cannot open them in yours: they stay inside the container.

## Check it

```bash
npm test
npm run typecheck
```

## Copyright

Copyright © 2026 Harshit Bisht. All rights reserved. Hackathon organisers and judges may run and review it. See [LICENSE](LICENSE) for details.
