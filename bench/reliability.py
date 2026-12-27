"""Exercise the same ASGI routes in-process and sample resident memory."""

import argparse
import csv
import gc
import sys

import psutil
import torch
from fastapi.testclient import TestClient

from engine.cache import KVCache
from engine.inference import Request
from server.app import app


def check(application, stream, count=500):
    writer = csv.writer(stream, lineterminator="\n")
    writer.writerow(
        [
            "requests",
            "rss_bytes",
            "gpu_bytes",
            "live_cache_layers",
            "live_requests",
            "threads",
            "python_blocks",
        ]
    )
    process = psutil.Process()
    with TestClient(application) as client:
        engine = application.state.engine
        gpu = engine.model.device.type == "cuda"

        def one():
            r = client.post("/generate", json={"prompt": "Hello", "max_new_tokens": 1})
            if (
                r.status_code != 200
                or "event: done" not in r.text
                or "event: token" not in r.text
            ):
                raise AssertionError(r.text)

        for _ in range(10):
            one()
        before = engine.metrics.snapshot()["completed"]
        for n in range(count + 1):
            if n:
                one()
            if n % 50 == 0 or n == count:
                gc.collect()
                objects = gc.get_objects()
                layers = sum(len(obj.layers) for obj in objects if type(obj) is KVCache)
                live = sum(type(obj) is Request for obj in objects)
                del objects
                if layers or live or engine.scheduler.counts() != (0, 0):
                    raise AssertionError("Retained request state")
                writer.writerow(
                    [
                        n,
                        process.memory_info().rss,
                        torch.cuda.memory_allocated() if gpu else "",
                        layers,
                        live,
                        process.num_threads(),
                        sys.getallocatedblocks(),
                    ]
                )
                stream.flush()
        if engine.metrics.snapshot()["completed"] - before != count:
            raise AssertionError("Unexpected completion count")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--count", type=int, default=500)
    args = parser.parse_args()
    if args.count < 1:
        parser.error("count must be positive")
    check(app, sys.stdout, args.count)
