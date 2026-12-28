from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
import torch
from transformers import Qwen2Config, Qwen2ForCausalLM

from engine import loading
from engine.config import Settings


def test_device(monkeypatch):
    monkeypatch.setattr(torch.cuda, "is_available", lambda: False)
    assert loading.runtime(Settings()) == (torch.device("cpu"), torch.float32)
    with pytest.raises(RuntimeError, match="CUDA"):
        loading.runtime(Settings("cuda"))
    monkeypatch.setattr(torch.cuda, "is_available", lambda: True)
    assert loading.runtime(Settings()) == (torch.device("cuda:0"), torch.float16)
    assert loading.runtime(Settings("cpu"))[1] == torch.float32
    monkeypatch.setenv("LLM_CPU_DTYPE", "BFLOAT16")
    monkeypatch.setenv("LLM_DEVICE", "cpu")
    assert loading.runtime(Settings.from_env()) == (torch.device("cpu"), torch.bfloat16)
    assert loading.runtime(Settings("cuda", cpu_dtype="bfloat16"))[1] == torch.float16


@pytest.mark.parametrize("device", ["cpu", "cuda"])
def test_reduction_policy(monkeypatch, device):
    policy = SimpleNamespace(allow_fp16_reduced_precision_reduction=True)
    monkeypatch.setattr(torch.backends.cuda, "matmul", policy)
    monkeypatch.setattr(torch.cuda, "is_available", lambda: True)
    monkeypatch.setattr(loading.constants, "HF_HUB_OFFLINE", False)
    monkeypatch.setattr(loading.AutoTokenizer, "from_pretrained", MagicMock())
    factory = MagicMock()
    monkeypatch.setattr(loading.AutoModelForCausalLM, "from_pretrained", factory)
    monkeypatch.setattr(loading, "validate", MagicMock())
    loading.load_reference(Settings(device))
    assert policy.allow_fp16_reduced_precision_reduction == (device == "cpu")
    expected = torch.float16 if device == "cuda" else torch.float32
    assert factory.call_args.kwargs["dtype"] == expected


def test_reference(monkeypatch):
    monkeypatch.setattr(loading.constants, "HF_HUB_OFFLINE", False)
    model = Qwen2ForCausalLM(
        Qwen2Config(
            vocab_size=32,
            hidden_size=16,
            intermediate_size=32,
            num_hidden_layers=1,
            num_attention_heads=2,
            num_key_value_heads=1,
        )
    )
    tokenizer = MagicMock()
    tokenizer.__len__.return_value = 32
    tokenizer.return_value = SimpleNamespace(input_ids=torch.tensor([[2, 3]]))
    for factory, instance in (
        (loading.AutoTokenizer, tokenizer),
        (loading.AutoModelForCausalLM, model),
    ):
        monkeypatch.setattr(
            factory, "from_pretrained", MagicMock(return_value=instance)
        )
    assert loading.load_reference(Settings("cpu")) == (model, tokenizer)
    assert not model.training
    assert loading.AutoTokenizer.from_pretrained.call_args.kwargs["revision"] == (
        loading.REVISION
    )
    with torch.no_grad():
        model.lm_head.weight.fill_(float("nan"))
    with pytest.raises(ValueError, match="logits"):
        loading.validate(model, tokenizer)
    tokenizer.eos_token_id = None
    with pytest.raises(ValueError, match="tokenizer"):
        loading.validate(model, tokenizer)
