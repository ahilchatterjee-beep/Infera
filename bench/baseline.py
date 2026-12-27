"""Serial baseline. Time model execution including prefill, excluding tokenization."""

import argparse
import csv
import sys
from time import perf_counter

import torch

from engine.config import Settings
from engine.decoding import encode, greedy
from engine.loading import load_reference

PROMPTS = [
    "Give one fact about " + subject + "."
    for subject in (
        "Mars",
        "Saturn",
        "Venus",
        "the Moon",
        "the Sun",
        "oceans",
        "rivers",
        "forests",
        "mountains",
        "deserts",
        "whales",
        "bees",
        "owls",
        "tigers",
        "dolphins",
        "gravity",
        "light",
        "sound",
        "magnets",
        "electricity",
    )
]


def baseline(model, tokenizer, limit, stream):
    writer = csv.writer(stream, lineterminator="\n")
    writer.writerow(
        ["prompt", "device", "tokens", "seconds", "tokens_per_s", "peak_bytes"]
    )
    gpu = model.device.type == "cuda"
    greedy(model, encode(tokenizer, "Hello"), 1)
    for prompt in PROMPTS:
        ids = encode(tokenizer, prompt).to(model.device)
        if gpu:
            torch.cuda.synchronize()
            torch.cuda.reset_peak_memory_stats()
        start = perf_counter()
        tokens = greedy(model, ids, limit)
        if gpu:
            torch.cuda.synchronize()
        elapsed = perf_counter() - start
        peak = torch.cuda.max_memory_allocated() if gpu else ""
        writer.writerow(
            [prompt, model.device, len(tokens), elapsed, len(tokens) / elapsed, peak]
        )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=32)
    baseline(
        *load_reference(Settings.from_env()), parser.parse_args().limit, sys.stdout
    )
