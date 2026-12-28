# Feature Availability Matrix & Backend Contract

## 1. Classification Matrix

| Feature | Classification | Notes / Source |
|---|---|---|
| Chat prompt submission | Existing Backend | `POST /generate` |
| Streaming SSE output | Existing Backend | `event: token`, `event: done`, `event: error` |
| Stop active generation | Existing Backend | Client `AbortController` closes HTTP stream |
| Temperature / Top-P / Max tokens / Seed | Existing Backend | Validated by Pydantic `Generate` (`server/app.py`) |
| Generated token IDs | Existing Backend | Included in every `event: token` frame |
| Partial Unicode empty-text buffering | Existing Backend + Frontend | Handled seamlessly in `inferaClient.ts` |
| Server health check | Existing Backend | `GET /health` → `{"status": "ok"}` or `503` |
| Aggregate request counters & lifetime tok/s | Existing Backend | `GET /metrics` |
| Conversation history & search | Browser storage and live context | Search stays local. Chat sends up to 128 recent live exchanges. The server keeps the newest whole exchanges that fit. |
| Pin, rename, duplicate, export, import chats | Frontend Only | Browser JSON export/import |
| Markdown, GFM tables, KaTeX math, code copy | Frontend Only | `react-markdown`, `remark-math`, `rehype-katex`, `CodeBlock` |
| Browser-measured TTFT & throughput | Frontend Only | Explicitly labeled as client-observed latency |
| Rolling interval throughput delta | Frontend Only | Derived from cumulative `generated_tokens` deltas |
| Generation presets & custom presets | Frontend Only | Saved locally; defaults mirror backend (`0.0`, `1.0`, `32`) |
| Historical T4 / CPU benchmark charts | Existing Repo Data | Extracted verbatim from `results/` & `results/t4/` |
| Playground saved experiments & compare | Frontend Only | `localStorage` |
| True multi-turn model context | Backend Extension | Current server takes one user prompt per request |
| Live CPU/GPU/VRAM utilization | Backend Extension | Intentional CPU-only / unavailable state shown |
| Per-request table & cancel by ID | Backend Extension | Schema preview clearly marked `Future Capability` |
| Live KV cache & scheduler telemetry | Backend Extension | Current Engine Visualization is clearly badged `Educational Simulation` |
| Input prompt tokenization | Backend / Tokenizer Ext. | Frontend shows conservative estimate (`~chars/3.8`) |
| Token probabilities / logits | Backend Extension | Clearly labeled illustrative preview |
| Multi-model selector, Auth, File/Image/Voice | Future Functionality | Not presented as active controls |

## 2. API Endpoints Consumed (Zero Backend Changes)

| Method & Path | Usage | Proxy Path (Vite Dev) |
|---|---|---|
| `GET /health` | Startup check, header dot, Settings Test Connection | `GET /api/health` |
| `GET /metrics` | Dashboard polling (`2.5s`), TopBar/StatusBar summary | `GET /api/metrics` |
| `POST /generate` | Streaming SSE chat & Playground runs | `POST /api/generate` |

## 3. Verified Error Handling

- `413` → Friendly prompt-limit warning (`32,768` chars / `8,192` tokens)
- `422` → Inline generation parameter rejection notice
- `429` → Waiting queue full (`64` capacity) message with retry guidance
- `503` → Inference worker unavailable banner
- Network offline → Automatic **Replay mode** notice preserving all local chats and drafts
