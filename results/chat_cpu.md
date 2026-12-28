# Single-chat CPU timing

Windows, AMD Ryzen 7 8840HS, PyTorch 2.8.0 CPU, pinned Qwen2-0.5B-Instruct.
One client sent the same animal-list prompt to two local FastAPI processes
in sequence. Each process received a two-token warmup, then one timed request
with greedy decoding and the same 550-token cap. Both returned 550 tokens
and ended with `length`.

| Server | OpenMP threads | First token (s) | Total (s) | Tokens/s | Decode tokens/s |
| --- | ---: | ---: | ---: | ---: | ---: |
| FP32 before optimization | 4 | 0.435 | 79.05 | 6.96 | 6.98 |
| BF16 fast CPU profile | 8 | 0.150 | 46.61 | 11.80 | 11.82 |

The optimized profile took 41% less time in this comparison. These are
individual runs, not a statistical estimate. The two servers differed in
precision, thread count, attention implementation and cache copying. The
measurements describe the combined effect. An earlier BF16 run took 47.24 s.
The earlier reported 107 s was not used as the baseline.

Run `python -m bench.chat_latency --url http://127.0.0.1:8001 --limit 550`
after starting `python -m server.fast_cpu`. For the original FP32 baseline
use revision `a9a7433` with `OMP_NUM_THREADS=4` and the standard uvicorn
command. Allow each run to finish before starting another.

The checkpoint declares BF16 weights. Arithmetic can still produce different
tokens from FP32. Dynamic INT8 decoded faster in a short trial but repeated
items and refused a basic water-cycle question, so the launcher uses BF16.
These spot checks do not establish equal answer quality. CPUs without fast
BF16 support may perform better in FP32.
