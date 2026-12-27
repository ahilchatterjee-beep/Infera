import asyncio
import json

import httpx
import pytest

from bench.vllm_client import send


@pytest.mark.parametrize("usage", [True, False])
def test_usage(usage):
    def serve(request):
        body = json.loads(request.content)
        assert body["max_tokens"] == 4 and body["temperature"] == 0
        data = 'data: {"choices":[{"delta":{"content":"hello world"}}]}\n\n'
        if usage:
            data += 'data: {"choices":[],"usage":{"completion_tokens":2}}\n\n'
        return httpx.Response(200, text=data + "data: [DONE]\n\n")

    async def call():
        async with httpx.AsyncClient(
            transport=httpx.MockTransport(serve), base_url="http://test"
        ) as client:
            return await send(client, "abc", 4)

    if usage:
        assert asyncio.run(call())[0] == 2
    else:
        with pytest.raises(ValueError):
            asyncio.run(call())
