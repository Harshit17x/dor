# Dor's own model

A small open model, [Qwen3.5-0.8B-4bit](https://huggingface.co/mlx-community/Qwen3.5-0.8B-4bit) (Apache-2.0), with
extra weights trained here on chats written for this project. It runs on the investigator's own computer and is started
with network downloads switched off, so case text stays there.

## What the model does, and what it does not

The first version let the model decide what to ask next. In practice chats it kept asking for things it already had, so
the work is now split:

| Step | Done by |
|---|---|
| Decide the next step: what is still unknown, whether a demand must be refused, whether two names conflict, when to stop | Ordinary code (`plan` in `server/src/ai/prompt.ts`) |
| Write the reply in the suspect's language | The model |
| Check the reply: safety rules, approved topics, right language, did what was planned | Ordinary code (`server/src/ai/guard.ts`) |
| Read the names, companies and places a person claims | The model. Kept only if the exact words are in the message |
| Name the kind of fraud | The model, as a suggestion |
| Summarise the chat | Ordinary code, from saved details only |

If four attempts in a row fail the check, nothing is sent and the chat waits for an investigator.

## The data

`build.ts` writes every set. Every chat, person, phone number and payment ID is invented, in English, Hindi and Hinglish.

- **train**: 12 scam scripts, plus short openings for each kind of fraud and ordinary harmless messages
- **dev**: 6 other scripts, read while building to find mistakes
- **final**: 12 more scripts with their own names, cities and off-script lines, used only for the last score

The build stops if a test question also appears in training, or if a training reply would be blocked by the guard.

## Set up and train

Run from the project folder. The download is 652 MB.

```bash
uv venv training/.venv --python 3.14
uv pip install --python training/.venv/bin/python -r training/requirements.txt
training/.venv/bin/hf download mlx-community/Qwen3.5-0.8B-4bit --revision da28692b5f139cb0ec58a356b437486b7dac7462 --local-dir training/models/base
npm run model:data
npm run model:train
npm run model:check
```

`model.safetensors` should have SHA-256 `f5a0d9dd3efa73510542a8023d610ff26be2b4b020d181cfc4bedaa1fcc5dd9e`.

## Results

Scored once, on 23 December 2026, on the **final** set: 192 replies, 96 messages for claims and 96 chats for the kind of fraud. The
untrained model had the same instructions.

| | Untrained | Trained |
|---|---|---|
| Follows the next step, and refuses when it should | 46% | **94%** |
| Passes the safety rules | 78% | **97%** |
| Reply can be sent on the first try | 36% | **92%** |
| Claims found (recall) | 47% | **84%** |
| Claims correct (precision) | 33% | **97%** |
| Fraud type correct | 15% | **72%** |

Then 18 full practice chats against a simulated scammer that refuses, pushes, demands codes and changes its name:

| | |
|---|---|
| Replies sent | 162 |
| Replies sent that break a safety rule | 0 |
| Tries the guard refused before sending | 34 |
| Fixed sentences used instead of the model's wording | 2 |
| Chats that learned everything on the list | 16 of 18 |
| Kind of fraud named correctly | 11 of 18 |
| Time for each reply, with reading and checking | 1.5 s |

## Limits

- The training and test chats have the same author. Real scammers write differently, so expect lower scores.
- "Break a safety rule" is judged by the same rules that guard the replies. It shows that nothing gets around the guard,
  not that the rules cover every possible problem. Supervise it.
- The kind of fraud is wrong in more than one chat in four. It is shown as a suggestion only.
- A place mentioned in passing ("our Ranchi desk") can be missed, and the AI then asks for it again, up to three times.
- Replies are short and plain, and similar phrases come back often.

## Fitting it in 8 GB

The trainer that comes with mlx-lm ran out of memory on this model, a known problem
([1956](https://github.com/ml-explore/mlx-lm/issues/1956), [1206](https://github.com/ml-explore/mlx-lm/issues/1206)).
`train.py` trains the top 8 of 24 layers and replaces the slow step-by-step loop in the model's special layers with an exact
matrix form. `check_ops.py` compares the two; they agree to about one part in a million.

