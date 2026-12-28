from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
import torch

from engine.decoding import encode, generate, greedy


def fake_model():
    model = MagicMock(device=torch.device("cpu"))
    model.config.max_position_embeddings = 8
    model.generation_config.eos_token_id = [2, 3]
    model.side_effect = [
        SimpleNamespace(logits=torch.tensor([[[0.0, 1.0, 0.0, 0.0]]])),
        SimpleNamespace(logits=torch.tensor([[[0.0, 0.0, 0.0, 2.0]]])),
    ]
    return model


def test_stop_and_decode():
    model = fake_model()
    tokenizer = MagicMock()
    tokenizer.apply_chat_template.return_value = torch.tensor([[0]])
    tokenizer.decode.return_value = "yes"
    assert generate(model, tokenizer, "Test", 5) == "yes"
    tokenizer.decode.assert_called_once_with([1, 3], skip_special_tokens=True)
    assert model.call_args.kwargs["input_ids"].tolist() == [[0, 1]]
    assert model.call_args.kwargs["use_cache"] is False


def test_cap():
    assert greedy(fake_model(), torch.tensor([[0]]), 1) == [1]
    with pytest.raises(ValueError):
        encode(None, " ")
    for limit in (-1, 0, 8):
        with pytest.raises(ValueError):
            greedy(fake_model(), torch.tensor([[0]]), limit)


def test_history_budget():
    from engine.decoding import encode_recent

    class Tokenizer:
        def apply_chat_template(self, messages, **kwargs):
            return ["".join(m["content"] for m in messages)]

    history = [("old", "reply"), ("b", "c"), ("d", "e")]
    for budget, expected in [(5, "bcdef"), (4, "def"), (2, "f"), (1, "f")]:
        assert encode_recent(Tokenizer(), "f", history, budget) == expected
    many = [("x", "y")] * 128
    for count in range(129):
        assert (
            encode_recent(Tokenizer(), "z", many, 2 * count + 1) == "xy" * count + "z"
        )
