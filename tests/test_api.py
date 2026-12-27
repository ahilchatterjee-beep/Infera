import json

from fastapi.testclient import TestClient

from engine.inference import Engine
from engine.model import Qwen2
from server.app import create_app
from tests.conftest import TinyTokenizer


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
        for body in (
            {"prompt": " "},
            {"prompt": "a", "top_p": 0},
            {"prompt": "x", "seed": -1},
        ):
            assert client.post("/generate", json=body).status_code == 422


def test_stream_error(reference, monkeypatch):
    monkeypatch.setattr("engine.inference.next_logits", lambda *args: 1 / 0)
    app = create_app(lambda: Engine(Qwen2.from_reference(reference), TinyTokenizer()))
    with TestClient(app) as client:
        r = client.post("/generate", json={"prompt": "x"})
        assert "event: error" in r.text and "division" not in r.text
