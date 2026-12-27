import asyncio
import json
from io import StringIO
from types import SimpleNamespace

import httpx
import pytest

from bench.http_parity import TraceEngine, check
from engine.metrics import Metrics
from engine.model import Qwen2
from server.app import create_app
from tests.conftest import TinyTokenizer


def test_staggered_streams_match_serial(reference):
    engine = TraceEngine(Qwen2.from_reference(reference), TinyTokenizer())
    app = create_app(lambda: engine)
    output = StringIO()

    async def run():
        async with app.router.lifespan_context(app):
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app), base_url="http://test"
            ) as client:
                await check(client, engine, 2, output, ["one", "longer"] * 4, 4)

    asyncio.run(run())
    rows = [json.loads(line) for line in output.getvalue().splitlines()]
    assert len(rows) == 18
    assert rows[0]["scheduler_shapes"] and rows[9]["scheduler_shapes"]
    assert all(row["actual"] == row["expected"] for row in rows if "actual" in row)


@pytest.mark.parametrize("different", [False, True])
def test_same_count_different_ids(different):
    engine = SimpleNamespace(metrics=Metrics(), shapes=[])
    output = StringIO()

    def respond(req):
        n = engine.metrics.snapshot()["completed"]
        engine.metrics.token(SimpleNamespace(generated=2))
        engine.metrics.finish("completed")
        token = 2 if different and n == 3 else 1
        return httpx.Response(
            200,
            text=f'event: token\ndata: {{"token_id": {token}}}\n\n'
            'event: done\ndata: {"finish_reason": "length"}\n\n',
        )

    async def run():
        async with httpx.AsyncClient(
            transport=httpx.MockTransport(respond), base_url="http://test"
        ) as client:
            await check(client, engine, 2, output, prompts=["one", "two"], limit=1)

    if different:
        with pytest.raises(AssertionError, match="1 responses"):
            asyncio.run(run())
    else:
        asyncio.run(run())
    assert len(output.getvalue().splitlines()) == 6
    assert json.loads(output.getvalue().splitlines()[2])["actual"]["ids"] == (
        [2] if different else [1]
    )
