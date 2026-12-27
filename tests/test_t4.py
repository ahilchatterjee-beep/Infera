import subprocess

import pytest

from bench import t4


def test_timer_propagates_failure(monkeypatch, tmp_path):
    def fail(*args, **kwargs):
        raise subprocess.TimeoutExpired("trial", 1)

    monkeypatch.setattr(t4.subprocess, "run", fail)
    with pytest.raises(subprocess.TimeoutExpired):
        t4.measure("bench.load", tmp_path / "x.csv", 8, lambda: 0)


def test_server_stops_on_error(monkeypatch):
    from unittest.mock import MagicMock

    proc = MagicMock()
    proc.poll.return_value = None
    spawn = MagicMock()
    spawn.return_value.__enter__.return_value = proc
    monkeypatch.setattr(t4.subprocess, "Popen", spawn)
    health = MagicMock()
    health.return_value.__enter__.return_value.status = 200
    monkeypatch.setattr(t4.urllib.request, "urlopen", health)
    with pytest.raises(ValueError), t4.serve_vllm():
        raise ValueError("trial failed")
    proc.terminate.assert_called_once()
    proc.wait.assert_called_once_with(timeout=30)
