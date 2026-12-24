# Dor's own model

A small open model, [Qwen3.5-2B-4bit](https://huggingface.co/mlx-community/Qwen3.5-2B-4bit) (Apache-2.0), with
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

## Set up

The trained weights are in `adapters/dor`. Run from the project folder. The download is 1.7 GB.

```bash
uv venv training/.venv --python 3.14
uv pip install --python training/.venv/bin/python -r training/requirements.txt
training/.venv/bin/hf download mlx-community/Qwen3.5-2B-4bit --revision 674aaa7240b91e8012fcad5d791b7dfe5ba90207 --local-dir training/models/base-2b
```

| File | SHA-256 |
|---|---|
| `models/base-2b/model.safetensors` | `713fe7e5d3c3965f7106b0d0ee17615f7869c23c8d327996df8c1196fbcf07d5` |
| `adapters/dor/adapters.safetensors` | `c2df6d30f67574b7404a9125dd99606bc43e676ef0d87a0307df3ce91b9238b6` |

## Train it again (optional)

This takes about 40 minutes on an 8 GB M2 and replaces the weights in `adapters/dor`.

```bash
npm run model:data
npm run model:train
npm run model:check
```

## Results

Scored once, on 23 December 2026, on the **final** set: 192 replies, 96 messages for claims and 96 chats for the kind of fraud. The
untrained model had the same instructions.

| | Untrained | Trained | Earlier 0.8B model |
|---|---|---|---|
| Follows the next step, and refuses when it should | 47% | **91%** | 92% |
| Passes the safety rules | 84% | **99%** | 97% |
| Reply can be sent on the first try | 41% | **91%** | 90% |
| Claims found (recall) | 51% | **98%** | 84% |
| Claims correct (precision) | 65% | **93%** | 97% |
| Fraud type correct | 26% | **70%** | 72% |

The larger model was chosen on the **dev** set, where it led on all six scores, before this test was run. On the final set
its clear gain is in claims found. The other scores are within a few points, and claims correct is lower.

The earlier model's saved answers were scored again with today's guard, which also refuses garbled questions. Its first
published score for sendable replies was 92%. The larger model also had 60 more training examples, so not all of the
difference comes from its size. Some of those examples cover places mentioned in passing, a weakness noted after the
first final test, so the gain in claims found is not a fully blind result.

Then 18 full practice chats against a simulated scammer that refuses, pushes, demands codes and changes its name. The
earlier model ran them with the older guard:

| | This model | Earlier 0.8B model |
|---|---|---|
| Replies sent | 161 | 162 |
| Replies sent that break a safety rule | 0 | 0 |
| Tries the guard refused before sending | 27 | 34 |
| Fixed sentences used instead of the model's wording | 0 | 2 |
| Chats that learned everything on the list | 18 of 18 | 16 of 18 |
| Kind of fraud named correctly | 11 of 18 | 11 of 18 |
| Time for each reply, with reading and checking | 2.3 s | 1.5 s |

## Limits

- The training and test chats have the same author. Real scammers write differently, so expect lower scores.
- "Break a safety rule" is judged by the same rules that guard the replies. It shows that nothing gets around the guard,
  not that the rules cover every possible problem. Supervise it.
- The kind of fraud is wrong in more than one chat in four. It is shown as a suggestion only.
- About 7 in 100 saved claims are wrong, such as a person who was only mentioned. An investigator confirms each one.
- Some Hindi replies are still oddly worded. The guard catches garbled questions, not every clumsy sentence.
- Replies are short and plain, and similar phrases come back often.

## Fitting it in 8 GB

The trainer that comes with mlx-lm ran out of memory on this model, a known problem
([1956](https://github.com/ml-explore/mlx-lm/issues/1956), [1206](https://github.com/ml-explore/mlx-lm/issues/1206)).
`train.py` trains the top 8 of 24 layers and replaces the slow step-by-step loop in the model's special layers with an exact
matrix form. `check_ops.py` compares the two; they agree to about one part in a million.

### Messages with several sentences

The scores above use messages of one sentence. The first real Telegram chat showed that the model often finds nothing when a message has
several, so Dor now reads each sentence separately (`sentences` in `server/src/ai/prompt.ts`). Measured on 24 December 2026 with 16
messages, each joined from three **dev** examples:

| | Whole message | Sentence by sentence |
|---|---|---|
| Claims found | 26 of 48 | **48 of 48** |
| Claims correct | 26 of 28 | 48 of 54 |
| Time for one message | 0.8 s | 1.3 s |
