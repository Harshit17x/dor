"""Runs the local model. `python model.py test SET OUT [ADAPTER]` answers a test set; `python model.py serve ADAPTER` answers requests line by line on stdin."""
import json, os, sys, time

os.environ["HF_HUB_OFFLINE"] = "1"  # Case text never leaves this machine.
HERE = os.path.dirname(os.path.abspath(__file__))


def tokens(tokenizer, p):
    return tokenizer.apply_chat_template(
        [{"role": "system", "content": p["system"]}, {"role": "user", "content": p["user"]}],
        add_generation_prompt=True, enable_thinking=False, tokenize=True, return_dict=False)


def base_of(adapter):
    """The base model an adapter was trained on. Its name is saved next to the adapter, so the two cannot be mixed up."""
    if not adapter: return os.environ.get("DOR_BASE", "base")
    with open(os.path.join(adapter, "adapter_config.json")) as f: return json.load(f).get("base", "base")


class Model:
    def __init__(self, adapter=None):
        import mlx.core as mx
        from mlx_lm import load
        mx.set_cache_limit(256 * 1024 * 1024)
        self.model, self.tok = load(os.path.join(HERE, "models", base_of(adapter)), adapter_path=adapter)

    def answer(self, p, temp=0.0, limit=90):
        from mlx_lm import stream_generate
        from mlx_lm.sample_utils import make_sampler
        out = ""
        for r in stream_generate(self.model, self.tok, tokens(self.tok, p), max_tokens=limit, sampler=make_sampler(temp=temp, top_p=0.9 if temp else 0.0)):
            out += r.text
        return out.strip()


if __name__ == "__main__":
    mode = sys.argv[1]
    if mode == "test":
        m, t0 = Model(sys.argv[4] if len(sys.argv) > 4 else None), time.time()
        rows = [json.loads(l) for l in open(os.path.join(HERE, f"data/{sys.argv[2]}.jsonl"))]
        with open(sys.argv[3], "w") as f:
            for r in rows:
                f.write(json.dumps({**r, "output": m.answer(r["prompt"])}, ensure_ascii=False) + "\n")
        print(f"{len(rows)} answers, {(time.time() - t0) / len(rows):.2f} s each")
    else:
        # Replies go to a private copy of stdout, so a library that prints cannot break the protocol.
        out = os.fdopen(os.dup(1), "w"); os.dup2(2, 1)
        m = Model(sys.argv[2])
        print(json.dumps({"ready": True}), file=out, flush=True)
        for line in sys.stdin:
            q = json.loads(line)
            try:
                res = {"id": q["id"], "text": m.answer(q["prompt"], q.get("temp", 0.0))}
            except Exception as e:  # report it to the server, keep serving
                res = {"id": q["id"], "error": str(e)}
            print(json.dumps(res, ensure_ascii=False), file=out, flush=True)
