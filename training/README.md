# Dor's own model

A small open model, [Qwen3.5-0.8B-4bit](https://huggingface.co/mlx-community/Qwen3.5-0.8B-4bit) (Apache-2.0), with
extra weights trained here on chats written for this project. It runs on the investigator's own computer and is started
with network downloads switched off, so case text stays there.

It does three small jobs: write the next reply, read the names, companies and places a person claims, and name the kind
of fraud. The summary of a chat is **not** written by the model. It is assembled from saved details, so it cannot add
anything that is not on record.

## The data

`build.ts` writes the training and test sets. Every chat, person, phone number and payment ID is invented.
There are 12 scam scripts for training and 6 different ones for testing, in English, Hindi and Hinglish. The test set
also uses names, cities, companies and "off script" lines that training never sees. The build stops if a test question
also appears in training, or if a training reply would be blocked by the safety guard.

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

## Fitting it in 8 GB

The trainer that comes with mlx-lm ran out of memory on this model, a known problem
([1956](https://github.com/ml-explore/mlx-lm/issues/1956), [1206](https://github.com/ml-explore/mlx-lm/issues/1206)).
`train.py` trains the top 8 of 24 layers and replaces the slow step-by-step loop in the model's special layers with an exact
matrix form. `check_ops.py` compares the two; they agree to about one part in a million.

