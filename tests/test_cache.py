import pytest
import torch

from bench.cache_parity import FIXED
from engine.cache import KVCache
from engine.decoding import cached_greedy, greedy
from engine.model import Qwen2


def test_chunk_positions_and_cleanup(reference):
    model = Qwen2.from_reference(reference)
    a, b = KVCache(), KVCache()
    ids = torch.tensor([[1, 2, 3, 4, 5]])
    model(ids[:, :3], use_cache=True, cache=a)
    model(ids[:, 1:2], use_cache=True, cache=b)
    assert a.length == 3 and b.length == 1
    out = model(ids[:, 3:], use_cache=True, cache=a)
    torch.testing.assert_close(out.logits, model(ids).logits[:, 3:])
    assert len(a.layers) == 2
    for key, value in a.layers.values():
        assert key.shape == value.shape == (1, 2, 5, 8)
    a.clear()
    assert a.length == 0 and not a.layers
    assert b.length == 1
    b.clear()


def test_invalid_cache():
    with pytest.raises(ValueError):
        KVCache().append(0, torch.zeros(3), torch.zeros(4))


def test_parity(reference):
    model = Qwen2.from_reference(reference)
    assert len(set(FIXED)) == 50
    for size in (1, 3, 8):
        ids = torch.arange(size).unsqueeze(0)
        expected = greedy(model, ids, 10)
        assert len(expected) == 10
        assert expected == cached_greedy(model, ids, 10)


def test_cleanup_on_error(reference, monkeypatch):
    cache = KVCache()
    monkeypatch.setattr("engine.decoding.KVCache", lambda: cache)
    model = Qwen2.from_reference(reference)

    def fail(*args):
        assert cache.length > 0
        raise RuntimeError("interrupted")

    model.model.layers[1].register_forward_pre_hook(fail)
    with pytest.raises(RuntimeError, match="interrupted"):
        cached_greedy(model, torch.tensor([[1]]), 2)
    assert not cache.layers
