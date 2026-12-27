import subprocess
import sys

import pytest

from engine.config import Settings


def test_defaults(monkeypatch):
    monkeypatch.delenv("LLM_DEVICE", raising=False)
    monkeypatch.delenv("LLM_LOG_LEVEL", raising=False)
    assert Settings.from_env() == Settings("auto", "INFO")


@pytest.mark.parametrize("key", ["LLM_DEVICE", "LLM_LOG_LEVEL"])
def test_invalid(monkeypatch, key):
    monkeypatch.setenv(key, "unknown")
    with pytest.raises(ValueError, match=key):
        Settings.from_env()


def test_logging(monkeypatch):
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
