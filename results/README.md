# CPU benchmark • 27 December 2026

The [nine trials](cpu.csv) used the pinned Qwen2 checkpoint in float32 on
Windows, Ryzen 7 8840HS, Python 3.12, PyTorch 2.8.0, OMP_NUM_THREADS=4,
one worker, active batch limit 8. A warmup preceded 32 HTTP requests per trial
using 20 prompts plus the first 12 again. Each emitted two greedy tokens.
All 288 measured streams finished. The load generator and server shared a
machine. Desktop activity and package installation during part of the run
may affect timing. These short runs emphasize prefill.

![CPU benchmark medians](cpu.png)

| Clients | Tokens/s | Mean TTFT (s) | p95 latency (s) |
|---:|---:|---:|---:|
| 1 | 3.44 | 0.392 | 0.671 |
| 8 | 5.59 | 1.784 | 3.322 |
| 32 | 4.10 | 8.258 | 15.419 |

Each column reports the median of three trial statistics. Throughput counts
all emitted tokens over wall time. Each client times the HTTP request through
done. The first token excludes time waiting for a client slot. The nearest-rank
p95 includes server queueing. At 32 clients throughput was 1.19 times serial,
below the 3x target. The queue also increased first-token delay.

## Profiling

Run `python -m bench.profile_cpu`. The [separate profile](profile.csv) timed
a batch of eight prompts with one warmup and three measured repetitions per
setting. Prefill dominated at four threads. Using eight reduced median prefill
from 1612 to 873 ms, while decode rose from 304 to 313 ms. Token IDs were
unchanged. Try OMP_NUM_THREADS=8 on this CPU for prompt-heavy work.
The chart retains the original four-thread measurements. T4 speed and peak
allocation remain unmeasured.

## Reliability

[Memory samples](reliability.csv) cover 500 consecutive one-token responses
on the official CPU model after ten warmup requests. The in-process FastAPI
test client sent the same prompt each time. All streams completed. At every
50-request checkpoint the queue, active set and live KV layer counts were
zero after garbage collection. Process RSS rose from 2,334,203,904 to
2,338,963,456 bytes. Most of the 4.54 MiB increase occurred in the first
100 requests. The last 250 added 96 KiB. RSS includes runtime allocations
and cannot alone identify a leak. Strict zero growth remains unverified.
The CPU CI suite also runs 500 requests on a small random model, plus
32 concurrent four-token requests.
