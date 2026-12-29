# Mini LLM Inference Server

Serve Qwen2-0.5B-Instruct on CPU or one CUDA device. A PyTorch worker
groups active requests at each token boundary and streams results over HTTP.
Transformers supplies the tokenizer, weights and reference implementation.
The server runs its own forward pass, attention cache, sampler and scheduler.

**[Two-minute demo](demo/inference.mp4)** · [CPU measurements](results/README.md) · [Validation tracker](PROJECT_PROGRESS.md) · [API](#http-streaming) · [Docker](#docker-on-cpu)

The demo replays [recorded SSE events](demo/trace.json) at half speed.
The third answer contradicts itself. Token parity verifies inference behavior,
and factual accuracy requires independent review.

## Quick start

For the integrated Infera UI, use `develop`. Install Node.js 22 and Python
3.12. Skip the two npm steps for an API-only installation.

```bash
git clone --branch develop https://github.com/ahilchatterjee-beep/LLM.git
cd LLM
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
npm --prefix frontend ci
npm --prefix frontend run build
python -m uvicorn server.app:app --host 127.0.0.1 --port 8000
```

Open [Infera](http://127.0.0.1:8000/) after startup. The UI uses
same-origin `/api` routes for health, metrics and streaming. Rebuild
after frontend edits and restart if the server was started before the build.
See [frontend development](frontend/README.md) for hot reload and testing.

In PowerShell replace the activation line with
`.\.venv\Scripts\Activate.ps1`. The first launch downloads the model.
Check [health](http://127.0.0.1:8000/health) and open
[interactive API docs](http://127.0.0.1:8000/docs) after startup.
Keep the service on loopback. It has no authentication or TLS.

### Search with the local model

The combined app and Vite support Auto, Web search, Wikipedia and Search off.
Auto can send a query including recent topic words to Hydrafetch. Wikipedia
sends keywords to English Wikipedia. Search needs internet and Node.js 22+
on the server PATH. No paid key or hosted inference is needed. Select
**Search off** for offline chat with cached weights. `HF_HUB_OFFLINE` only
controls model downloads. The API-only Docker image omits Node and the UI.

### Faster CPU chat on Ryzen 7 8840HS

After the initial download and UI build, start the combined app on
[port 8001](http://127.0.0.1:8001/) from the project root in PowerShell.

```powershell
$env:HF_HUB_OFFLINE = "1"
.\.venv\Scripts\python.exe -m server.fast_cpu
```

This launcher selects CPU BF16 and eight OpenMP threads for this process.
For Vite use `--port 8000`. Use `--threads N` to tune a different CPU.
The equivalent environment settings for uvicorn are `LLM_DEVICE=cpu`,
`LLM_CPU_DTYPE=bfloat16` and `OMP_NUM_THREADS=8`. Check `/metrics` for
`device` and `precision`. The normal uvicorn command keeps FP32 on CPU.
Use that path for reference comparisons or if BF16 is slower on your CPU.
BF16 can change generated text. The pinned checkpoint, chat template and
input/output limits are unchanged.

On the Ryzen laptop the [550-token comparison](results/chat_cpu.md) took
46.61 seconds with this launcher profile versus 79.05 seconds on the
previous four-thread FP32 server.

## Architecture

```mermaid
flowchart TD
    A[POST /generate] --> B[Validate and tokenize]
    B --> C[Bounded FIFO]
    C --> D[Scheduler]
    D --> E[Pad rows and compute positions]
    E --> F[Custom Qwen2 decoder]
    F <--> G[Per-request KV cache]
    F --> H[Sample one token per request]
    H --> I[SSE output queues]
    H -->|unfinished| D
    H -->|EOS or limit| J[Release cache and slot]
    I -->|disconnect| J
    D --> K[Health and metrics]
```

Only the worker mutates active KV tensors. CPU tests use small random
Qwen2 configurations without weights. The real checkpoint checks below
require a download or a populated cache.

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

## Validate the reference model

Run `python -m engine.loading` to download the pinned Qwen2-0.5B-Instruct
tokenizer and safetensors from Hugging Face. The command runs a short forward
pass, checks output dimensions and finite values, logs the device and exits.
The first run requires internet access and roughly 1 GB of cache space.
For subsequent offline runs set `HF_HUB_OFFLINE=1` after a successful download.

Auto mode uses CUDA device 0 in float16 if available, otherwise CPU in
the selected precision (float32 by default). On Kaggle set `CUDA_VISIBLE_DEVICES=0` and `LLM_DEVICE=cuda`
before starting Python. Explicit CUDA mode fails if the GPU is unavailable.
Loading on CUDA disables PyTorch's reduced-precision FP16 matrix reductions
for that process. Weights remain float16. This prevents a greedy token
divergence observed in the T4 cache test at prompt 11, token 32.

## Uncached decoding

Run `python -m engine.decoding "What is the capital of France?" --limit 32`.
The chat template wraps a user message. Greedy selection uses raw logits
without a repetition penalty and stops at either configured EOS ID.

Run `python -m bench.baseline --limit 32 > baseline.csv` for a warmup and
20 serial prompts. Timing includes prefill and excludes tokenization. Counts
include sampled EOS. Peak allocated CUDA bytes are blank on CPU.

## Verify the custom forward pass

Run `python -m bench.equivalence`. The custom implementation uses strict
parameter assignment from the reference model, preserving tied storage.
It computes full causal grouped-query attention, rotary positions, RMSNorm
and the gated SiLU network. The checker compares each block input, the
normalized output and logits using absolute and relative tolerances of
1e-4 for float32 and 0.02 for float16. Both checks passed on the tested T4 prompt in float16.

## Cache validation

Run `python -m bench.cache_parity --limit 4` to compare generated IDs on
50 fixed prompts. Raise the limit for longer runs. Each request owns a
dynamic cache of rotated keys and unexpanded values per layer. Updating
by concatenation copies the prefix. Memory and copy cost increase with
context length. The decoder clears the cache on exit, including failure.

## Sampling

Each request creates its own `Sampler(Sampling(temperature, top_p, seed), device)`.
Zero temperature selects the largest logit. Positive temperatures scale the
logits before softmax. Top-p keeps the shortest descending prefix reaching
the requested mass. Seeds reproduce draws on the same runtime and device.

## Mixed-length batches

`engine.batching.next_logits` accepts one unpadded token vector and cache per
request. It right-pads inputs, applies row-specific causal masks and absolute
positions, and projects only the final valid state. KV storage excludes
padding. Batch assembly temporarily copies cache tensors.

On CUDA, prefill runs independently for each multi-token input. During
continuous decoding, rows with the same 64-token key-length bucket share
an eight-row forward pass. Temporary rows fill empty slots. The attention
mask hides unused keys. This prevents changes in unrelated requests from
selecting different FP16 matrix dimensions for a given decode step.
The trade-off is extra work for sparse groups and higher prefill latency.
The CPU path keeps dynamic shapes.

Run `python -m bench.http_parity --repeats 12 > parity.jsonl` on an idle
server port (18765). The command starts a local server, compares greedy
streams against serial requests and fails on changed IDs, stop reasons,
or inconsistent engine counters. Each run records scheduler snapshots as
lists of [input tokens, cached tokens] pairs, followed by per-request traces.

## Scheduler

Producers submit unique request IDs to a bounded FIFO. A single consumer
takes a snapshot before each decode step. It removes completed requests
after the step and fills available slots on the next iteration. Waiting
capacity and active batch size are independent.

## Inference worker

```python
from engine.config import Settings
from engine.inference import Engine

engine = Engine.load(Settings.from_env())
try:
    request = engine.submit("Explain solar eclipses.", limit=32)
    print(engine.tokenizer.decode(list(request.tokens())))
finally:
    engine.close()
```

The worker selects one token per active request per step and omits EOS
from the output queue. Close drains accepted work before returning.

## HTTP streaming

Run `python -m uvicorn server.app:app --host 127.0.0.1 --port 8000` in
one process. In another terminal use

```bash
curl -N http://127.0.0.1:8000/generate -H 'Content-Type: application/json' \
  -d '{"prompt":"Explain gravity.","max_new_tokens":32,"temperature":0,"top_p":1,"seed":42}'
```

POST /generate takes a prompt and optional generation settings. Responses
are server-sent events with JSON data. Concatenate text from each token
and the terminal done event. A token includes token_id and may have empty
text while Unicode bytes accumulate. The done event includes `finish_reason`
(`stop` for EOS or `length` for the requested cap). A terminal error event replaces
done if generation fails after the stream starts.

| JSON field | Accepted values | Default |
|---|---|---|
| prompt | Nonblank string within the input limits | Required |
| max_new_tokens | Integer from 1 to 4,096 | 1,024 |
| temperature | Finite number at least zero | 0 |
| top_p | Number greater than zero and at most one | 1 |
| seed | Integer from zero through 2^63 − 1, or null | null |

For example, the first token in the recorded France response was

```text
event: token
data: {"token_id": 785, "text": "The"}
```

Each event ends with a blank line. The terminal event carries any
remaining text. Close the HTTP connection to stop future generation.

## Limits and cancellation

Infera Chat automatically sends recent live exchanges from the current chat
to the configured server. With local saving enabled, refresh resumes the
selected chat. New Chat and Playground start without history. Editing or
regenerating a prompt uses only earlier turns. Replay, failed and interrupted
responses are excluded. Older messages may remain visible outside the model's
8,192-token input window. The engine processes long prompts in 256-token
chunks, checking cancellation between chunks. Longer inputs take more time
before the first response token. Output has a separate allowance of up to
4,096 tokens. The server and Python engine default to 1,024. The model can
finish earlier. A final `finish_reason` of `length` means it reached the cap.
Long answers can take several minutes on CPU. Pass a smaller
`max_new_tokens` for quick replies.

In Infera, open **Generation Settings → Max New Tokens** to change the
current response limit. **Settings → Inference → Default Max New Tokens** applies to new
sessions. The previous saved default of 32 is upgraded once to 1,024. If you
prefer 32, select it again. Other saved limits and custom presets are preserved.

For API follow-ups, POST an optional `history` array to `/generate` or `/api/generate`.
Send up to 128 previous exchanges in chronological order, each with nonempty
`user` and `assistant` strings of up to 32,768 characters each.

```json
{"history":[{"user":"My dog is Pip.","assistant":"Hello Pip!"}],"prompt":"What is my dog's name?"}
```

The server keeps no chat session. It formats each turn with the model's role
markers and drops the oldest whole exchanges until the input fits. The
current prompt is never trimmed. Omit history for an independent request.

The service rejects prompts over 32,768 characters or 8,192 templated tokens
with HTTP 413. Output limits range from 1 through 4,096 tokens. Invalid fields
return 422. A full waiting queue returns 429. Defaults allow 64 waiting and
8 active requests. Closing the stream removes a waiting request immediately
or releases its active cache at the next safe iteration boundary.

## Monitoring

GET /health returns status ok or HTTP 503 when the worker is unavailable.
GET /metrics returns queue_length, active_requests, completed, failed,
cancelled and generated_tokens excluding EOS. tokens_per_second divides
emitted tokens by process engine uptime, including idle time.
mean_ttft_seconds averages time from submission after tokenization to the
first emitted token, including queue time. It is null before any output.

## Benchmarks

Install `python -m pip install -r requirements-bench.txt`. Run
`python -m bench.load --limit 32 --csv trials.csv` to start a temporary
local server and measure it. Add `--url http://127.0.0.1:8000` for an
existing server. Peak CUDA allocated bytes are available only for the
in-process GPU run. Plot using `python -m bench.chart trials.csv plot.png "Qwen2"`.
See [measured CPU results and profiling](results/README.md).

For interactive latency, run `python -m bench.chat_latency --limit 550`
against the server on port 8001. Override the origin with `--url` or use
`--repeats 3` for multiple samples. After a two-token warmup each row reports
actual output count, finish reason, time to first token, elapsed seconds,
end-to-end tokens/s and decode tokens/s excluding the first token.
Compare runs with equal output lengths on an otherwise idle machine.

## Comparison

After the CUDA stability fix, the [32-token T4 rerun](results/t4/follow-up.md)
reached 23.17, 112.31 and 113.83 tokens/s for 1, 8 and 32 clients.
The 32-client result is 19.3% below the earlier run at the same cap.

Before the [batch stability fix](results/t4/follow-up.md), on
[one Kaggle T4](results/t4/README.md) the server scaled from 32.19 to
148.88 tokens/s with 32 clients at an eight-token cap. vLLM reached 343.62
tokens/s on the same workload. All trials reported 256 tokens. See the
report for longer runs, counting differences and a remaining discrepancy.

The Windows [CPU fallback](results/hf.csv) used
`OMP_NUM_THREADS=4 python -m bench.hf_compare` with Transformers generate
and the custom cached path. Both used float32 eager attention, the first
four baseline prompts and a four-token cap, excluding HTTP and encoding.
After warmup and three trials with alternating order, HF reached 5.16 tokens/s
and custom 4.65 median. All generated IDs matched. These are serial results.

For the GPU comparison, stop the custom server and use a separate Linux
environment on the same device. Record the vLLM version and GPU driver.
Follow the [vLLM serving reference](https://docs.vllm.ai/en/stable/cli/serve/).

```bash
CUDA_VISIBLE_DEVICES=0 vllm serve Qwen/Qwen2-0.5B-Instruct \
  --revision c540970f9e29518b1d8f06ab8b24cba66ad77b6d \
  --dtype float16 --generation-config vllm --max-model-len 1536 --host 127.0.0.1 \
  --max-num-seqs 8 --no-enable-prefix-caching --gpu-memory-utilization 0.8 --disable-log-requests
```

From the project environment run `python -m bench.vllm_client --limit 32`.
Match the custom limit and compare actual token counts before interpreting
throughput. The client uses vLLM usage counts and first nonempty content.
EOS accounting or byte buffering can differ. External process memory is
unavailable to this client. Record GPU telemetry separately for both runs.

## Reliability

With development dependencies installed, run
`python -m bench.reliability > reliability.csv` for 500 sequential
in-process API calls. The script checks completion and cache release,
samples resident memory and records CUDA allocations when available.
Use `--count 2000` for the extended run. Each checkpoint checks for
retained request objects, cache layers and queued work. Run it in an
isolated process because the object census includes all instances.
See the [T4 follow-up](results/t4/follow-up.md) and
[earlier CPU findings](results/README.md#reliability).

## Docker on CPU

```bash
docker build -t mini-llm .
docker run --rm -p 127.0.0.1:8000:8000 -v qwen-cache:/home/inference/cache mini-llm
```

First startup downloads the pinned weights. The named volume preserves
the cache. CI runs an isolated loopback health and SSE check inside the
image using a randomly initialized tiny Qwen2. The image runs as UID 10001.

## Kaggle on one T4

For private repos run `python -m bench.package_kaggle` from the committed
checkout and import `qwen-private.ipynb` privately. For public repos import
[the notebook](demo/kaggle.ipynb) directly. Start a fresh Kaggle session with
Internet and T4 access enabled. Use an account authorized for GPU notebooks.
If two T4s are attached, the notebook exposes only device 0 to the server.
It checks device visibility, uses float16, runs reference comparisons and
benchmarks both loopback servers sequentially. Save the CSVs from the working
directory and t4-runs with the tested commit and environment.
Stop the session after collecting results.

## Release status and limitations

The CPU test suite, real-model checks and container smoke test are recorded
in [the tracker](PROJECT_PROGRESS.md). The CPU load test reached 1.19x serial
throughput at 32 clients with a two-token cap. T4 throughput exceeded 3x.
After the [CUDA batching and worker fixes](results/t4/follow-up.md),
all 384 HTTP responses matched solo IDs at the 32-token cap. Host RSS
grew during warmup and rose another 48 KiB over calls 1,001–2,000 in
the worker lifetime test. Strict zero RSS growth remains unverified.
Full attention uses quadratic prompt memory. Long mixed batches can delay
ongoing requests during prefill. The service supports one worker and a
single user prompt per call. Paged caching and a chat-compatible endpoint
are outside the current implementation.
