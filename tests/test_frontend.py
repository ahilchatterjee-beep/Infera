from fastapi.testclient import TestClient

from engine.inference import Engine
from engine.model import Qwen2
from server.app import create_app
from tests.conftest import TinyTokenizer


def test_built_ui_and_live_api(tmp_path, reference):
    assets = tmp_path / "assets"
    assets.mkdir()
    (tmp_path / "index.html").write_text("<title>Infera</title>")
    (assets / "app.js").write_text("export default 1")
    app = create_app(
        lambda: Engine(Qwen2.from_reference(reference), TinyTokenizer()),
        ui_dist=tmp_path,
    )
    with TestClient(app) as client:
        assert "Infera" in client.get("/").text
        assert client.get("/assets/app.js").text == "export default 1"
        assert client.get("/api/health").json() == {"status": "ok"}
        res = client.post(
            "/api/generate",
            json=dict(
                prompt="hello", max_new_tokens=3, temperature=0, top_p=1, seed=None
            ),
        )
        assert res.headers["content-type"].startswith("text/event-stream")
        assert res.text.count("event: token") == 3
        assert '"finish_reason": "length"' in res.text
        assert client.get("/api/metrics").json()["generated_tokens"] == 3
        assert client.get("/metrics").json()["completed"] == 1
        assert client.get("/docs").status_code == 200
        assert client.get("/api/missing").status_code == 404


def test_api_only(tmp_path):
    client = TestClient(create_app(ui_dist=tmp_path))
    assert client.get("/").status_code == 404
    assert "/generate" in client.get("/openapi.json").json()["paths"]
