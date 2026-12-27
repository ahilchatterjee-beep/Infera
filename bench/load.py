"""Fixed-work SSE load test with a local server or a supplied endpoint."""

import argparse
import asyncio
import csv
import json
import math
import statistics
from pathlib import Path
from time import perf_counter

import httpx

from bench.baseline import PROMPTS

WORK = (PROMPTS * 2)[:32]


async def request(client, prompt, limit):
    start = perf_counter()
    count = 0
    first = None
    async with client.stream(
        "POST",
        "/generate",
        json={"prompt": prompt, "max_new_tokens": limit, "temperature": 0, "seed": 42},
    ) as response:
        response.raise_for_status()
        async for line in response.aiter_lines():
            if line.startswith("event: "):
                event = line[7:]
            elif line.startswith("data: "):
                payload = json.loads(line[6:])
                if event == "error":
                    raise RuntimeError(payload)
                if event == "done":
                    if not count:
                        raise ValueError("No tokens")
                    return count, first, perf_counter() - start
                if event == "token":
                    first = first or perf_counter() - start
                    count += 1
    raise RuntimeError("Truncated stream")


def summarize(results, elapsed):
    tokens, first, latency = zip(*results, strict=True)
    return dict(
        requests=len(tokens),
        tokens=sum(tokens),
        seconds=elapsed,
        tokens_s=sum(tokens) / elapsed,
        ttft_s=statistics.mean(first),
        p95_s=sorted(latency)[math.ceil(0.95 * len(tokens)) - 1],
    )


async def trial(client, users, limit, send=request):
    slots = asyncio.Semaphore(users)

    async def bounded(prompt):
        async with slots:
            return await send(client, prompt, limit)

    start = perf_counter()
    results = await asyncio.gather(*(bounded(prompt) for prompt in WORK))
    return summarize(results, perf_counter() - start)


async def run(url, limit, path, send=request, gpu=False):
    if limit < 1:
        raise ValueError("Expected positive token cap")
    if gpu:
        import torch
    async with httpx.AsyncClient(base_url=url, timeout=300, trust_env=False) as client:
        await send(client, "Hello", limit)
        with Path(path).open("w", newline="", encoding="utf8") as file:
            writer = None
            for users in (1, 8, 32):
                rows = []
                for repeat in range(1, 4):
                    if gpu:
                        torch.cuda.reset_peak_memory_stats()
                    stats = await trial(client, users, limit, send)
                    peak = torch.cuda.max_memory_allocated() if gpu else ""
                    row = dict(
                        users=users, run=repeat, limit=limit, **stats, peak_bytes=peak
                    )
                    if writer is None:
                        writer = csv.DictWriter(file, fieldnames=row)
                        writer.writeheader()
                    writer.writerow(row)
                    file.flush()
                    rows.append(row)
                    print(users, repeat, stats, flush=True)
                median = {
                    key: statistics.median(r[key] for r in rows)
                    if rows[0][key] != ""
                    else ""
                    for key in rows[0]
                }
                median["run"] = "median"
                writer.writerow(median)


async def local(limit, path):
    import uvicorn

    from server.app import app

    server = uvicorn.Server(
        uvicorn.Config(
            app, host="127.0.0.1", port=18765, access_log=False, log_level="warning"
        )
    )
    task = asyncio.create_task(server.serve())
    try:
        while not server.started:
            if task.done():
                await task
                raise RuntimeError("Startup failed")
            await asyncio.sleep(0.1)
        gpu = app.state.engine.model.device.type == "cuda"
        await run("http://127.0.0.1:18765", limit, path, gpu=gpu)
    finally:
        server.should_exit = True
        await task


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url")
    parser.add_argument("--limit", type=int, default=32)
    parser.add_argument("--csv", default="results.csv")
    args = parser.parse_args()
    asyncio.run(
        run(args.url, args.limit, args.csv) if args.url else local(args.limit, args.csv)
    )
