import pytest
import torch

from engine.batching import _stable_logits, next_logits
from engine.cache import KVCache
from engine.model import Qwen2


def test_mixed_requests(reference):
    model = Qwen2.from_reference(reference)
    rows = [torch.tensor([3, 4, 2]), torch.tensor([7])]
    caches = [KVCache(), KVCache()]
    full = rows.copy()
    for step in range(5):
        if step == 2:
            rows.insert(0, torch.tensor([2, 5, 4, 1, 3]))
            caches.insert(0, KVCache())
            full.insert(0, rows[0])
        actual = next_logits(model, rows, caches)
        expected = torch.stack([model(seq[None]).logits[0, -1] for seq in full])
        torch.testing.assert_close(actual, expected)
        assert actual.argmax(-1).tolist() == expected.argmax(-1).tolist()
        assert [cache.length for cache in caches] == [seq.numel() for seq in full]
        rows = list(actual.argmax(-1).view(-1, 1).unbind())
        full = [torch.cat([x, y]) for x, y in zip(full, rows, strict=True)]
        for values in (rows, caches, full):
            values.reverse()


def test_bf16_solo_and_mixed_decode(reference):
    model = Qwen2.from_reference(reference).bfloat16()
    a, b = KVCache(), KVCache()
    prefix = torch.tensor([3, 4, 5])
    next_logits(model, [prefix], [a])
    actual = next_logits(model, [torch.tensor([6]), torch.tensor([7, 8])], [a, b])
    expected = torch.stack(
        [
            model(torch.tensor([[3, 4, 5, 6]])).logits[0, -1],
            model(torch.tensor([[7, 8]])).logits[0, -1],
        ]
    )
    assert actual.dtype == torch.bfloat16
    torch.testing.assert_close(actual, expected, rtol=0.02, atol=0.005)
    assert (a.length, b.length) == (4, 2)
    last = next_logits(model, [torch.tensor([9])], [a])
    full = model(torch.tensor([[3, 4, 5, 6, 9]])).logits[:, -1]
    torch.testing.assert_close(last, full, rtol=0.02, atol=0.005)
    assert b.length == 2


def test_bad_batch(reference):
    model = Qwen2.from_reference(reference)
    cache = KVCache()
    with pytest.raises(ValueError):
        next_logits(model, [torch.tensor([1])] * 2, [cache] * 2)
    with pytest.raises(ValueError):
        next_logits(model, [torch.tensor([])], [cache])
    assert not cache.layers


@torch.inference_mode()
def test_stable_decode_with_joins_and_key_boundary(reference):
    model = Qwen2.from_reference(reference)
    # Cross a key block boundary, split more than eight decodes, and add a prefill.
    prefixes = [torch.arange(n) % 60 for n in [63, 64, 2, 3, 4, 5, 6, 7, 8, 9, 10]]
    states = [KVCache() for _ in prefixes]
    solo = KVCache()
    _stable_logits(model, prefixes, states)
    _stable_logits(model, prefixes[:1], [solo])
    rows = [torch.tensor([i + 1]) for i in range(len(states))]
    rows.insert(1, torch.tensor([4, 5, 6]))
    states.insert(1, KVCache())
    expected = [torch.cat((p, torch.tensor([i + 1]))) for i, p in enumerate(prefixes)]
    expected.insert(1, rows[1])
    for _ in range(2):
        scores = _stable_logits(model, rows, states)
        single = _stable_logits(model, rows[:1], [solo])
        torch.testing.assert_close(scores[0], single[0], rtol=0, atol=0)
        ref = torch.stack([model(s[None]).logits[0, -1] for s in expected])
        torch.testing.assert_close(scores, ref)
        assert [state.length for state in states] == list(map(len, expected))
        rows = list(scores.argmax(-1).view(-1, 1).unbind())
        expected = [torch.cat(pair) for pair in zip(expected, rows, strict=True)]


def test_stable_validation_before_cache_mutation(reference):
    model = Qwen2.from_reference(reference)
    cache = KVCache()
    with pytest.raises(ValueError):
        _stable_logits(model, [torch.tensor([1, 2]), torch.tensor([3])], [cache, cache])
    assert not cache.layers
