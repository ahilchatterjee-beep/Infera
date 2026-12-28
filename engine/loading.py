"""Load a pinned reference model for CPU or one CUDA device."""

import logging

import torch
from huggingface_hub import constants, snapshot_download
from transformers import AutoModelForCausalLM, AutoTokenizer

from engine.config import Settings

MODEL = "Qwen/Qwen2-0.5B-Instruct"
REVISION = "c540970f9e29518b1d8f06ab8b24cba66ad77b6d"


def runtime(settings: Settings):
    if settings.device != "cpu":
        if torch.cuda.is_available():
            return torch.device("cuda:0"), torch.float16
        if settings.device == "cuda":
            raise RuntimeError("CUDA requested but unavailable")
    dtype = torch.bfloat16 if settings.cpu_dtype == "bfloat16" else torch.float32
    return torch.device("cpu"), dtype


@torch.inference_mode()
def validate(model, tokenizer):
    if model.config.model_type != "qwen2" or model.training:
        raise ValueError("Expected Qwen2 in evaluation mode")
    vocab = model.config.vocab_size
    if len(tokenizer) > vocab or tokenizer.eos_token_id is None:
        raise ValueError("Incompatible tokenizer")
    ids = tokenizer("Hello", return_tensors="pt").input_ids.to(model.device)
    logits = model(input_ids=ids, use_cache=False).logits
    if logits.shape != (*ids.shape, vocab) or not torch.isfinite(logits).all():
        raise ValueError("Invalid Qwen2 logits")


def load_reference(settings: Settings):
    device, dtype = runtime(settings)
    if device.type == "cuda":
        # Avoid FP16 partial reductions changing greedy ties between decode shapes.
        torch.backends.cuda.matmul.allow_fp16_reduced_precision_reduction = False
    source = MODEL
    if constants.HF_HUB_OFFLINE:
        # A local path prevents tokenizer metadata lookups in offline mode.
        source = snapshot_download(MODEL, revision=REVISION, local_files_only=True)
    tokenizer = AutoTokenizer.from_pretrained(source, revision=REVISION)
    model = (
        AutoModelForCausalLM.from_pretrained(
            source,
            revision=REVISION,
            dtype=dtype,
            use_safetensors=True,
            attn_implementation="eager",
        )
        .to(device)
        .eval()
    )
    validate(model, tokenizer)
    return model, tokenizer


if __name__ == "__main__":
    settings = Settings.from_env()
    settings.configure_logging()
    model, tokenizer = load_reference(settings)
    logging.info("Validated %s on %s in %s", MODEL, model.device, model.dtype)
