"""Compare real SSE token IDs against serial requests, including staggered joins."""

import argparse
import asyncio
import json
import sys

import httpx

from bench.load import WORK, local_server, request
from engine.config import Settings
from engine.inference import Engine
from server.app import create_app


class TraceEngine(Engine):
    """Record scheduler shapes only in this diagnostic process."""

    def __init__(self, *args, **kwargs):
        self.shapes = []
        super().__init__(*args, **kwargs)

    def _step(self, batch):
        self.shapes.append([(len(req.row), req.cache.length) for req in batch])
        super()._step(batch)


async def check(client, engine, repeats, output, prompts=WORK, limit=32):
    async def collect(prompt, delay=0):
        if delay:
            await asyncio.sleep(delay)
        trace = {"ids": []}
        await request(client, prompt, limit, trace=trace)
        return trace

    solo = {p: await collect(p) for p in dict.fromkeys(prompts)}
    failures = 0
    for run in range(repeats):
        engine.shapes.clear()
        before = engine.metrics.snapshot()
        groups = 1 if run % 2 == 0 else 2 + run // 2
        actual = await asyncio.gather(
            *(collect(p, (i % groups) * 0.045) for i, p in enumerate(prompts))
        )
        after = engine.metrics.snapshot()
        if after["generated_tokens"] - before["generated_tokens"] != sum(
            len(response["ids"]) for response in actual
        ):
            raise AssertionError("Engine and SSE token counts differ")
        if after["completed"] - before["completed"] != len(prompts):
            raise AssertionError("Incomplete requests")
        print(json.dumps(dict(run=run, scheduler_shapes=engine.shapes)), file=output)
        for i, (prompt, response) in enumerate(zip(prompts, actual, strict=True)):
            expected = solo[prompt]
            failures += response != expected
            print(
                json.dumps(
                    dict(
                        run=run,
                        groups=groups,
                        prompt_index=i + 1,
                        expected=expected,
                        actual=response,
                    )
                ),
                file=output,
            )
        output.flush()
    if failures:
        raise AssertionError(f"{failures} responses differ from serial generation")


async def main(repeats):
    app = create_app(lambda: TraceEngine.load(Settings.from_env()))
    async with local_server(app) as (url, engine):
        async with httpx.AsyncClient(
            base_url=url, timeout=300, trust_env=False
        ) as client:
            await check(client, engine, repeats, sys.stdout)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--repeats", type=int, default=10)
    args = parser.parse_args()
    if args.repeats < 1:
        parser.error("repeats must be positive")
    asyncio.run(main(args.repeats))
