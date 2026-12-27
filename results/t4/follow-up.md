# T4 follow-up before release

## Why the HTTP total changed (#42)

On the original CUDA path, six 32-client HTTP bursts each counted 894
tokens. Two bursts still differed from the solo reference on the final
token of the whales prompt, which appears at positions 11 and 31. The
engine counter matched the HTTP event count. With the same cache and
next input, changing from one to three decode rows changed the top ID.
Changing just the length of a peer's cache could also flip the winner.
These are FP16 rounding differences near a tie.

An intermediate control processed multi-token prompts individually but
still packed decode rows dynamically. It reproduced **892** in one of six
bursts. At position 31, token 14 changed from ID 2041 to ID 11. That
response emitted 30 tokens before stopping instead of reaching 32. At
position 11 the final token changed from ID 11 to 323. The original
benchmark recorded only aggregate counts, so the exact historical
requests cannot be identified retrospectively.

The corrected CUDA path keeps prefill independent and groups decode
rows by the next multiple of 64 keys. Each forward pass uses eight rows,
with private temporary cache objects for unused slots. Real KV caches
grow by exactly the unpadded input length. Completed rows still leave
the scheduler at each iteration. CPU batching is unchanged.

The final build produced identical logits for the whales prompt at
steps 0, 1, 10 and 31 (zero-based) with two or eight rows and peer cache
lengths 32, 48, 56, 64, 128, 256 and 512. All 56 comparisons matched.
The three edited production modules were checked against the repository
by comparing their parsed Python 3.12 syntax trees.

On the fixed build, three immediate bursts and nine staggered bursts
(2–10 groups spaced 45 ms apart) each submitted 32 requests. All 384
responses matched the IDs from the original solo HTTP reference and the
expected stop or length reason. Each burst emitted 894 tokens, matching
the engine counter. The diagnostics used the original 32-request workload,
temperature zero, seed 42 and a 32-token cap on GPU 0. The command
`python -m bench.http_parity --repeats 12 > parity.jsonl` repeats this
kind of check with fresh serial references and alternating arrival patterns.
These results cover the tested prompts and runtime. They do not guarantee
bitwise reproducibility across devices or PyTorch versions.

As a separate check, all 50 fixed prompts from `bench.cache_parity`
were submitted to the engine in forward and reverse order. All 100
sequences matched independent unbatched cached greedy decoding at cap
32 after removing EOS. Both orders emitted 763 tokens each.

## Cost of the fix

[Nine timed trials](corrected.csv) used the original loopback load client
with 32 requests per trial and a 32-token cap. Every run emitted 894
tokens. Seconds and rates are rounded to five decimal places. The table
compares medians with the [previous session](http.csv) at the same cap.

| Clients | Earlier tok/s | Fixed tok/s | Fixed mean TTFT (s) | Fixed p95 (s) |
|---:|---:|---:|---:|---:|
| 1 | 31.79 | 23.17 | 0.037 | 1.399 |
| 8 | 137.58 | 112.31 | 0.213 | 2.205 |
| 32 | 141.09 | 113.83 | 2.945 | 7.815 |

At 32 clients, throughput fell 19.3% and p95 rose from 6.20 to 7.81
seconds. The 4.91× ratio to the new serial rate reflects slower serial
execution too. Fixed decode slots add work at low occupancy, and separate
prefills delay first tokens. Eight clients offer nearly the same throughput
with lower queueing latency. Session variation may also affect this
comparison. The earlier vLLM results are unchanged.

## Request lifetime and host memory (#30)

The worker loop kept its last Python loop variable while waiting for work.
That retained one completed request, including its queue, input tensor and
sampler, even after the scheduler released it. Moving each iteration into
a separate function releases that reference before the next wait. The
weak-reference regression test failed on the original worker and passed
after the change.

[Samples from four fresh processes](request_lifetime.csv) use the same
Kaggle Tesla T4, PyTorch 2.8.0+cu128, FP16 checkpoint and one-token Hello
requests through FastAPI TestClient. Ten warmups preceded measurement.
A weak-value dictionary tracked submitted requests without extending their
lifetimes. After garbage collection, every sample had an empty scheduler,
zero cache layers on tracked requests and 1,013,360,640 allocated CUDA bytes.

| Worker | Calls | Live requests at checkpoints | Threads | RSS change |
|---|---:|---:|---:|---:|
| Original | 1,000 | 1 | 9 → 15 | +1,080 KiB |
| Fixed | 2,000 | 0 | 8 → 15 | +1,216 KiB |
| Fixed, two executor threads | 1,000 | 0 | 9 → 9 | +200 KiB |
| Final worker and batching changes | 500 | 0 | 8 → 15 | +1,144 KiB |

The first three processes isolated the worker change. The final process
also included the new CUDA batching path and SSE reason field.
The retention was bounded and cannot explain all RSS growth. In the fixed
run, threads stabilized at 15 by request 1,000. The next 1,000 calls added
48 KiB and Python allocated blocks fell by ten. Limiting the test client's
event loop executor to two threads reduced the initial growth, consistent
with thread-pool expansion contributing to RSS. This diagnostic setting
would limit concurrent streaming and is absent from production.

A single glibc malloc_trim(0) after the final sample reduced fixed-run RSS
from 1,961,828,352 to 1,890,168,832 bytes. This includes memory left over
from startup. The result shows allocator slack without identifying the
source of every allocation. No forced trim runs in the server. This short
test establishes neither zero RSS growth nor long-term leak freedom.

Run `python -m bench.reliability --count 2000` to repeat the lifetime check.
The repository runner counts all tracked Request and KVCache instances in
the process every 50 calls, so its object census and RSS overhead differ
from the weak-reference probe.
