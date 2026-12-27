import asyncio

import httpx
import pytest

from bench.load import request, summarize, trial


def test_statistics():
    data = summarize([(2, 0.5, t) for t in range(1, 21)], 10)
    assert data["p95_s"] == 19 and data["ttft_s"] == 0.5 and data["tokens_s"] == 4


def test_fixed_work():
    async def fake(*args):
        return 2, 0.1, 0.5

    for n in (1, 8, 32):
        assert asyncio.run(trial(None, n, 2, fake))["tokens"] == 64


def test_truncated():
    async def run():
        transport = httpx.MockTransport(
            lambda r: httpx.Response(200, text="event: token\\n")
        )
        async with httpx.AsyncClient(
            transport=transport, base_url="http://test"
        ) as client:
            await request(client, "abc", 2)

    with pytest.raises(RuntimeError, match="Truncated"):
        asyncio.run(run())
