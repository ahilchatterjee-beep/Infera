import pytest
import torch
from transformers import Qwen2Config, Qwen2ForCausalLM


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


class TinyTokenizer:
    def apply_chat_template(self, messages, **kwargs):
        return (torch.arange(len(messages[0]["content"])) % 60 + 1)[None]

    def decode(self, ids, **kwargs):
        return "".join(chr(65 + i % 26) for i in ids)
