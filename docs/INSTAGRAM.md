# Connect Instagram

Dor uses Meta's official messaging service. It needs no Instagram password. Status: the code is tested against a simulated
Instagram. It has **not** exchanged a message with the real one yet, and the app will say "Not connected" until it has.

Use only accounts you own, or people who agreed to take part. Dor asks you to confirm this before each live chat.

Menu names below come from Meta's documentation on 23 December 2026 and may differ slightly on your screen.

## 1. Accounts (you do this)

1. Make a new Instagram account for Dor. Do not use your own, and do not pretend to be a real person or company.
2. In its settings, switch it to a **Professional** account.
3. At [developers.facebook.com](https://developers.facebook.com), create an app: use case **Other**, type **Business**.
4. In the app, find **Instagram** and choose **Set up**. Open **API setup with Instagram login**.
5. Add Dor's Instagram account, then choose **Generate token**. The token lasts 60 days.
6. Under **App roles**, add the people who will play the scammer as testers. They must accept.

## 2. Keys (you do this)

```bash
cp .env.example .env
```

Open `.env` and fill it in yourself. The check below reads this file. Once it passes, you can enter the same keys in Dor under **Platforms**, where they
are stored encrypted, and empty the file. Never paste these values into a chat, a screenshot or git.

| Line | What goes there |
|---|---|
| `INSTAGRAM_ACCESS_TOKEN` | The token from step 5 |
| `INSTAGRAM_APP_SECRET` | The app secret on the Instagram setup page |
| `META_APP_SECRET` | The secret in the app's basic settings. Meta does not say which of the two signs its deliveries, so fill in both |
| `INSTAGRAM_VERIFY_TOKEN` | Any long random text you make up |
| `INSTAGRAM_ACCOUNT_ID` | Leave empty. The next command tells you |

```bash
npm run instagram
```

Do what it says and run it again until it reports that Instagram will deliver new messages. Then restart Dor.

## 3. A public address

Meta must be able to reach this computer over HTTPS, so you need a tunnel, such as Cloudflare Tunnel or ngrok, pointing at
port **8788**. That port only accepts Instagram deliveries. **Never point a tunnel at 8787 or 5173**: they show every case.

In the app's Instagram setup, under **Webhooks**, enter:

- Callback URL: `https://YOUR-ADDRESS/webhooks/instagram`
- Verify token: the same text as `INSTAGRAM_VERIFY_TOKEN`
- Field: `messages`

Meta's documentation says the app must be **Live** to deliver real messages.

## 4. First real chat

1. In Dor, make a case. Add the tester's Instagram username and untick "This is a test case".
2. Open the chat, tick that the person agreed, and approve it.
3. The tester sends the first message. Instagram does not let Dor write first.
4. Dor saves it, checks its reply, and answers. **Platforms** then shows Instagram as connected.

## How it behaves

| Situation | What Dor does |
|---|---|
| A message from someone not listed in an approved chat | Saves nothing about them and does not answer |
| A delivery without Meta's signature | Refuses it |
| The same delivery twice | Saves and answers once |
| 24 hours since their last message | Does not reply. Instagram does not allow it |
| Sending fails or times out | Marks it failed and never sends it twice |
| They unsend a message | Keeps the original and logs that it was taken back |
| Photos, voice notes, files | Notes that one was sent. It is not downloaded |

## Not known until we try it

- Which of the two secrets signs deliveries.
- Whether messages from people who are not testers arrive before Meta reviews the app.
- Meta may require an automated account to say so, and names California and Germany. Decide this with your supervisor.
