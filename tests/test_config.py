import os
import subprocess
import sys

import pytest

from engine.config import Settings
from server.fast_cpu import main


def test_fast_cpu_launcher(monkeypatch):
    import uvicorn

    seen = []
    monkeypatch.setattr(sys, "argv", ["fast_cpu", "--port", "8012"])
    for key in ("LLM_DEVICE", "LLM_CPU_DTYPE", "OMP_NUM_THREADS"):
        monkeypatch.setenv(key, "initial")
    monkeypatch.setattr(uvicorn, "run", lambda app, **kw: seen.append((app, kw)))
    main()
    assert os.environ["OMP_NUM_THREADS"] == "8"
    assert os.environ["LLM_DEVICE"] == "cpu"
    assert os.environ["LLM_CPU_DTYPE"] == "bfloat16"
    assert seen == [("server.app:app", {"host": "127.0.0.1", "port": 8012})]


def test_defaults(monkeypatch):
    monkeypatch.delenv("LLM_DEVICE", raising=False)
    monkeypatch.delenv("LLM_LOG_LEVEL", raising=False)
    monkeypatch.delenv("LLM_CPU_DTYPE", raising=False)
    assert Settings.from_env() == Settings("auto", "INFO")


@pytest.mark.parametrize("key", ["LLM_DEVICE", "LLM_LOG_LEVEL", "LLM_CPU_DTYPE"])
def test_invalid(monkeypatch, key):
    monkeypatch.setenv(key, "unknown")
    with pytest.raises(ValueError, match=key):
        Settings.from_env()


def test_logging(monkeypatch):
    monkeypatch.delenv("LLM_CPU_DTYPE", raising=False)
    monkeypatch.setenv("LLM_DEVICE", "CPU")
    monkeypatch.setenv("LLM_LOG_LEVEL", "warning")
    assert Settings.from_env() == Settings("cpu", "WARNING")
    result = subprocess.run(
        [
            sys.executable,
            "-c",
            "import logging; from engine.config import Settings; "
            "Settings.from_env().configure_logging(); "
            "logging.info('hidden'); logging.warning('visible')",
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    assert "visible" in result.stderr and "hidden" not in result.stderr
