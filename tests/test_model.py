import pytest
import torch
from transformers import Qwen2Config, Qwen2ForCausalLM

from bench.equivalence import compare
from engine.model import Qwen2


@pytest.fixture
def reference():
    torch.manual_seed(42)
    cfg = Qwen2Config(
        vocab_size=64,
        hidden_size=32,
        intermediate_size=48,
        num_hidden_layers=2,
        num_attention_heads=4,
        num_key_value_heads=2,
        tie_word_embeddings=True,
        attn_implementation="eager",
    )
    return Qwen2ForCausalLM(cfg).eval()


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
