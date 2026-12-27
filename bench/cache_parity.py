"""Require exact token equality on the pinned model."""

import argparse

from bench.baseline import PROMPTS
from engine.config import Settings
from engine.decoding import cached_greedy, encode, greedy
from engine.loading import load_reference
from engine.model import Qwen2

FIXED = PROMPTS + [
    "What is the capital of " + country + "?"
    for country in (
        "France Italy Japan Canada Australia Germany Spain Portugal China India "
        "Egypt Norway Sweden Finland Denmark Switzerland Peru Chile Brazil Argentina "
        "Poland Belgium Greece Ireland Austria Kenya Thailand Indonesia Vietnam Nepal"
    ).split()
]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=4)
    limit = parser.parse_args().limit
    reference, tokenizer = load_reference(Settings.from_env())
    model = Qwen2.from_reference(reference)
    for index, prompt in enumerate(FIXED, 1):
        ids = encode(tokenizer, prompt)
        expected = greedy(model, ids, limit)
        actual = cached_greedy(model, ids, limit)
        if actual != expected:
            raise AssertionError((prompt, expected, actual))
        if index % 10 == 0:
            print(index, "prompts matched", flush=True)
