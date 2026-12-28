from threading import Event

from fastapi.testclient import TestClient

from engine import inference
from engine.model import Qwen2
from server.app import create_app
from tests.conftest import TinyTokenizer


def test_limits_and_cancel(reference, monkeypatch):
    entered, release = Event(), Event()
    original = inference.next_logits

    def hold(*args):
        scores = original(*args)
        entered.set()
        assert release.wait(10)
        return scores

    monkeypatch.setattr(inference, "next_logits", hold)
    engine = inference.Engine(Qwen2.from_reference(reference), TinyTokenizer(), 1, 1)
    with TestClient(create_app(lambda: engine)) as client:
        try:
            active = engine.submit("a")
            assert entered.wait(5)
            assert active.cache.length == 1
            queued = engine.submit("b")
            data = client.get("/metrics").json()
            assert data["queue_length"] == data["active_requests"] == 1
            for body, status in (
                ({"prompt": "x"}, 429),
                ({"prompt": "x" * 8192}, 429),
                ({"prompt": "x" * 8193}, 413),
                ({"prompt": "x" * 32769}, 413),
                ({"prompt": "a", "max_new_tokens": 4097}, 422),
            ):
                assert client.post("/generate", json=body).status_code == status
            engine.cancel(queued)
            assert engine.scheduler.counts() == (0, 1)
            engine.cancel(active)
        finally:
            release.set()
        assert active.output.get(timeout=5) is None
        assert not active.cache.layers
        assert client.get("/metrics").json()["cancelled"] == 2
        assert engine.scheduler.counts() == (0, 0)
        assert (
            client.post(
                "/generate", json={"prompt": "ok", "max_new_tokens": 1}
            ).status_code
            == 200
        )
