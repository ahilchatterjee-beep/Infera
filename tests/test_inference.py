import weakref
from threading import Event

import pytest
import torch

from engine.decoding import cached_greedy
from engine.inference import Engine
from engine.model import Qwen2
from engine.sampling import Sampling
from tests.conftest import TinyTokenizer


@pytest.mark.parametrize("size", [1025, 1280])
def test_chunked_prefill_matches_full_prompt(reference, size):
    model = Qwen2.from_reference(reference)
    tokenizer = TinyTokenizer()
    prompt = "a" * size
    ids = tokenizer.apply_chat_template([{"content": prompt}])
    expected = cached_greedy(model, ids, 3)
    engine = Engine(model, tokenizer)
    try:
        request = engine.submit(prompt, 3)
        assert list(request.tokens()) == expected
        assert not request.cache.layers
    finally:
        engine.close()


def test_full_input_window(reference):
    engine = Engine(Qwen2.from_reference(reference), TinyTokenizer())
    try:
        req = engine.submit("a" * 8192, 2)
        assert len(list(req.tokens())) == 2
        assert not req.cache.layers
    finally:
        engine.close()


def test_cancel_during_long_prefill(reference, monkeypatch):
    from engine import inference

    entered, release = Event(), Event()
    original = inference.next_logits

    def hold(*args):
        result = original(*args)
        entered.set()
        assert release.wait(10)
        return result

    monkeypatch.setattr(inference, "next_logits", hold)
    engine = Engine(Qwen2.from_reference(reference), TinyTokenizer())
    try:
        req = engine.submit("a" * 8192, 1)
        assert entered.wait(5)
        assert req.cache.length == inference.PREFILL_CHUNK
        engine.cancel(req)
        release.set()
        assert list(req.tokens()) == []
        assert not req.cache.layers
        assert req.generated == 0
    finally:
        release.set()
        engine.close()


def test_idle_worker_releases_last_request(reference):
    engine = Engine(Qwen2.from_reference(reference), TinyTokenizer())
    try:
        released = Event()
        request = engine.submit("last", 1)
        ref = weakref.ref(request, lambda _: released.set())
        assert len(list(request.tokens())) == 1
        del request
        assert released.wait(timeout=2)
        assert ref() is None
    finally:
        engine.close()


def test_engine(reference):
    model = Qwen2.from_reference(reference)
    engine = Engine(model, TinyTokenizer(), batch_size=2)
    try:
        a = engine.submit("a", 5)
        b = engine.submit("abc", 3)
        c, d = [engine.submit("hi", 6, Sampling(1, 0.9, 42)) for _ in range(2)]
        with pytest.raises(ValueError):
            engine.submit("", 1)
        with pytest.raises(ValueError):
            engine.submit("a", 0)
    finally:
        engine.close()
    assert list(a.tokens()) == cached_greedy(model, torch.tensor([[1]]), 5)
    assert list(b.tokens()) == cached_greedy(model, torch.tensor([[1, 2, 3]]), 3)
    assert list(c.tokens()) == list(d.tokens())
    assert engine.scheduler.counts() == (0, 0)
    assert not any(r.cache.length for r in (a, b, c, d))
    with pytest.raises(RuntimeError):
        engine.submit("a")


def test_output_budget_respects_model_positions(reference):
    model = Qwen2.from_reference(reference)
    model.config.max_position_embeddings = 4096
    engine = Engine(model, TinyTokenizer())
    try:
        for limit in [4097, 1.5, True]:
            with pytest.raises(ValueError, match="Output limit"):
                engine.submit("a", limit)
        with pytest.raises(ValueError, match="context window"):
            engine.submit("a", 4096)
        assert engine.submit("a").limit == 1024
    finally:
        engine.close()


def test_recovery(reference, monkeypatch):
    engine = Engine(Qwen2.from_reference(reference), TinyTokenizer())
    try:
        with monkeypatch.context() as patch:
            patch.setattr("engine.inference.next_logits", lambda *args: 1 / 0)
            request = engine.submit("first")
            with pytest.raises(RuntimeError):
                list(request.tokens())
        assert len(list(engine.submit("next", 1).tokens())) == 1
    finally:
        engine.close()
