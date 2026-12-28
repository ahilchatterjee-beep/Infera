"""Single-request generation for hosts that allocate a GPU per function call."""

import json

from engine.batching import next_logits
from engine.cache import KVCache
from engine.config import (
    MAX_HISTORY_TURNS,
    MAX_INPUT_TOKENS,
    MAX_MESSAGE_CHARS,
    MAX_OUTPUT_TOKENS,
    PREFILL_CHUNK,
)
from engine.decoding import encode_recent, stop_ids
from engine.sampling import Sampler, Sampling

HOSTED_MAX_TOKENS = 1024


def hosted_limit(value: object) -> int:
    if type(value) is not int or not 1 <= value <= HOSTED_MAX_TOKENS:
        raise ValueError(f"Choose a response length from 1 to {HOSTED_MAX_TOKENS}.")
    return value


def stream_chat(model, tokenizer, prompt, history=(), *, limit=256):
    text = ""
    for _, fragment in stream_tokens(model, tokenizer, prompt, history, limit=limit):
        if fragment:
            text += fragment
            yield text


def stream_tokens(model, tokenizer, prompt, history=(), *, limit=256, sampling=None):
    """Yield actual token IDs and Unicode-safe deltas."""
    if type(limit) is not int or not 1 <= limit <= MAX_OUTPUT_TOKENS:
        raise ValueError("Invalid response length")
    history = history[-MAX_HISTORY_TURNS:]
    if len(prompt) > MAX_MESSAGE_CHARS or any(
        len(text) > MAX_MESSAGE_CHARS for pair in history for text in pair
    ):
        raise ValueError("Message too long")
    budget = min(MAX_INPUT_TOKENS, model.config.max_position_embeddings - limit)
    row = encode_recent(tokenizer, prompt, history, budget)
    if len(row) > budget:
        raise ValueError("Prompt exceeds the context window")
    stops = stop_ids(model)
    sample = Sampler(sampling or Sampling(), model.device)
    tokens = []
    emitted = 0
    cache = KVCache()
    try:
        while row.numel() > PREFILL_CHUNK:
            next_logits(model, [row[:PREFILL_CHUNK]], [cache])
            row = row[PREFILL_CHUNK:]
        for _ in range(limit):
            token = sample(next_logits(model, [row], [cache])[0])
            if token in stops:
                break
            tokens.append(token)
            text = tokenizer.decode(
                tokens, skip_special_tokens=True, clean_up_tokenization_spaces=False
            )
            stable = text.rstrip("\ufffd")
            yield token, stable[emitted:]
            emitted = len(stable)
            row = row.new_tensor([token])
    finally:
        cache.clear()


def web_duration(request: str) -> int:
    """Reserve GPU seconds by output budget, with extra prefill time for long chats."""
    try:
        limit = hosted_limit(json.loads(request)["max_new_tokens"])
    except (ValueError, TypeError, KeyError):
        return 10
    # Allow 10 seconds of overhead plus one second per 12 decode steps.
    prefill = min(7, len(request) // 4096)
    return min(60, 10 + prefill + (limit + 11) // 12)
