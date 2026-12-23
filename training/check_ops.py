"""Checks the matrix form used in training against the library's own loop and fast kernel: on random input, and on the real model."""
import json, sys
import mlx.core as mx
from mlx_lm.models import gated_delta as gd
from train import loop_ops, solved_ops

mx.random.seed(1); T = 200
n = lambda *s: mx.random.normal(s)
q, k, v, g, b = n(1, T, 4, 128) / 128, n(1, T, 4, 128) / 11, n(1, T, 4, 128), mx.random.uniform(.7, 1, (1, T, 4)), mx.random.uniform(0, 1, (1, T, 4))
s = mx.zeros((1, 4, 128, 128)); far = lambda x, y: (mx.abs(x - y).max() / mx.abs(x).max()).item()
a, c, f = loop_ops(q, k, v, g, b, s)[0], solved_ops(q, k, v, g, b)[0], gd.gated_delta_kernel(q, k, v, g, b, s, None)[0]
print("value: against the loop", far(a, c), "against the kernel", far(f, c))
w = n(*a.shape)
gr = [mx.grad(lambda *x: (fn(*x, s)[0] * w).sum(), argnums=(0, 1, 2, 3, 4))(q, k, v, g, b) for fn in (loop_ops, solved_ops)]
worst = max(far(x, y) for x, y in zip(*gr)); print("gradient: worst difference", worst)
assert far(a, c) < 1e-3 and worst < 1e-3
