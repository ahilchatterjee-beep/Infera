import json
import subprocess
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from server import retrieval
from server.app import create_app


@pytest.mark.parametrize("path", ["/retrieve", "/api/retrieve"])
def test_local_lookup(monkeypatch, path):
    client = TestClient(create_app())
    question = "How much is €10 in USD?"
    body = {"question": question, "mode": "web", "readPages": True}
    monkeypatch.setattr(retrieval.shutil, "which", lambda _: "node")

    def run(args, **options):
        assert args == ["node", str(retrieval.SCRIPT)]
        assert json.loads(options["input"]) == body
        assert options["timeout"] == 24
        return SimpleNamespace(stdout=b'{"status":429,"body":{"error":"limit"}}')

    monkeypatch.setattr(retrieval.subprocess, "run", run)
    response = client.post(path, json=body)
    assert response.status_code == 429
    assert response.json() == {"error": "limit"}
    assert "no-store" in response.headers["cache-control"]
    for invalid in ({"history": []}, {"question": "X" * 501}, {"mode": "other"}):
        assert client.post(path, json={**body, **invalid}).status_code == 422


def test_reader_unavailable(monkeypatch):
    client = TestClient(create_app())
    monkeypatch.setattr(retrieval.shutil, "which", lambda _: None)
    body = {"question": "NASA"}
    assert client.post("/api/retrieve", json=body).status_code == 503
    monkeypatch.setattr(retrieval.shutil, "which", lambda _: "node")

    def timeout(*args, **kwargs):
        raise subprocess.TimeoutExpired("node", 24)

    monkeypatch.setattr(retrieval.subprocess, "run", timeout)
    for _ in range(3):
        assert client.post("/api/retrieve", json=body).status_code == 503
