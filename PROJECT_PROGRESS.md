# Mini LLM inference server

## Layer 55 — Local RAG Chat

[#127](https://github.com/ahilchatterjee-beep/Infera/issues/127) on
feature/55-local-rag-chat enables the same Auto, Web and Wikipedia options
with local Qwen2, plus Search off for offline use.

## Layer 54 — Local search API

[#126](https://github.com/ahilchatterjee-beep/Infera/issues/126) on
feature/54-local-retrieval reuses the keyless JavaScript reader from
FastAPI. Both Vite and the combined app can use it without a cloud backend.

## Layer 53 — Contextual searches in Chat

[#122](https://github.com/ahilchatterjee-beep/Infera/issues/122) on
feature/53-contextual-chat previews follow-up queries, limits edited turns
to their earlier context and keeps the original question in model history.

## Layer 52 — Follow-up search routing

[#121](https://github.com/ahilchatterjee-beep/Infera/issues/121) on
feature/52-follow-up-routing resolves short follow-ups from up to four
recent exchanges in the active chat without a separate inference request.

## Layer 51 — Auto in hosted Chat

[#117](https://github.com/ahilchatterjee-beep/Infera/issues/117) on
feature/51-auto-search-chat defaults hosted Chat to Auto, previews the route
and keeps per-turn decisions separate from the saved source preference.

## Layer 50 — Automatic search decisions

[#116](https://github.com/ahilchatterjee-beep/Infera/issues/116) on
feature/50-auto-search-routing adds a rule-based decision for each question.
The decision uses no model call, network request or previous turns.

## Layer 49 — Webpage evidence in Chat

[#113](https://github.com/ahilchatterjee-beep/Infera/issues/113) on
feature/49-page-evidence enables page reading for Web search, preserves
numbered links and distinguishes passages from snippet-only answers.

## Layer 48 — Read public pages

[#112](https://github.com/ahilchatterjee-beep/Infera/issues/112) on
feature/48-full-page-reader adds opt-in page reading to the Web API.
It ranks passages across two reader responses and marks snippet fallback.

## Layer 47 — Web citations

[#108](https://github.com/ahilchatterjee-beep/Infera/issues/108) on
feature/47-web-citations adds Web search alongside Wikipedia and Search off.
Numbered references link to retrieved sources for that reply. The source
list remains available if Qwen2 omits inline references.

## Layer 46 — Keyless web search

[#107](https://github.com/ahilchatterjee-beep/Infera/issues/107) on
feature/46-web-search adds live Hydrafetch snippets to the Vercel endpoint.
The server never visits URLs supplied by search results.

## Layer 45 — Wikipedia in hosted Chat

[#104](https://github.com/ahilchatterjee-beep/Infera/issues/104) on
feature/45-grounded-chat adds optional live retrieval before Qwen2 generation.
The original question stays in history and the assistant turn lists the
retrieved excerpts separately from model-generated citations.

## Layer 44 — Cloud retrieval

[#103](https://github.com/ahilchatterjee-beep/Infera/issues/103) on
feature/44-cloud-retrieval adds a Vercel function for up to three ranked
English Wikipedia introductions. No local dataset or search key is required.

## Layer 43 — Hosted response controls

[#100](https://github.com/ahilchatterjee-beep/LLM/issues/100) on
feature/43-longer-hosted-ui enables 1,024 tokens in hosted Chat, Playground,
settings and stream validation. The default stays at 128 to conserve quota.

## Layer 42 — Longer ZeroGPU replies

[#99](https://github.com/ahilchatterjee-beep/LLM/issues/99) on
feature/42-longer-zerogpu-replies raises the shared Space and web limit to
1,024 tokens. The 60-second runtime ceiling and local limits stay unchanged.

## Layer 40 — Infera on Vercel Hobby

[#92](https://github.com/ahilchatterjee-beep/LLM/issues/92) on
feature/40-vercel-frontend connects the static [frontend](frontend/README.md)
to the public ZeroGPU generation API. The live client test verified
conversation recall and token IDs.

## Layer 39 — ZeroGPU web API

[#91](https://github.com/ahilchatterjee-beep/LLM/issues/91) on
feature/39-zerogpu-web adds a stateless generation endpoint with explicit
history, sampling and real token IDs alongside the Gradio chat.

## Layer 38 — Hugging Face ZeroGPU

[#88](https://github.com/ahilchatterjee-beep/LLM/issues/88) on
feature/38-zerogpu-space adds the [Gradio deployment](deploy/zerogpu/README.md)
for Infera using the custom engine and a 60-second allocation per turn.

## Layer 37 — Request-scoped generation

[#87](https://github.com/ahilchatterjee-beep/LLM/issues/87) on
feature/37-zerogpu-engine streams custom Qwen2 responses with a private
KV cache and no persistent worker for on-demand GPUs.

## Layer 36 — Public demo preparation

[#85](https://github.com/ahilchatterjee-beep/LLM/issues/85) on
`feature/36-free-demo-hosting` adds a static UI build and an example
[deployment configuration](deploy/README.md). Account verification,
ARM validation and live deployment remain separate steps.

## Layer 35 — Faster CPU chat

[#81](https://github.com/ahilchatterjee-beep/LLM/issues/81) on
`perf/35-cpu-inference` adds opt-in BF16, CPU scaled dot product attention
in that mode, and a single-row cache fast path. The 550-token HTTP workload
took 46.61 s versus 79.05 s on the previous FP32 server on the same laptop.
See [method and limitations](results/chat_cpu.md).

## Layer 34 — Interactive CPU benchmark

[#80](https://github.com/ahilchatterjee-beep/LLM/issues/80) on
`perf/34-cpu-chat-benchmark` measures one live HTTP stream at a time.
Compare equal generated counts and finish reasons across configurations.

## Layer 33 — Infera response controls

[#77](https://github.com/ahilchatterjee-beep/LLM/issues/77) on
`feature/33-infera-response-length` enables 4,096 output tokens in Chat,
Playground and Settings. The previous 32-token default upgrades once to 1,024.

## Layer 32 — Longer responses

[#76](https://github.com/ahilchatterjee-beep/LLM/issues/76) on
`feature/32-long-responses` raises the API and engine output ceiling to
4,096 tokens with a 1,024-token default. Input remains at 8,192 tokens.

## Layer 31 — Infera context limits

[#73](https://github.com/ahilchatterjee-beep/LLM/issues/73) on
`feature/31-infera-context` raises the browser history cap to 128 exchanges.
The composer estimates prompt and history text before server trimming.
Local CPU validation included first-turn recall across 21 pairs (1,471
templated tokens) and a separate completed 8,192-token request.

## Layer 30 — Longer conversation context

[#72](https://github.com/ahilchatterjee-beep/LLM/issues/72) on
`feature/30-long-context` increases input to 8,192 tokens and history to
128 pairs. Chunked prefill bounds attention allocations per worker step.

## Layer 29 — Same-chat follow-ups

[#69](https://github.com/ahilchatterjee-beep/LLM/issues/69) on
`feature/29-same-chat-context` sends recent live pairs from the selected
chat, restores the selected conversation with local saving enabled, and
excludes replaced turns on edits and retries. Playground stays independent.

## Layer 28 — Conversation history API

[#68](https://github.com/ahilchatterjee-beep/LLM/issues/68) on
`feature/28-chat-history-api` adds optional request-local history and
token-budget tests for keeping only recent whole exchanges.

## Layer 27 — Infera integration

[Issue #66](https://github.com/ahilchatterjee-beep/LLM/issues/66) on
`feature/27-infera-live-integration` brings the layer 26 frontend into
develop. FastAPI now serves the compiled UI and same-origin API.
Local validation covered 54 Python tests, the production build and four
frontend checks against each of Vite and FastAPI, including live Qwen
generation and metric updates. The historical entries below cover the engine.

Overall status **IN PROGRESS**. Layers 01–16 have passed their issue checks.
Layer 17 awaits release approval. Host RSS growth is documented below.
Integration follows the rows in order. Each branch starts from validated develop.
Only approved releases go to main.

| Layer | Branch | Depends on | Status | Issue | PR | Acceptance evidence required |
|---|---|---|---|---|---|---|
| 01 | feature/01-project-foundation | — | COMPLETED | [#1](https://github.com/ahilchatterjee-beep/LLM/issues/1) | [#2](https://github.com/ahilchatterjee-beep/LLM/pull/2) | CPU pytest and Ruff in Actions |
| 02 | feature/02-model-loading | 01 | COMPLETED | [#3](https://github.com/ahilchatterjee-beep/LLM/issues/3) | [#4](https://github.com/ahilchatterjee-beep/LLM/pull/4) | Qwen2 weights and tokenizer load on CPU and one T4 |
| 03 | feature/03-tokenization-and-decoding | 02 | COMPLETED | [#5](https://github.com/ahilchatterjee-beep/LLM/issues/5) | [#6](https://github.com/ahilchatterjee-beep/LLM/pull/6) | EOS and length tests, 20-prompt baseline |
| 04 | feature/04-model-architecture | 02–03 | COMPLETED | [#7](https://github.com/ahilchatterjee-beep/LLM/issues/7) | [#8](https://github.com/ahilchatterjee-beep/LLM/pull/8) | HF intermediate and logits tolerance tests |
| 05 | feature/05-kv-cache | 04 | COMPLETED | [#9](https://github.com/ahilchatterjee-beep/LLM/issues/9) | [#11](https://github.com/ahilchatterjee-beep/LLM/pull/11) | Identical greedy tokens on 50 fixed prompts, cleanup |
| 06 | feature/06-sampling-engine | 03 | COMPLETED | [#12](https://github.com/ahilchatterjee-beep/LLM/issues/12) | [#13](https://github.com/ahilchatterjee-beep/LLM/pull/13) | Seeded temperature and top-p per request |
| 07 | feature/07-batching-engine | 05–06 | COMPLETED | [#14](https://github.com/ahilchatterjee-beep/LLM/issues/14) | [#15](https://github.com/ahilchatterjee-beep/LLM/pull/15) | Mixed lengths match solo greedy tokens |
| 08 | feature/08-request-scheduler | 07 | COMPLETED | [#16](https://github.com/ahilchatterjee-beep/LLM/issues/16) | [#17](https://github.com/ahilchatterjee-beep/LLM/pull/17) | Mid-generation joins, eviction and backpressure |
| 09 | feature/09-inference-engine-integration | 02–08 | COMPLETED | [#18](https://github.com/ahilchatterjee-beep/LLM/issues/18) | [#19](https://github.com/ahilchatterjee-beep/LLM/pull/19) | End-to-end custom inference |
| 10 | feature/10-streaming-api | 09 | COMPLETED | [#20](https://github.com/ahilchatterjee-beep/LLM/issues/20) | [#21](https://github.com/ahilchatterjee-beep/LLM/pull/21) | Live SSE tokens and errors |
| 11 | feature/11-request-management | 08–10 | COMPLETED | [#22](https://github.com/ahilchatterjee-beep/LLM/issues/22) | [#23](https://github.com/ahilchatterjee-beep/LLM/pull/23) | Limits, disconnect and cache release |
| 12 | feature/12-monitoring-and-metrics | 09–11 | COMPLETED | [#24](https://github.com/ahilchatterjee-beep/LLM/issues/24) | [#25](https://github.com/ahilchatterjee-beep/LLM/pull/25) | Health and metrics under load |
| 13 | feature/13-benchmarking | 12 | COMPLETED | [#26](https://github.com/ahilchatterjee-beep/LLM/issues/26) | [#27](https://github.com/ahilchatterjee-beep/LLM/pull/27) | 1/8/32 clients, three runs each, median CSV and profiling |
| 14 | feature/14-vllm-comparison | 13 | COMPLETED | [#28](https://github.com/ahilchatterjee-beep/LLM/issues/28) | [#29](https://github.com/ahilchatterjee-beep/LLM/pull/29) | Matched vLLM runs or documented limitation and HF fallback |
| 15 | feature/15-testing-and-reliability | 09–14 | COMPLETED | [#30](https://github.com/ahilchatterjee-beep/LLM/issues/30) | [#33](https://github.com/ahilchatterjee-beep/LLM/pull/33) | 32 simultaneous and 500 sequential requests with memory checks |
| 16 | feature/16-docker-and-ci | 15 | COMPLETED | [#34](https://github.com/ahilchatterjee-beep/LLM/issues/34) | [#35](https://github.com/ahilchatterjee-beep/LLM/pull/35) | Docker smoke test and green CPU CI |
| 17 | feature/17-documentation-and-release | 01–16 | REVIEW | [#36](https://github.com/ahilchatterjee-beep/LLM/issues/36) | [#37](https://github.com/ahilchatterjee-beep/LLM/pull/37) | Timed clean install, diagram, report, charts and two-minute demo |

## Validation log

01 local CPU validation passed, 4 pytest cases and Ruff lint and format checks.
[Actions passed](https://github.com/ahilchatterjee-beep/LLM/actions/runs/52098549008).
Earlier pending entries below reflect their original validation dates.
See the T4 results at the end. Targets include 3x throughput at
32 users versus serial and under ten minutes from clone to running server.
Source is Ahil's SRS dated 27 December 2026. The architectural sequence supersedes
its calendar. Custom Qwen2 and continuous batching remain mandatory.
02 local CPU suite passed all 6 cases, Ruff checks and pip check passed. Official CPU float32 smoke passed online and offline. Initial offline tokenizer lookup failed and was fixed by using the local snapshot path.

02 CPU CI passed in PR #4. T4 remains pending.
03 passed 8 CPU tests and Ruff. Eight greedy IDs including EOS matched HF on the France capital question. All 20 prompts ran at a two-token smoke limit on CPU. Full T4 baseline pending.

03 PR #6 passed CPU CI and merged. GPU baseline pending.
04 Ruff and 10 CPU tests passed. Official float32 checkpoint on the France prompt matched all 25 reference hidden states and logits with maximum absolute error 0.

04 PR #8 passed CPU CI and merged. T4 pending.
05 CPU tests initially exposed an unset EOS in the tiny fixture. Length-only stopping now handles this case. All 14 tests and Ruff passed after correction, including cleanup on error. Official float32 CPU checkpoint matched all 50 fixed prompts exactly at a four-token cap. T4 pending.

05 PR #11 passed CPU CI and merged. 06 Ruff and 22 CPU tests passed including 32 interleaved draws with identical seeds.

06 PR #13 passed CPU CI. 07 Ruff and 24 tests passed. Three mixed-length official CPU prompts matched 12 of 12 generated IDs from solo execution.

07 PR #15 passed CI. 08 Ruff and 27 tests passed. Eight of 50 concurrent submissions entered the eight-slot queue before admission. FIFO refill and duplicate rejection passed.

08 PR #17 passed CI. 09 Ruff and 29 CPU tests passed. Three real prompts matched six solo tokens each and the worker drained its queue. Simulated inference failure recovery passed.

09 PR #19 passed CI. 10 Ruff and 31 CPU tests passed with a Starlette test client deprecation warning. Live Uvicorn returned seven token events then done on the official CPU model.

10 PR #21 passed CI. 11 Ruff and 32 tests passed. Live disconnect cleared 33 cached positions, returned both scheduler counts to zero and allowed the next request.

11 PR #23 passed CI. 12 Ruff and 33 tests passed. Snapshots verified active and queued counts, two cancellations, one completed generation, an unavailable worker and idle metrics.

12 PR #25 passed CI. 13 Ruff and 36 tests passed. 288 CPU streams completed. Median 32-client throughput reached 1.19x serial at a two-token cap. Target missed. T4 measurements pending Kaggle sign-in.

13 PR #27 passed CI. 14 Ruff and 38 tests passed. vLLM unavailable locally. Three serial CPU fallback trials matched token IDs. HF reached 5.16 tokens/s and custom 4.65 median.

14 PR #29 passed CI. 15 Ruff and 41 tests passed. 500 official CPU requests completed with no retained KV layers at sample points. RSS rose 4.54 MiB overall and 96 KiB in the last 250. Zero growth remains unverified.

15 PR #33 passed CI. 16 Ruff, pip check, 41 CPU tests and local offline smoke passed. Docker validation delegated to Actions because Docker is absent locally.

16 [Container build, health, SSE and CPU checks passed](https://github.com/ahilchatterjee-beep/LLM/actions/runs/52105526260).
17 Fresh develop clone at 2ab84d3 through runtime install and HTTP 200 health
took 229.49 seconds on Windows with pip caching and already downloaded weights.
A separate cold run at 37a4fab took 278.61 seconds including clone, fresh venv, pip --no-cache-dir, empty HF_HOME, model download, HTTP 200 and shutdown. This met the ten-minute target on this machine. Demo duration verified at 1,200 frames
and 120 seconds. Three recorded HTTP requests emitted 57 tokens total.
Notebook syntax, Ruff and 41 CPU tests passed after notebook formatting.
Starlette test client emits an AnyIO deprecation warning.

## Single T4 validation (#39)

[Full results and trial CSVs](results/t4/README.md). Layers 02–05 passed FP16
loading, 20 baseline prompts, HF equivalence and 50 cached comparisons
after #41. Layer 13 reached 4.44× serial at 32 clients and cap 32.
Layer 14 measured 148.88 custom vs 343.62 vLLM tokens/s at cap 8,
with 256 tokens in every trial. Layer 15 completed 500 requests with
constant sampled CUDA allocation and 1.14 MiB host RSS growth.

## Pre-release investigation (#42 and #30)

The [follow-up](results/t4/follow-up.md) records the FP16 batch-shape
reproduction, stable CUDA decode groups and idle worker cleanup. All 384
T4 HTTP responses matched the solo reference. All 56 longer-peer comparisons
matched. The 2,000-call test retained zero requests at every checkpoint.
The last 1,000 calls added 48 KiB RSS. Local validation passed Ruff and
52 CPU tests, including the new request-lifetime and exact-ID checks.

## Remaining validation

- 15 had no retained KV layers, but strict zero memory growth has not been shown.
- 17 awaits final release approval. Later integrations remain on develop.
- [Documentation issue #31](https://github.com/ahilchatterjee-beep/LLM/issues/31) and [PR #32](https://github.com/ahilchatterjee-beep/LLM/pull/32) reconciled the README histories. [PR #10](https://github.com/ahilchatterjee-beep/LLM/pull/10) was subsequently merged externally at 882cc4d through layer 14. Later releases require approval.
