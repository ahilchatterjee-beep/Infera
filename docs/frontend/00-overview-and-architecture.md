# Infera — Product Overview & Frontend Architecture

> **Working product name:** `Infera` (configurable)  
> **Subtitle:** Local LLM Inference Platform  
> **Primary principle:** Make AI inference understandable, observable, and controllable.

## 1. Repository Alignment (Zero Backend Changes)

This frontend integrates directly with the existing Mini LLM Inference Server without modifying `engine/`, `server/`, `bench/`, `tests/`, or root configuration files:

| Backend Property | Verified Specification (`server/app.py`, `engine/`) |
|---|---|
| Language model | `Qwen/Qwen2-0.5B-Instruct` (pinned revision `c540970f9e29518b1d8f06ab8b24cba66ad77b6d`) |
| Parameters | ~500M (24 decoder layers, RMSNorm, RoPE, GQA, SiLU MLP, tied word embeddings) |
| Server / Inference | FastAPI + custom PyTorch worker (`engine/model.py`, `engine/inference.py`) |
| Streaming protocol | Server-Sent Events (`POST /generate`) |
| Devices & Precision | CPU (`float32` or `bfloat16`), single CUDA GPU (`float16`, reduced-precision FP16 reductions disabled) |
| Capacity defaults | `8` active batch slots, `64` waiting FIFO queue slots |
| Token limits | Up to `8,192` templated input tokens shared by prompt and history, `32,768` characters per message, and `1–4,096` output tokens (default `1,024`) |
| Default backend URL | `http://127.0.0.1:8000` (proxied at `/api` in Vite dev server — no CORS edits required) |

### Verified Example Trace Note
The repository's recorded output in `demo/trace.json` emits the following exact token IDs for *"What is the capital of France?"*:

| Position | Token ID | Decoded Text |
|---:|---:|---|
| 1 | `785` | `"The"` |
| 2 | `6722` | `" capital"` |
| 3 | `315` | `" of"` |
| 4 | `9625` | `" France"` |
| 5 | `374` | `" is"` |
| 6 | `12095` | `" Paris"` |
| 7 | `13` | `"."` |

All Token Inspector screens populate dynamically from live SSE events or verified `demo/trace.json` replays.

## 2. Information Architecture

```text
Infera
├── Chat                (default landing workspace)
├── Playground          (reproducible prompt editor, SSE & API inspector, saved experiments)
├── Dashboard           (Overview, Performance, Hardware, Requests, Errors)
├── Engine Visualization(Pipeline, Continuous Batching, Scheduler, KV Cache)
├── Benchmarks          (verified T4/CPU CSVs, Custom vs vLLM, correctness & RSS investigation)
├── Token Inspector     (dynamic SSE/replay tokenization, timeline, future probability stub)
└── Settings            (General, Appearance, Inference, Connection, Data, About)
```

## 3. Data Provenance Discipline

Every telemetry widget, chart, and visualizer displays an explicit source badge:

- **Live Telemetry** — Directly from `GET /health`, `GET /metrics`, or `POST /generate` SSE.
- **Historical Replay** — Replayed from verified repository traces (`demo/trace.json`).
- **Historical Benchmark** — Verified measurements from `results/` and `results/t4/`.
- **Educational Simulation** — Deterministic client-side visualization illustrating internal engine behavior (never presented as live server telemetry).
- **Future Capability** — Disabled/illustrative previews for APIs the current single-worker server does not yet expose.

## 4. Directory Structure

```text
frontend/
├── .gitignore
├── index.html
├── package.json
├── vite.config.ts           # Proxies /api -> http://127.0.0.1:8000
└── src/
    ├── api/                 # Real FastAPI health/metrics/SSE client
    ├── components/
    │   ├── backdrop/        # Interactive Canvas 2D neural wave ribbons
    │   ├── layout/          # Sidebar, TopBar, StatusBar, RightDrawer
    │   ├── overlays/        # Command palette, modals, shortcuts
    │   └── ui/              # Reusable design-system primitives
    ├── data/                # Verified repo CSV/trace datasets (no fabricated metrics)
    ├── pages/               # Chat, Playground, Dashboard, Engine, Benchmarks, Tokens, Settings
    ├── state/               # React Context + localStorage persistence
    ├── styles/              # tokens.css (Dark + Light) & global.css
    ├── types/               # Strict TypeScript contracts
    └── utils/               # Formatters, CSV export, class joiner
```
