"""Uncached, single-request reference decoding."""

import argparse

import torch

from engine.cache import KVCache
from engine.config import Settings
from engine.loading import load_reference


def encode(tokenizer, prompt, history=()):
    if not prompt.strip():
        raise ValueError("Prompt must contain text")
    messages = []
    for user, assistant in history:
        messages.append({"role": "user", "content": user})
        messages.append({"role": "assistant", "content": assistant})
    messages.append({"role": "user", "content": prompt})
    return tokenizer.apply_chat_template(
        messages,
        tokenize=True,
        return_dict=False,
        add_generation_prompt=True,
        return_tensors="pt",
    )


def encode_recent(tokenizer, prompt, history, budget):
    """Keep the longest suffix of whole turns that fits the templated input."""
    ids = encode(tokenizer, prompt)[0]
    if not history or len(ids) >= budget:
        return ids
    # Probe recent pairs first to avoid tokenizing a huge discarded prefix.
    low, high = 1, len(history)
    count = 1
    while low <= high:
        candidate = encode(tokenizer, prompt, history[-count:])[0]
        if len(candidate) <= budget:
            ids = candidate
            low = count + 1
        else:
            high = count - 1
        count = min(count * 2, high) if high == len(history) else (low + high) // 2
    return ids


def stop_ids(model):
    eos = model.generation_config.eos_token_id
    return {eos} if isinstance(eos, int) else set(eos or ())


@torch.inference_mode()
def greedy(model, ids, limit, *, cache=None):
    """Return generated IDs, including the terminal token if one was sampled."""
    if limit < 1 or ids.shape[1] + limit > model.config.max_position_embeddings:
        raise ValueError("Invalid generation length for context window")
    stops = stop_ids(model)
    output = []
    ids = ids.to(model.device)
    for _ in range(limit):
        if cache is None:
            logits = model(input_ids=ids, use_cache=False).logits
        else:
            logits = model(input_ids=ids, use_cache=True, cache=cache).logits
        token = logits[:, -1].argmax(-1, keepdim=True)
        output.append(token.item())
        if output[-1] in stops:
            break
        ids = torch.cat((ids, token), dim=1) if cache is None else token
    return output


def cached_greedy(model, ids, limit):
    cache = KVCache()
    try:
        return greedy(model, ids, limit, cache=cache)
    finally:
        cache.clear()


def generate(model, tokenizer, prompt, limit):
    tokens = greedy(model, encode(tokenizer, prompt), limit)
    return tokenizer.decode(tokens, skip_special_tokens=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("prompt")
    parser.add_argument("--limit", type=int, default=32)
    args = parser.parse_args()
    print(generate(*load_reference(Settings.from_env()), args.prompt, args.limit))
