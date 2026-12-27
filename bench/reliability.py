"""Exercise the same ASGI routes in-process and sample resident memory."""

import csv
import gc
import sys

import psutil
import torch
from fastapi.testclient import TestClient

from engine.cache import KVCache
from server.app import app


def check(application, stream, count=500):
    writer = csv.writer(stream, lineterminator="\n")
    writer.writerow(["requests", "rss_bytes", "gpu_bytes", "live_cache_layers"])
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
                layers = sum(
                    len(obj.layers) for obj in gc.get_objects() if type(obj) is KVCache
                )
                if layers or engine.scheduler.counts() != (0, 0):
                    raise AssertionError("Retained request state")
                writer.writerow(
                    [
                        n,
                        process.memory_info().rss,
                        torch.cuda.memory_allocated() if gpu else "",
                        layers,
                    ]
                )
                stream.flush()
        if engine.metrics.snapshot()["completed"] - before != count:
            raise AssertionError("Unexpected completion count")


if __name__ == "__main__":
    check(app, sys.stdout)
