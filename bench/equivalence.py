"""Compare every decoder input, final hidden state and vocabulary score."""

import torch

from engine.config import Settings
from engine.decoding import encode
from engine.loading import load_reference
from engine.model import Qwen2


@torch.inference_mode()
def compare(reference, ids):
    custom = Qwen2.from_reference(reference)
    expected = reference(ids, output_hidden_states=True, use_cache=False)
    actual = custom(ids, output_hidden_states=True)
    tolerance = 1e-4 if reference.dtype == torch.float32 else 0.02
    errors = []
    for a, b in zip(
        (*actual.hidden_states, actual.logits),
        (*expected.hidden_states, expected.logits),
        strict=True,
    ):
        torch.testing.assert_close(a, b, atol=tolerance, rtol=tolerance)
        errors.append((a - b).abs().max().item())
    return errors


if __name__ == "__main__":
    reference, tokenizer = load_reference(Settings.from_env())
    ids = encode(tokenizer, "What is the capital of France?").to(reference.device)
    errors = compare(reference, ids)
    print("Max hidden error", max(errors[:-1]), "max logit error", errors[-1])
