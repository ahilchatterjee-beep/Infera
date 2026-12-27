"""Uncached, single-request reference decoding."""

import argparse

import torch

from engine.config import Settings
from engine.loading import load_reference


def encode(tokenizer, prompt):
    if not prompt.strip():
        raise ValueError("Prompt must contain text")
    return tokenizer.apply_chat_template(
        [{"role": "user", "content": prompt}],
        tokenize=True,
        add_generation_prompt=True,
        return_tensors="pt",
    )


def stop_ids(model):
    eos = model.generation_config.eos_token_id
    return {eos} if isinstance(eos, int) else set(eos)


@torch.inference_mode()
def greedy(model, ids, limit):
    """Return generated IDs, including the terminal token if one was sampled."""
    if limit < 1 or ids.shape[1] + limit > model.config.max_position_embeddings:
        raise ValueError("Invalid generation length for context window")
    stops = stop_ids(model)
    output = []
    ids = ids.to(model.device)
    for _ in range(limit):
        logits = model(input_ids=ids, use_cache=False).logits
        token = logits[:, -1].argmax(-1, keepdim=True)
        output.append(token.item())
        if output[-1] in stops:
            break
        ids = torch.cat((ids, token), dim=1)
    return output


def generate(model, tokenizer, prompt, limit):
    tokens = greedy(model, encode(tokenizer, prompt), limit)
    return tokenizer.decode(tokens, skip_special_tokens=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("prompt")
    parser.add_argument("--limit", type=int, default=32)
    args = parser.parse_args()
    print(generate(*load_reference(Settings.from_env()), args.prompt, args.limit))
