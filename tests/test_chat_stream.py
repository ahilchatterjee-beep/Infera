import pytest

from engine import chat
from engine.decoding import cached_greedy, encode
from engine.model import Qwen2
from tests.conftest import TinyTokenizer


def test_stream_parity_and_cleanup(reference, monkeypatch):
    model = Qwen2.from_reference(reference)
    tok = TinyTokenizer()
    prompt = "x" * 257
    model.generation_config.eos_token_id = []
    expected = cached_greedy(model, encode(tok, prompt), 4)
    cache = chat.KVCache()
    monkeypatch.setattr(chat, "KVCache", lambda: cache)
    stream = chat.stream_chat(model, tok, prompt, limit=4)
    assert next(stream) == tok.decode(expected[:1])
    assert cache.length == 257
    stream.close()
    assert cache.length == 0
    assert list(chat.stream_chat(model, tok, prompt, limit=4)) == [
        tok.decode(expected[:i]) for i in range(1, 5)
    ]
    assert cache.length == 0


def test_stream_history_stop_and_limits(reference, monkeypatch):
    model = Qwen2.from_reference(reference)
    tok = TinyTokenizer()
    messages = []

    def template(turns, **kwargs):
        messages[:] = turns
        return TinyTokenizer().apply_chat_template(turns)

    monkeypatch.setattr(tok, "apply_chat_template", template)
    model.generation_config.eos_token_id = list(range(64))
    assert not list(chat.stream_chat(model, tok, "next", [("hello", "world")]))
    assert [m["content"] for m in messages] == ["hello", "world", "next"]
    with pytest.raises(ValueError):
        list(chat.stream_chat(model, tok, "x", limit=0))
    with pytest.raises(ValueError):
        list(chat.stream_chat(model, tok, "x" * 8193))
