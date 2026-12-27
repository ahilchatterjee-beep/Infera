import pytest
import torch

from engine.batching import next_logits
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


def test_bad_batch(reference):
    model = Qwen2.from_reference(reference)
    cache = KVCache()
    with pytest.raises(ValueError):
        next_logits(model, [torch.tensor([1])] * 2, [cache] * 2)
    with pytest.raises(ValueError):
        next_logits(model, [torch.tensor([])], [cache])
    assert not cache.layers
