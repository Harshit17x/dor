# Check a shop website

Dor opens an approved website in a controlled browser, reads its pages, finds where to write to the seller and holds the
conversation there. It uses the Google Chrome already installed on this computer, with an empty temporary profile.

Status: works on the four included test shops, with the real AI model. It has **not** been tried on anyone else's website.
Use only your own sites, or sites whose owner gave written permission. Dor asks you to confirm this first.

## Try it with the test shops

1. With Dor running, open http://127.0.0.1:8790. The test shops run only on this computer.
2. In Dor, make a case. Choose **Shop website** and enter one of the addresses, for example `127.0.0.1:8790/stepkart`.
3. Open the chat and approve it. The browser starts at once.
4. Open the **Website** tab to see each step with a picture of the page.
5. To see it adapt, press **Use layout 2** on the test shops page during the chat.

| Test shop | Built with | What should happen |
|---|---|---|
| `/stepkart` | A chat box. Layout 2 puts it in a web component with other words and an icon button | Talks to the seller |
| `/trendyhaat` | An enquiry form with an answer page. Layout 2 moves it to another page, in Hinglish, with one more field | Talks to the seller |
| `/guarded` | A CAPTCHA | Stops and says why |
| `/members` | A login | Stops and says why |

## How it finds its way

- It reads the page as a screen reader does: what each thing is (a button, a text box) and what it is called.
- It scores these by meaning, in English, Hindi and Hinglish. No website has its own script. This part is ordinary code, not the AI model.
- It looks again before every message. If the place to write is gone, it searches the site again.
- It visits at most eight pages: payment, seller, product and contact pages first.

## What it keeps

- A picture of the page at each step. The activity log holds the picture's SHA-256.
- From each page, the lines with an identifier or a sign of fraud. They are saved as a source message, so every detail still points to the words it came from.
- Every message sent and received.

## What it never does

- Buy, pay, sign in, sign up, download, or get past a CAPTCHA.
- Leave the approved website, or open addresses inside this computer or network. The test shops are the only exception.
- Fill in anything personal. A form gets the test name and email in `DOR_WEB_NAME` and `DOR_WEB_EMAIL`. If it demands more, the browser stops.
- Continue after you pause the chat. That closes the browser.

## Limits

- Answers sent by email are not read.
- When the browser closes, the shop sees a new visitor next time.
- A chat hidden in a closed web component cannot be read.
- The picture shows the visible part of the page, not all of it.
- Internal addresses are refused by name and by looking them up. A website that changes its address between that check and the visit could get past it.
