import csv
from concurrent.futures import ThreadPoolExecutor
from io import StringIO

from fastapi.testclient import TestClient

from bench.reliability import check
from engine.inference import Engine
from engine.model import Qwen2
from server.app import create_app
from tests.conftest import TinyTokenizer


def test_500(reference):
    output = StringIO()
    app = create_app(lambda: Engine(Qwen2.from_reference(reference), TinyTokenizer()))
    check(app, output)
    rows = list(csv.DictReader(StringIO(output.getvalue())))
    assert len(rows) == 11 and rows[-1]["requests"] == "500"
    assert all(row["live_cache_layers"] == "0" for row in rows)
    assert all(row["live_requests"] == "0" for row in rows)


def test_32_clients(reference):
    app = create_app(lambda: Engine(Qwen2.from_reference(reference), TinyTokenizer()))
    with TestClient(app) as client:

        def post(n):
            reply = client.post(
                "/generate", json={"prompt": "a" * (n + 1), "max_new_tokens": 4}
            )
            return reply.text

        with ThreadPoolExecutor(32) as pool:
            replies = list(pool.map(post, range(32)))
        assert all(r.count("event: token") == 4 and "event: done" in r for r in replies)
        metrics = client.get("/metrics").json()
        assert metrics["completed"] == 32 and metrics["generated_tokens"] == 128
        assert metrics["active_requests"] == metrics["queue_length"] == 0


def test_fragmented_unicode(reference):
    class Split(TinyTokenizer):
        def decode(self, ids, **kwargs):
            return ["", "\ufffd", "é"][len(ids)]

    app = create_app(lambda: Engine(Qwen2.from_reference(reference), Split()))
    with TestClient(app) as client:
        reply = client.post("/generate", json={"prompt": "a", "max_new_tokens": 2})
        assert reply.text.count(r"\u00e9") == 1
