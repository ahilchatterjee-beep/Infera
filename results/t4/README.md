# Single T4 results

These measurements predate the CUDA batching change. See the
[follow-up on token parity, throughput and memory](follow-up.md).

At 32 clients, the custom server reached **148.88 tokens/s** at an
eight-token cap, 4.62× its serial rate. vLLM reached **343.62 tokens/s**
(2.31× custom). This is the cleanest comparison by output volume. All
18 trials counted 256 tokens each. Equal counts do not establish equal text.

## Measurements

Each cell is the median of three trials. TTFT is the trial mean time to
first token or first nonempty content in milliseconds. P95 measures end-to-end
request latency in seconds, including queue time. Throughput includes prefill.
[All 54 trials and column medians](http.csv) include slow first runs, e.g.
47.25 tokens/s for vLLM with eight clients at cap 32 versus 320.68 and 394.18.
Three repeats leave substantial uncertainty about warmup and variance.

| Cap | Clients | Custom tok/s | vLLM tok/s | Custom TTFT ms | vLLM TTFT ms | Custom p95 s | vLLM p95 s |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 8 | 1 | 32.19 | 60.86 | 35.58 | 32.06 | 0.255 | 0.138 |
| 8 | 8 | 136.12 | 289.96 | 87.29 | 83.06 | 0.491 | 0.244 |
| 8 | 32 | 148.88 | 343.62 | 729.11 | 389.41 | 1.710 | 0.736 |
| 12 | 1 | 32.59 | 62.23 | 35.20 | 32.93 | 0.380 | 0.214 |
| 12 | 8 | 142.09 | 298.22 | 88.16 | 106.18 | 0.692 | 0.380 |
| 12 | 32 | 151.93 | 393.55 | 1018.54 | 469.68 | 2.505 | 0.967 |
| 32 | 1 | 31.79 | 62.29 | 36.93 | 36.41 | 1.023 | 0.529 |
| 32 | 8 | 137.58 | 320.68 | 85.99 | 113.97 | 1.788 | 0.843 |
| 32 | 32 | 141.09 | 377.60 | 2289.83 | 953.26 | 6.201 | 2.366 |

The custom server exceeded the 3× serial throughput target at every cap.
At cap 32, most of the scaling came from moving to eight clients. Going
from eight to 32 increased throughput by only 2.6% while p95 rose from
1.79 to 6.20 seconds. Prefer eight clients for latency-sensitive work here.

## What was measured

- Kaggle, Tesla T4 15360 MiB, driver 580.178.04. Only GPU 0 exposed.
  Python 3.12, PyTorch 2.8.0+cu128, Transformers 4.57.3, vLLM 0.11.0.
- Qwen/Qwen2-0.5B-Instruct at c540970f9e29518b1d8f06ab8b24cba66ad77b6d,
  FP16. Source 34ea979 with the [CUDA reduction fix](https://github.com/ahilchatterjee-beep/LLM/pull/41)
  for the reported custom runs. vLLM ran independently. Eight active
  sequences each, vLLM prefix caching disabled and memory utilization 0.8.
- Sequential servers on loopback HTTP. Each client warmed up with Hello.
  Each trial used the [20 prompts](baseline.csv) then the first 12 again,
  greedy decoding, seed 42. The runners used 1, 8 and 32 concurrent clients.
  The [rerun notebook](../../demo/kaggle.ipynb) automates the individual
  commands with custom then vLLM per cap. During diagnosis the 32 and 12
  vLLM trials preceded corrected custom runs. No randomized run order.
- Transcribed notebook outputs with seconds and rates rounded to five
  decimal places. Numeric checksums matched for all trial groups, baseline
  and reliability samples. Medians are independent by column.

## Counting and correctness

Custom counts streamed tokens excluding stop IDs. vLLM reports completion
usage. At cap 12 counts were 382 versus 384. At cap 32 vLLM reported 904.
Custom solo decoding produced 904 IDs including ten stops. Custom HTTP
reported 894 except for two 32-client runs with 892. This prompted
[issue #42](https://github.com/ahilchatterjee-beep/LLM/issues/42).
The workload in groups of eight matched solo IDs, as did three direct
32-request engine bursts (96 responses, 894 emitted tokens per burst).
Those checks cannot establish HTTP equivalence.

The initial cached run differed on the whales prompt at token 32. The
uncached logits tied for IDs 11 and 323 at 20.96875. Cached ID 11 scored
20.953125. Disabling reduced-precision FP16 matmul reductions restored
50/50 cached versus uncached greedy matches at cap 32. The France prompt
had zero maximum absolute hidden-state and logit differences from HF.

## Memory

[Device samples](device.csv) taken roughly every 50 ms peaked at 1.57 GiB
custom and 12.83 GiB vLLM for cap 32. These include device reservations
and can miss short peaks. They measure different allocation policies.
Only custom has PyTorch peak allocated bytes in the HTTP table.

[500 sequential one-token requests](reliability.csv) after ten warmups
left zero live cache layers and 1,013,360,640 allocated CUDA bytes at every
sample. Host RSS rose 1,196,032 bytes (1.14 MiB). Zero growth is unproven.
