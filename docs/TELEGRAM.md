# Connect Telegram

Dor uses Telegram's official Bot API. Status: **works with the real Telegram** since 24 December 2026. The first chat had 7 messages in and
7 AI replies out. Attachments, edits and Telegram's sending limits have only been tested against a simulated Telegram.

Use only people who agreed to take part. Dor asks you to confirm this before each live chat.

## 1. Make a bot (you do this, about two minutes)

1. In Telegram, open **@BotFather** and send `/newbot`.
2. Choose a name and a username ending in `bot`. Do not pretend to be a real person or company.
3. BotFather sends a token. Anyone who has it controls the bot, so never paste it into a chat, a screenshot or git.

## 2. Give Dor the token (you do this)

In Dor, open **Platforms**, then **Telegram**, and paste the token there. It is stored encrypted.
Or put it in `.env` as `TELEGRAM_BOT_TOKEN` and restart Dor.

No public address or tunnel is needed: Dor asks Telegram for new messages.

## 3. First real chat

1. In Dor, make a case. Add the tester's Telegram username and untick "This is a test case". If they have no username, use
   their numeric Telegram id.
2. Open the chat, tick that the person agreed, and approve it.
3. The tester opens the bot, presses **Start** and writes. A bot cannot write first.
   Approve the chat first: Dor ignores what was written before that, so they would have to write again.
4. Dor saves it, checks its reply, and answers. **Platforms** then shows Telegram as connected.

## How it behaves

| Situation | What Dor does |
|---|---|
| A message from someone not listed in an approved chat | Saves nothing about them and does not answer |
| A message in a group, or from another bot | Ignores it |
| They press Start | Saves it and waits for a real message |
| They edit a message | Keeps the original, and saves the new wording after it |
| They share a contact card or a location | Writes the number or place into the record |
| Photos, voice notes, files | Notes that one was sent. It is not downloaded |
| Telegram says "too many requests" | Waits as long as it asks, then tries once more |
| Sending fails for another reason | Marks it failed and never sends it twice |
| They delete a message | Nothing. Telegram does not tell bots about it |
| Dor is off | Telegram keeps new messages for 24 hours, then drops them |
