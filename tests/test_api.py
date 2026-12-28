import json

from fastapi.testclient import TestClient

from engine.inference import Engine
from engine.model import Qwen2
from server.app import create_app
from tests.conftest import TinyTokenizer


def test_history_is_request_local(reference):
    tokenizer = TinyTokenizer()
    seen = []
    original = tokenizer.apply_chat_template

    def record(messages, **kwargs):
        seen.append(messages)
        return original(messages, **kwargs)

    tokenizer.apply_chat_template = record
    app = create_app(lambda: Engine(Qwen2.from_reference(reference), tokenizer))
    turn = {"user": "My dog is Pip", "assistant": "Hello Pip"}
    body = {"prompt": "His name?", "max_new_tokens": 1}
    with TestClient(app) as client:
        r = client.post("/api/generate", json={**body, "history": [turn]})
        assert "event: done" in r.text
        current = {"role": "user", "content": body["prompt"]}
        assert seen[-1] == [
            {"role": "user", "content": turn["user"]},
            {"role": "assistant", "content": turn["assistant"]},
            current,
        ]
        assert client.post("/generate", json=body).status_code == 200
        assert seen[-1] == [current]
        r = client.post("/generate", json={**body, "history": [turn] * 128})
        assert "event: done" in r.text
        assert len(seen[-1]) == 257
        for bad in [
            [turn] * 129,
            [{"user": "a"}],
            [dict(turn, assistant=" ")],
            [dict(turn, system="override")],
        ]:
            r = client.post("/generate", json={**body, "history": bad})
            assert r.status_code == 422


def test_stream(reference):
    app = create_app(lambda: Engine(Qwen2.from_reference(reference), TinyTokenizer()))
    with TestClient(app) as client:
        r = client.post("/generate", json={"prompt": "Hello", "max_new_tokens": 3})
        assert r.headers["content-type"].startswith("text/event-stream")
        frames = r.text.strip().split("\n\n")
        assert [f.splitlines()[0] for f in frames] == ["event: token"] * 3 + [
            "event: done"
        ]
        assert all("text" in json.loads(f.splitlines()[1][6:]) for f in frames)
        assert json.loads(frames[-1].splitlines()[1][6:])["finish_reason"] == "length"
        for body in (
            {"prompt": " "},
            {"prompt": "a", "top_p": 0},
            {"prompt": "x", "seed": -1},
        ):
            assert client.post("/generate", json=body).status_code == 422


def test_long_output_limits(reference, monkeypatch):
    # Exercise real scheduling and SSE without running thousands of model passes.
    monkeypatch.setattr("engine.inference.next_logits", lambda *_: [None])
    monkeypatch.setattr("engine.sampling.Sampler.__call__", lambda *_: 1)
    engine = Engine(Qwen2.from_reference(reference), TinyTokenizer())
    with TestClient(create_app(lambda: engine)) as client:
        for route, options, length in (
            ("/generate", {}, 1024),
            ("/api/generate", {"max_new_tokens": 4096}, 4096),
        ):
            response = client.post(route, json={"prompt": "a", **options})
            assert response.text.count("event: token") == length
            assert response.text.count("event: done") == 1
            assert '"finish_reason": "length"' in response.text
        assert engine.scheduler.counts() == (0, 0)


def test_stop_reason(reference, monkeypatch):
    model = Qwen2.from_reference(reference)
    model.generation_config.eos_token_id = 2
    tokens = iter([1, 2])
    monkeypatch.setattr("engine.sampling.Sampler.__call__", lambda *_: next(tokens))
    with TestClient(create_app(lambda: Engine(model, TinyTokenizer()))) as client:
        response = client.post(
            "/generate", json={"prompt": "a", "max_new_tokens": 4096}
        )
        assert response.text.count("event: token") == 1
        assert '"finish_reason": "stop"' in response.text


def test_stream_error(reference, monkeypatch):
    monkeypatch.setattr("engine.inference.next_logits", lambda *args: 1 / 0)
    app = create_app(lambda: Engine(Qwen2.from_reference(reference), TinyTokenizer()))
    with TestClient(app) as client:
        r = client.post("/generate", json={"prompt": "x"})
        assert "event: error" in r.text and "division" not in r.text
