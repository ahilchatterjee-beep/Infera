# Mini LLM inference server

A Qwen2-0.5B-Instruct server under development. See [progress](PROJECT_PROGRESS.md)
for validated capabilities. The engine lives in `engine/`, the HTTP interface
in `server/`, load tests in `bench/` and CPU checks in `tests/`.

## Development

From the repository root with Python 3.12, create an environment with
`python -m venv .venv`. Activate with `.venv\Scripts\Activate.ps1` in PowerShell
or `source .venv/bin/activate` on Linux. Then run

```sh
python -m pip install -r requirements-dev.txt
ruff check .
ruff format --check .
python -m pytest -q
```

Set `LLM_DEVICE` to auto (default), cpu or cuda. Set `LLM_LOG_LEVEL` to DEBUG,
INFO (default), WARNING, ERROR or CRITICAL. Entry points read the environment
through `engine.config.Settings.from_env()`. CPU checks require no GPU or weights.
