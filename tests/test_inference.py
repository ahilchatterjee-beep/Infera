import weakref
from threading import Event

import pytest
import torch

from engine.decoding import cached_greedy
from engine.inference import Engine
from engine.model import Qwen2
from engine.sampling import Sampling
from tests.conftest import TinyTokenizer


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
