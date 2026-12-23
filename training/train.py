"""LoRA fine-tune of the top layers of the 4-bit base model, written to fit in 8 GB. `python train.py EXAMPLES TOP_LAYERS [OUT] [BASE]`

mlx-lm's own trainer runs out of memory on this model: in training mode its gated-delta layers use a per-token loop and keep
every step (ml-explore/mlx-lm issues 1956 and 1206). Here the lower layers are frozen and stay on the fast path, the loop is
replaced by an exact matrix form (check_ops.py compares them), and only answer tokens go through the 248,320-word output."""
import json, os, random, sys, time
import mlx.core as mx, mlx.nn as nn, mlx.optimizers as optim
from mlx.utils import tree_flatten, tree_map
from mlx_lm import load
from mlx_lm.models import gated_delta
from mlx_lm.tuner.utils import linear_to_lora_layers
from model import HERE, tokens

ACCUMULATE, PEAK, SCALE = 4, 3e-4, 2.0  # chosen by comparing three settings on 200 examples each
loop_ops = gated_delta.gated_delta_ops


@mx.custom_function
def invert(m):
    return mx.linalg.tri_inv(m, upper=False, stream=mx.cpu)


@invert.vjp
def invert_vjp(m, cotangent, inverse):
    t = inverse.swapaxes(-1, -2)
    return -(t @ cotangent @ t)


def solved_ops(q, k, v, g, beta, state=None, mask=None):
    """Same result as gated_delta_ops from an empty state, without its per-token loop.

    The loop is S[t] = g[t] S[t-1] + d[t] k[t]', with d[t] = beta[t] (v[t] - g[t] S[t-1] k[t]) and output S[t] q[t].
    Unrolled, S[t] is a sum of d[s] k[s]' decayed by P[t,s] = g[s+1]...g[t]. So d solves the lower-triangular system
    (I + beta L) d = beta v with L[t,s] = P[t,s] (k[s].k[t]) for s < t, and the output is R d with R[t,s] = P[t,s] (k[s].q[t])."""
    q, k, v, g, beta = [x.astype(mx.float32) for x in (q, k, v, g, beta)]
    n = v.shape[2] // k.shape[2]
    if n > 1: q, k = mx.repeat(q, n, 2), mx.repeat(k, n, 2)
    q, k, v = [x.transpose(0, 2, 1, 3) for x in (q, k, v)]  # [batch, head, time, size]
    b = beta.transpose(0, 2, 1)[..., None]
    c = mx.cumsum(mx.log(mx.maximum(g, 1e-30)), axis=1).transpose(0, 2, 1)
    decay = mx.exp(mx.minimum(c[..., :, None] - c[..., None, :], 0))
    kt = k.swapaxes(-1, -2)
    d = invert(mx.eye(k.shape[2]) + b * mx.tril(decay * (k @ kt), -1)) @ (b * v)
    return (mx.tril(decay * (q @ kt)) @ d).transpose(0, 2, 1, 3), None


gated_delta.gated_delta_ops = solved_ops


def read(tok, name):
    out = []
    for l in open(os.path.join(HERE, f"data/{name}.jsonl")):
        r = json.loads(l); p = tokens(tok, r["prompt"])
        out.append((p + tok.encode(r["answer"] + "<|im_end|>", add_special_tokens=False), len(p)))
    return out


if __name__ == "__main__":
    count, top = int(sys.argv[1]), int(sys.argv[2])
    out = sys.argv[3] if len(sys.argv) > 3 else os.path.join(HERE, "adapters/dor")
    base = sys.argv[4] if len(sys.argv) > 4 else "base"
    os.makedirs(out, exist_ok=True); mx.random.seed(7); random.seed(7); mx.set_cache_limit(400 * 1024 * 1024)
    model, tok = load(os.path.join(HERE, "models", base))
    lora = {"rank": 16, "scale": SCALE, "dropout": 0.0}
    model.freeze(); linear_to_lora_layers(model, top, lora)
    body = getattr(model, "language_model", model).model
    cut = len(body.layers) - top
    json.dump({"base": base, "fine_tune_type": "lora", "num_layers": top, "lora_parameters": lora}, open(os.path.join(out, "adapter_config.json"), "w"))
    from mlx_lm.models.base import create_attention_mask

    def lower(x):
        h = body.embed_tokens(x); m = create_attention_mask(h, None)
        for l in body.layers[:cut]: h = l(h, mask=None if l.is_linear else m)
        return mx.stop_gradient(h)

    def loss(model, h, y, start):
        m = create_attention_mask(h, None)
        for l in body.layers[cut:]: h = l(h, mask=None if l.is_linear else m)
        logits = body.embed_tokens.as_linear(body.norm(h[:, start:]))
        return nn.losses.cross_entropy(logits.astype(mx.float32), y, reduction="mean")

    def inputs(ex):
        t, n = ex; x = mx.array([t]); h = lower(x[:, :-1]); mx.eval(h)
        return h, x[:, n:], n - 1

    def mode(training):
        model.eval()
        if training:
            for l in body.layers[cut:]: l.train()

    def validate(rows):
        mode(False); v = [loss(model, *inputs(e)).item() for e in rows]; return sum(v) / len(v)

    train_rows, valid_rows = read(tok, "train"), read(tok, "valid")
    order = []
    while len(order) < count: e = list(range(len(train_rows))); random.shuffle(e); order += e
    updates = max(1, count // ACCUMULATE); warm = max(1, updates // 20)
    rate = optim.join_schedules([optim.linear_schedule(PEAK / 50, PEAK, warm), optim.cosine_decay(PEAK, updates - warm + 1, PEAK / 10)], [warm])
    opt, grad_of = optim.AdamW(learning_rate=rate, weight_decay=0.01, bias_correction=True), nn.value_and_grad(model, loss)
    save = lambda: mx.save_safetensors(os.path.join(out, "adapters.safetensors"), dict(tree_flatten(model.trainable_parameters())))
    print(f"{sum(v.size for _, v in tree_flatten(model.trainable_parameters())):,} trainable numbers in {top} of {len(body.layers)} layers", flush=True)
    log, total, recent, t0 = [], None, [], time.time()
    if count >= 200: log.append({"seen": 0, "valid": validate(valid_rows)}); print(log[-1], flush=True)
    mode(True); mx.reset_peak_memory(); t0 = time.time()
    for i, j in enumerate(order[:count], 1):
        value, g = grad_of(model, *inputs(train_rows[j]))
        total = g if total is None else tree_map(mx.add, total, g); mx.eval(total, value); recent.append(value.item())
        if i % ACCUMULATE == 0:
            total, _ = optim.clip_grad_norm(tree_map(lambda x: x / ACCUMULATE, total), 1.0)
            opt.update(model, total); total = None; mx.eval(model.trainable_parameters(), opt.state)
        if i % max(4, count // 40) == 0:
            log.append({"seen": i, "train": round(sum(recent) / len(recent), 4), "seconds": round(time.time() - t0), "memory_gb": round(mx.get_peak_memory() / 1e9, 2)}); recent = []
            print(log[-1], flush=True); save(); json.dump(log, open(os.path.join(out, "log.json"), "w"))
        if count >= 200 and i % (count // 4) == 0:
            log.append({"seen": i, "valid": round(validate(valid_rows), 4)}); print(log[-1], flush=True); mode(True)
    save(); json.dump(log, open(os.path.join(out, "log.json"), "w"))
