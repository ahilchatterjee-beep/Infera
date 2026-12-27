"""Measure an external vLLM server. Never infer token counts from SSE chunks."""

import argparse
import asyncio
import json
from time import perf_counter

from bench.load import run
from engine.loading import MODEL


async def send(client, prompt, limit):
    body = dict(
        model=MODEL,
        messages=[{"role": "user", "content": prompt}],
        temperature=0,
        max_tokens=limit,
        seed=42,
        stream=True,
        repetition_penalty=1.0,
        stop_token_ids=[151645, 151643],
        stream_options={"include_usage": True},
    )
    first = None
    tokens = None
    start = perf_counter()
    async with client.stream("POST", "/v1/chat/completions", json=body) as response:
        response.raise_for_status()
        async for line in response.aiter_lines():
            if not line.startswith("data: "):
                continue
            if line[6:] == "[DONE]":
                if not tokens or first is None:
                    raise ValueError("Missing vLLM usage or content")
                return tokens, first, perf_counter() - start
            chunk = json.loads(line[6:])
            if chunk.get("usage"):
                tokens = chunk["usage"]["completion_tokens"]
            if chunk.get("choices") and chunk["choices"][0]["delta"].get("content"):
                first = first or perf_counter() - start
    raise RuntimeError("Truncated vLLM response")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=32)
    parser.add_argument("--csv", default="vllm.csv")
    args = parser.parse_args()
    asyncio.run(run("http://127.0.0.1:8000", args.limit, args.csv, send=send))
