"""Infera on Hugging Face Gradio 6 / ZeroGPU."""

import json
import sys
from pathlib import Path

import spaces  # isort: skip
import gradio as gr
import torch
from transformers import AutoModelForCausalLM, AutoTokenizer

sys.path.insert(0, str(Path(__file__).with_name("engine.zip")))

from engine.chat import (  # noqa: E402
    HOSTED_MAX_TOKENS,
    hosted_limit,
    stream_chat,
    stream_tokens,
    web_duration,
)
from engine.config import MAX_HISTORY_TURNS  # noqa: E402
from engine.loading import MODEL, REVISION  # noqa: E402
from engine.model import Qwen2  # noqa: E402
from engine.sampling import Sampling  # noqa: E402


def load_model(device):
    reference = AutoModelForCausalLM.from_pretrained(
        MODEL,
        revision=REVISION,
        dtype=torch.float16 if device == "cuda" else torch.float32,
        use_safetensors=True,
        attn_implementation="eager",
    )
    # Transformers 5 groups rotary settings in rope_parameters.
    cfg = reference.config
    if cfg.rope_parameters["rope_type"] != "default":
        raise ValueError("Expected unscaled rotary embeddings")
    cfg.rope_theta = cfg.rope_parameters["rope_theta"]
    cfg.rope_scaling = None
    return Qwen2.from_reference(reference).to(device)


def turns(history):
    recent = history[-2 * MAX_HISTORY_TURNS :]
    if len(recent) % 2:
        raise ValueError("Incomplete chat turn")
    texts = []
    for index, message in enumerate(recent):
        if message["role"] != ("user", "assistant")[index % 2]:
            raise ValueError("Unexpected chat role")
        content = message["content"]
        if isinstance(content, list):
            content = "".join(p["text"] for p in content if p["type"] == "text")
        if not isinstance(content, str):
            raise ValueError("Text messages only")
        texts.append(content)
    return list(zip(texts[::2], texts[1::2], strict=True))


@spaces.GPU(duration=60)
def respond(message, history):
    torch.backends.cuda.matmul.allow_fp16_reduced_precision_reduction = False
    try:
        yield from stream_chat(
            model, tokenizer, message, turns(history), limit=HOSTED_MAX_TOKENS
        )
    except ValueError as exc:
        raise gr.Error(str(exc)) from exc


@spaces.GPU(duration=web_duration)
def generate(request: str) -> str:
    """Stream cumulative JSON snapshots so clients can recover skipped updates."""
    torch.backends.cuda.matmul.allow_fp16_reduced_precision_reduction = False
    try:
        body = json.loads(request)
        limit = hosted_limit(body["max_new_tokens"])
        history = body.get("history", [])
        if not isinstance(history, list) or len(history) > MAX_HISTORY_TURNS:
            raise ValueError("Invalid chat history.")
        pairs = [(turn["user"], turn["assistant"]) for turn in history]
        if not isinstance(body["prompt"], str) or not all(
            isinstance(text, str) for pair in pairs for text in pair
        ):
            raise ValueError("Text messages only.")
        sampling = Sampling(body["temperature"], body["top_p"], body.get("seed"))
        tokens = []
        for token in stream_tokens(
            model, tokenizer, body["prompt"], pairs, limit=limit, sampling=sampling
        ):
            tokens.append(token)
            if len(tokens) == 1 or len(tokens) % 8 == 0:
                yield json.dumps({"tokens": tokens})
        reason = "length" if len(tokens) == limit else "stop"
        yield json.dumps({"tokens": tokens, "finish_reason": reason})
    except (TypeError, KeyError, ValueError):
        yield json.dumps({"error": "Check prompt length and sampling settings."})


def interface():
    demo = gr.ChatInterface(
        respond,
        title="Infera",
        description=(
            "Qwen2-0.5B-Instruct · Custom PyTorch engine · Free ZeroGPU demo\n\n"
            f"Up to {HOSTED_MAX_TOKENS:,} tokens per reply within 60 GPU seconds. "
            "Queues and daily limits apply. "
            "Avoid sharing sensitive information."
        ),
        api_name="chat",
        concurrency_limit=1,
    )
    with demo:
        gr.api(generate, api_name="generate", concurrency_limit=1)
    return demo.queue(max_size=8)


if __name__ == "__main__":
    tokenizer = AutoTokenizer.from_pretrained(MODEL, revision=REVISION)
    model = load_model("cuda")
    interface().launch()
