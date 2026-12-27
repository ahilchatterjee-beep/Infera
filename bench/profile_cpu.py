"""Profile prefill and decode time while sweeping intra-op thread counts."""

import statistics
from time import perf_counter

import torch

from bench.baseline import PROMPTS
from engine.batching import next_logits
from engine.cache import KVCache
from engine.config import Settings
from engine.decoding import encode
from engine.loading import load_reference
from engine.model import Qwen2


def profile():
    reference, tokenizer = load_reference(Settings("cpu"))
    model = Qwen2.from_reference(reference)
    rows = [encode(tokenizer, p)[0] for p in PROMPTS[:8]]
    print("threads,prefill_ms,decode_ms")
    baseline = None
    for threads in (4, 8, 2):
        torch.set_num_threads(threads)
        times = []
        for _ in range(4):
            caches = [KVCache() for _ in rows]
            a = perf_counter()
            prefill = next_logits(model, rows, caches).argmax(-1, keepdim=True)
            b = perf_counter()
            decode = next_logits(model, list(prefill), caches).argmax(-1)
            c = perf_counter()
            tokens = (prefill.tolist(), decode.tolist())
            if baseline is None:
                baseline = tokens
            if tokens != baseline:
                raise RuntimeError("Changed token IDs")
            times.append(((b - a) * 1000, (c - b) * 1000))
        print(
            threads,
            *(round(statistics.median(x), 2) for x in zip(*times[1:], strict=True)),
            sep=",",
        )


if __name__ == "__main__":
    profile()
