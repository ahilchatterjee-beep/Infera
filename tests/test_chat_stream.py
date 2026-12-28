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


def test_web_tokens_match_chat(reference):
    model = Qwen2.from_reference(reference)
    model.generation_config.eos_token_id = []
    tok = TinyTokenizer()
    expected = cached_greedy(model, encode(tok, "hi"), 5)
    events = list(chat.stream_tokens(model, tok, "hi", limit=5))
    assert [token for token, _ in events] == expected
    assert "".join(fragment for _, fragment in events) == tok.decode(expected)


def test_stream_incomplete_unicode(reference, monkeypatch):
    model = Qwen2.from_reference(reference)
    model.generation_config.eos_token_id = []
    tok = TinyTokenizer()
    monkeypatch.setattr(
        tok, "decode", lambda ids, **kw: "\ufffd" if len(ids) == 1 else "🌐"
    )
    assert [s for _, s in chat.stream_tokens(model, tok, "hi", limit=2)] == ["", "🌐"]


def test_web_duration():
    assert chat.web_duration('{"max_new_tokens": 32}') == 13
    assert chat.web_duration('{"max_new_tokens": 128}') == 21
    assert chat.web_duration('{"max_new_tokens": 512}') == 53
    assert chat.web_duration('{"max_new_tokens": 512}' + " " * 40000) == 60
    for bad in ("invalid", "{}", "null", '{"max_new_tokens": 9999}'):
        assert chat.web_duration(bad) == 10


@pytest.mark.parametrize("limit", [513, 768, 1024])
def test_long_web_request(limit):
    assert chat.hosted_limit(limit) == limit
    assert chat.web_duration('{"max_new_tokens": %d}' % limit) in range(53, 61)


@pytest.mark.parametrize("limit", [0, True, 1024.5, 1025, "1024", None])
def test_invalid_web_request(limit):
    with pytest.raises(ValueError):
        chat.hosted_limit(limit)
