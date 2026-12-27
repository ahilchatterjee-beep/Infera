"""Paired serial generation, omitting HTTP and tokenization for both paths."""

import csv
import statistics
import sys
from time import perf_counter

import torch
from transformers import GenerationConfig

from bench.baseline import PROMPTS
from engine.config import Settings
from engine.decoding import cached_greedy, encode
from engine.loading import load_reference
from engine.model import Qwen2


def measure():
    hf, tokenizer = load_reference(Settings.from_env())
    custom = Qwen2.from_reference(hf)
    config = GenerationConfig(
        max_new_tokens=4,
        do_sample=False,
        eos_token_id=hf.generation_config.eos_token_id,
        pad_token_id=hf.generation_config.pad_token_id,
    )
    ids = [encode(tokenizer, p).to(hf.device) for p in PROMPTS[:4]]

    def reference(x):
        return hf.generate(
            x, attention_mask=torch.ones_like(x), generation_config=config
        )[0, x.shape[1] :].tolist()

    methods = {"hf": reference, "custom": lambda x: cached_greedy(custom, x, 4)}
    for method in methods.values():
        method(ids[0])
    writer = csv.writer(sys.stdout, lineterminator="\n")
    writer.writerow(["method", "run", "tokens_per_s"])
    results = {name: [] for name in methods}
    for repeat in range(3):
        outputs = {}
        for name in list(methods)[:: (-1) ** repeat]:
            start = perf_counter()
            outputs[name] = [methods[name](x) for x in ids]
            speed = sum(map(len, outputs[name])) / (perf_counter() - start)
            writer.writerow([name, repeat + 1, speed])
            results[name].append(speed)
        if outputs["hf"] != outputs["custom"]:
            raise AssertionError("Token mismatch")
    for name, values in results.items():
        writer.writerow([name, "median", statistics.median(values)])


if __name__ == "__main__":
    measure()
