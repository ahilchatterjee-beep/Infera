"""Run matched single-GPU trials in an isolated Linux Python 3.12 environment."""

import argparse
import csv
import os
import signal
import subprocess
import sys
import threading
import time
import urllib.request
from contextlib import contextmanager
from pathlib import Path

from engine.loading import MODEL, REVISION


@contextmanager
def serve_vllm():
    command = [
        str(Path(sys.executable).with_name("vllm")),
        "serve",
        MODEL,
        "--host",
        "127.0.0.1",
        "--port",
        "8000",
        "--revision",
        REVISION,
        "--dtype",
        "float16",
        "--generation-config",
        "vllm",
        "--max-model-len",
        "1536",
        "--max-num-seqs",
        "8",
        "--no-enable-prefix-caching",
        "--gpu-memory-utilization",
        "0.8",
        "--disable-log-requests",
    ]
    with subprocess.Popen(command, start_new_session=True) as process:
        try:
            for _ in range(240):
                if process.poll() is not None:
                    raise RuntimeError(f"vLLM exited with {process.returncode}")
                try:
                    with urllib.request.urlopen(
                        "http://127.0.0.1:8000/health", timeout=2
                    ) as response:
                        if response.status == 200:
                            break
                except OSError:
                    pass
                time.sleep(1)
            else:
                raise TimeoutError("vLLM startup")
            yield
        finally:
            if process.poll() is None:
                process.terminate()
                try:
                    process.wait(timeout=30)
                except subprocess.TimeoutExpired:
                    os.killpg(process.pid, signal.SIGKILL)
                    process.wait()


def measure(module, path, limit, memory):
    samples = []
    done = threading.Event()

    def monitor():
        while not done.is_set():
            samples.append(memory())
            done.wait(0.05)

    thread = threading.Thread(target=monitor)
    thread.start()
    try:
        subprocess.run(
            [sys.executable, "-m", module, "--limit", str(limit), "--csv", str(path)],
            check=True,
            timeout=900,
        )
    finally:
        done.set()
        thread.join()
    return max(samples), len(samples)


def main():
    import pynvml as nv

    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if os.getenv("CUDA_VISIBLE_DEVICES") != "0":
        raise RuntimeError("Expose only GPU 0")
    os.environ.update(LLM_DEVICE="cuda", VLLM_NO_USAGE_STATS="1")
    nv.nvmlInit()
    try:
        handle = nv.nvmlDeviceGetHandleByIndex(0)
        if "T4" not in str(nv.nvmlDeviceGetName(handle)):
            raise RuntimeError("Expected a T4")

        def memory():
            return nv.nvmlDeviceGetMemoryInfo(handle).used

        args.output.mkdir(exist_ok=False)
        with (args.output / "device.csv").open("w", newline="") as file:
            writer = csv.writer(file)
            writer.writerow(["server", "limit", "device_peak_bytes", "samples"])
            for limit in (32, 12, 8):
                path = args.output / f"strict{limit}.csv"
                writer.writerow(
                    ["custom", limit, *measure("bench.load", path, limit, memory)]
                )
                file.flush()
                with serve_vllm():
                    path = args.output / f"vllm{limit}.csv"
                    stats = measure("bench.vllm_client", path, limit, memory)
                    writer.writerow(["vllm", limit, *stats])
                    file.flush()
    finally:
        nv.nvmlShutdown()


if __name__ == "__main__":
    main()
