import pytest
import torch

from bench.equivalence import compare
from engine.model import Qwen2


def test_equivalence(reference):
    assert len(compare(reference, torch.tensor([[1, 4, 2, 3], [2, 6, 8, 7]]))) == 4


def test_causal(reference):
    model = Qwen2.from_reference(reference)
    assert model.lm_head.weight is model.model.embed_tokens.weight
    x = torch.tensor([[1, 4, 3], [1, 4, 5]])
    scores = model(x).logits
    torch.testing.assert_close(scores[0, :2], scores[1, :2])
    reference.config.use_sliding_window = True
    with pytest.raises(ValueError):
        Qwen2.from_reference(reference)
