import asyncio

import pytest

from bench import chat_latency


@pytest.mark.parametrize("count,rate", [(1, None), (5, 2)])
def test_rate_uses_actual_emissions(monkeypatch, count, rate):
    async def reply(client, prompt, limit, *, trace):
        trace["finish_reason"] = "stop"
        return count, 1.0, 3.0

    monkeypatch.setattr(chat_latency, "request", reply)
    result = asyncio.run(chat_latency.measure(None, 550))
    assert result["generated"] == count
    assert result["finish"] == "stop"
    assert result["tokens_s"] == count / 3
    assert result["decode_tokens_s"] == rate
