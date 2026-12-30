# Infera — Local LLM Inference Platform Frontend

Interactive, futuristic frontend for the custom-built **Mini LLM Inference Server** (`Qwen2-0.5B-Instruct`).

Built with **React 19 + TypeScript + Vite 6 + Tailwind CSS v4 + Recharts + KaTeX + Canvas 2D**.

## Single-server startup

From the repository root with Python dependencies installed, run
`npm --prefix frontend ci`, then `npm --prefix frontend run build`, then
`python -m uvicorn server.app:app --host 127.0.0.1 --port 8000`.
Open http://127.0.0.1:8000/ and leave **Use same-origin API** enabled.
FastAPI serves the compiled UI, assets and /api routes on the same port.
The original /docs and unprefixed API routes remain available.

## Development with hot reload

```bash
cd frontend
npm ci
npm run dev
```

Open `http://localhost:5173`.

- **Live Mode:** If the FastAPI server is running (`python -m uvicorn server.app:app --host 127.0.0.1 --port 8000` from the repo root), Vite proxies `/api/*` → `http://127.0.0.1:8000/*` so `GET /health`, `GET /metrics`, and `POST /generate` SSE streaming work immediately with zero CORS edits to `server/app.py`.
- **Offline / Replay Mode:** When the server is offline, Infera automatically falls back to clearly badged **Historical Replay** mode using verbatim SSE traces from `../demo/trace.json` and **Verified Benchmark** CSVs from `../results/` and `../results/t4/`.

## Scripts

- `npm test` — Check API routing and stream parsing. Set `INFERA_TEST_ORIGIN` to the local UI origin to also send a real prompt and check token and completion counters.

- `npm run dev` — Start Vite dev server with `/api` proxy
- `npm run typecheck` — Strict TypeScript check (`tsc --noEmit`)
- `npm run build` — Production build to `dist/`
- `npm run preview` — Preview built bundle

## Workspaces

1. **Chat** — Default landing workspace with Markdown/GFM/KaTeX rendering, syntax-highlighted `CodeBlock`, streaming cursor, stop (`Escape`), edit/regenerate, expandable browser vs replay stats, prompt-limit warnings, and collapsible Generation Settings drawer.
2. **Playground** — Reproducible prompt editor (`Ctrl+Enter`), Formatted / Plain / Token Stream / Raw SSE / Metadata tabs, JSON / cURL / Python / JavaScript request inspector, and local experiment manager with side-by-side comparison.
3. **Dashboard** — Honest telemetry view separating process-lifetime `GET /metrics` throughput from rolling interval deltas, active/queue capacity charts (8 / 64), CPU-only hardware cards, and responsive request schema preview.
4. **Engine Visualization** — Signature interactive workspace badged as `Educational Simulation`: 8-slot continuous batching grid + CUDA 8-row/64-key decode buckets, zoomable custom Qwen2 pipeline diagram (`engine/model.py`), FIFO scheduler backpressure simulator, and 24-layer dynamic KV Cache memory map (not paged attention).
5. **Benchmarks** — Verified Kaggle Tesla T4 (FP16) and Windows CPU (FP32) datasets strictly separating pre-fix cap-8 vLLM comparisons from post-fix cap-32 CUDA parity reruns (`384/384` pass, `-19.3%` trade-off, `4.91×` scaling) plus RSS lifetime analysis and CSV export.
6. **Token Inspector** — Populated dynamically from SSE token IDs and verbatim `demo/trace.json` (`785 "The"`, `6722 " capital"`, `315 " of"`, `9625 " France"`, `374 " is"`, `12095 " Paris"`, `13 "."`), with stream playback, UTF-8 byte view, and clearly labeled Future Probability preview.
7. **Settings & Overlays** — Theme (Dark/Light/System), font scale, density, animated neural backdrop intensity/toggle, reduced motion, non-local HTTP security warning, Test Connection, import/export/danger zone, About, global `Ctrl+K` Command Palette, and `Ctrl+/` Keyboard Shortcuts modal.

## Security Note

The local FastAPI server has **no authentication and no TLS**. Keep `backendUrl` bound to loopback (`127.0.0.1`) unless placed behind a secured reverse proxy.

## Vercel Hobby and ZeroGPU

Use the linked Vercel Hobby project with root `frontend`, build command
`npm run build:vercel`, output `dist-vercel` and production branch `main`.
Keep `api/` alongside the build sources. A static-only upload omits retrieval.
POST JSON `{"question":"Who designed the Eiffel Tower?"}` to `/api/retrieve`
on a preview to check English Wikipedia retrieval. Only search keywords
go to Wikipedia. The function keeps no index and uses no API key.

Local and ZeroGPU Chat default to **Auto**. English rules in the browser
preview whether the draft needs web search. The decision uses no GPU, network
request or paid API. Sending a question about changing facts, recent
events or requested sources can send a search query to Hydrafetch. Ordinary
chat and writing tasks generally go straight to Qwen2. The rules can miss
intent or private content. Avoid sensitive inputs. **Search off** disables
retrieval, while **Web search** and **Wikipedia** force the selected source.
Generation uses the selected inference backend. The local build runs Qwen2
on your server. Only the ZeroGPU build sends chat history to the Space.

The selection is saved with other settings when local history is enabled.
Edits, Retry and Regenerate use the current selection and submitted question.
Each Auto reply records its decision. A failed search shows an error so you
can retry or change modes. Recorded replay skips retrieval.
FastAPI serves the same reader on `/api/retrieve` and `/retrieve` (Vite proxy).
Node.js must be available to the server. Search off requires no reader.
For a follow-up, the app can reuse short topic terms from up to four recent
completed exchanges in this chat. For example, after “Tell me about Microsoft”,
“Who founded it?” can search for “Who founded Microsoft?”. The preview
shows the rewritten query before sending. Search receives only that query
(500 characters maximum). Assistant text and entire conversations are
excluded from query construction. Failed, replayed and Search off turns block
topic carryover. If the topic is ambiguous, name it explicitly.

Web mode posts `{"mode":"web","question":"NASA solar eclipse","readPages":true}`
to the same function, which sends the search query to
[Hydrafetch keyless search](https://hydrafetch.com/docs/keyless/).
The free endpoint has per-address and shared limits. Cloud users can share
an allowance. There is no paid fallback or automatic retry.

Web search asks the keyless reader for up to two public HTTPS results.
Each read has a nine-second deadline and a 1 MiB response limit. The server
ranks passages across the returned page text by distinct question terms.
Qwen2 gets up to two passages per page (1,562 characters total per page).
When only one page succeeds, its passages are the only evidence. When neither
provides relevant readable text, Chat shows **Search snippets only** and uses
up to three snippets. A missing or false `readPages` keeps the legacy snippet API.
Wikipedia still supplies article introductions. Sourced answers use plain text with clickable
numbered references mapped to that turn's retrieved URLs. Expand the results
to see the titles, domains and excerpts. Matching a number to a link cannot
verify a claim. Check the source before relying on it. Search errors and
empty results stop generation. Test retrieval in the combined local app,
through Vite with FastAPI running, or on a Vercel preview.

The browser talks directly to the public [Infera Space](https://huggingface.co/spaces/Ahilgotlost/Infera).
Generation uses no API keys or paid inference APIs. Requests
are anonymous and subject to ZeroGPU capacity and daily quota. Recent
completed turns go to the Space with each prompt. Replies are capped
at 1,024 tokens with a 128-token default. The 60-second GPU budget can
end a long request early. The inspector shows normalized events and browser timing,
including grouped token updates and queue time. Server telemetry is
unavailable. To verify live recall set `INFERA_TEST_SPACE=1` before
running `npm test`. Local builds continue to use the FastAPI adapter.

## Chat execution trace

Expand Execution on an assistant message for elapsed browser timestamps.
The cockpit HUD mirrors the latest answer. Search and page reading share
one request. Counts describe returned evidence. Waiting for the first token
includes any backend queueing and processing, without assuming when model
prefill begins. Core motion is an illustration. Recorded replies are labeled
Replay and never claim live inference. Trace events contain stage names,
elapsed times and aggregate counts, with no copies of prompt or page text.

### Images in Chat

Attach, paste or drop one PNG, JPEG or WebP (8 MiB, 24 MP maximum). The browser downloads COCO-SSD Lite MobileNet and Tesseract English assets on demand. No API key or extra server is needed. The first run needs internet and can be slow. The scanner and timeline reflect observed processing stages.

The browser keeps the original file local. Detection labels and OCR text (up to 10,000 characters) are stored with the conversation. Up to 12 ranked text chunks and object labels go to the configured Qwen2 endpoint. Responses can also enter chat history. Ask about “the image” to retrieve from the latest image again. Auto skips search for attachments. For combined web evidence, select Web search or Wikipedia and type a specific topic. Only the normal text query enters search.

This is text-mediated retrieval. Common object labels and English OCR can miss details or produce errors. Qwen2 cannot inspect pixels, infer chart geometry or independently verify [Image] claims. Inspect the evidence disclosure under the question. If neither engine finds evidence, generation stops.

For combined retrieval, prefix your question with a topic and colon, for example **Grace Hopper: What was her occupation?** The topic comes from your typed text. Image evidence stays out of search. Check the displayed source list when Qwen2 omits inline citations.

A single dog or cat detection triggers an extra browser MobileNet V2 download on first use. A strong ImageNet breed vote can override the initial label. If predictions disagree, the chat flags the result for verification. The cross-check uses the full frame and can still be wrong.

### Multimodal citation checks

After a complete mixed image and search response, the UI matches sentences against that turn’s retrieved excerpts and observations. It rebuilds numeric links using the actual source order. Click [Image] to inspect the observations. Matching checks text, not the truth of a source or detection. Unverified paraphrases stay unlinked. Related excerpts are literal source text with separate citations, selected by word overlap or an exact topic title. They may cover only part of the question. Streaming and interrupted output is raw. Copy includes the displayed evidence and source URLs. Token traces preserve model output.
