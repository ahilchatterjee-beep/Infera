"""Time one interactive stream at a time, including HTTP and tokenization."""

import argparse
import asyncio
import json

import httpx

from bench.load import request

PROMPT = (
    "Write a numbered list of 100 different animals. For each animal, include a "
    "complete sentence describing where it lives and what it eats. Start at 1 "
    "and continue to 100."
)


async def measure(client, limit):
    trace = {"ids": []}
    count, first, elapsed = await request(client, PROMPT, limit, trace=trace)
    return {
        "requested": limit,
        "generated": count,
        "finish": trace["finish_reason"],
        "ttft_s": first,
        "elapsed_s": elapsed,
        "tokens_s": count / elapsed,
        "decode_tokens_s": (count - 1) / (elapsed - first)
        if count > 1 and elapsed > first
        else None,
    }


async def run(url, limit, repeats):
    if limit < 1 or repeats < 1:
        raise ValueError("Expected positive limit and repeat count")
    async with httpx.AsyncClient(base_url=url, timeout=600, trust_env=False) as client:
        await request(client, PROMPT, 2)
        for _ in range(repeats):
            print(json.dumps(await measure(client, limit)), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8001")
    parser.add_argument("--limit", type=int, default=550)
    parser.add_argument("--repeats", type=int, default=1)
    args = parser.parse_args()
    asyncio.run(run(args.url, args.limit, args.repeats))
