from fastapi.testclient import TestClient

from engine.inference import Engine
from engine.model import Qwen2
from server.app import create_app
from tests.conftest import TinyTokenizer


def test_metrics(reference):
    engine = Engine(Qwen2.from_reference(reference), TinyTokenizer())
    with TestClient(create_app(lambda: engine)) as client:
        assert client.get("/health").json() == {"status": "ok"}
        empty = client.get("/metrics").json()
        assert empty["device"] == "cpu"
        assert empty["precision"] == "float32"
        assert empty["mean_ttft_seconds"] is None
        assert empty["tokens_per_second"] == 0
        client.post("/generate", json={"prompt": "abc", "max_new_tokens": 3})
        data = client.get("/metrics").json()
        assert data["completed"] == 1
        assert data["generated_tokens"] == 3
        assert data["tokens_per_second"] > 0
        assert data["mean_ttft_seconds"] >= 0
        assert data["active_requests"] == data["queue_length"] == 0
        engine.close()
        assert client.get("/health").status_code == 503
