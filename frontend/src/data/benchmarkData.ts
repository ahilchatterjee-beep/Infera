/**
 * 100% verified measurements extracted verbatim from repository CSVs and reports:
 * - results/t4/http.csv (pre-fix CUDA dynamic decode)
 * - results/t4/corrected.csv (post-fix CUDA 8-row / 64-key decode groups)
 * - results/t4/device.csv (peak sampled VRAM)
 * - results/t4/request_lifetime.csv (worker loop & RSS investigation)
 * - results/cpu.csv, results/hf.csv, results/profile.csv, results/reliability.csv
 */

export const T4_PREFIX_CAP8_VLLM = [
  { clients: 1, label: '1 client', customTokS: 32.19, vllmTokS: 60.86, customTtftMs: 35.58, vllmTtftMs: 32.06, customP95S: 0.255, vllmP95S: 0.138, tokens: 256 },
  { clients: 8, label: '8 clients', customTokS: 136.12, vllmTokS: 289.96, customTtftMs: 87.29, vllmTtftMs: 83.06, customP95S: 0.491, vllmP95S: 0.244, tokens: 256 },
  { clients: 32, label: '32 clients', customTokS: 148.88, vllmTokS: 343.62, customTtftMs: 729.11, vllmTtftMs: 389.41, customP95S: 1.71, vllmP95S: 0.736, tokens: 256 },
];

export const T4_CAP32_BEFORE_AFTER = [
  { clients: 1, label: '1 client', earlierTokS: 31.79, fixedTokS: 23.17, fixedTtftMs: 37.04, earlierTtftMs: 36.93, earlierP95S: 1.023, fixedP95S: 1.399, scalingFixed: 1.0 },
  { clients: 8, label: '8 clients', earlierTokS: 137.58, fixedTokS: 112.31, fixedTtftMs: 213.2, earlierTtftMs: 85.99, earlierP95S: 1.788, fixedP95S: 2.205, scalingFixed: 4.85 },
  { clients: 32, label: '32 clients', earlierTokS: 141.09, fixedTokS: 113.83, fixedTtftMs: 2945.14, earlierTtftMs: 2289.83, earlierP95S: 6.201, fixedP95S: 7.815, scalingFixed: 4.91 },
];

export const T4_DEVICE_PEAK_GIB = [
  { cap: 'Cap 8', customGiB: 1.57, vllmGiB: 12.71, customBytes: 1685258240, vllmBytes: 13647413248 },
  { cap: 'Cap 12', customGiB: 1.57, vllmGiB: 12.77, customBytes: 1687355392, vllmBytes: 13710327808 },
  { cap: 'Cap 32', customGiB: 1.57, vllmGiB: 12.83, customBytes: 1689452544, vllmBytes: 13779533824 },
];

export const CPU_BENCHMARK_CAP2 = [
  { clients: 1, label: '1 client', tokS: 3.44, ttftS: 0.392, p95S: 0.671 },
  { clients: 8, label: '8 clients', tokS: 5.59, ttftS: 1.784, p95S: 3.322 },
  { clients: 32, label: '32 clients', tokS: 4.1, ttftS: 8.258, p95S: 15.419 },
];

export const CPU_PROFILE_THREADS = [
  { threads: '2 threads', prefillMs: 2075.66, decodeMs: 394.33 },
  { threads: '4 threads', prefillMs: 1611.52, decodeMs: 303.89 },
  { threads: '8 threads', prefillMs: 872.94, decodeMs: 313.06 },
];

export const MEMORY_EXPERIMENTS = [
  { worker: 'Original worker', calls: 1000, retained: 1, threads: '9 → 15', rssIncreaseKiB: 1080, note: 'Loop variable kept last completed Request alive' },
  { worker: 'Corrected worker', calls: 2000, retained: 0, threads: '8 → 15', rssIncreaseKiB: 1216, note: 'Last 1,000 calls added only 48 KiB; malloc_trim reclaimed slack' },
  { worker: 'Two-thread control', calls: 1000, retained: 0, threads: '9 → 9', rssIncreaseKiB: 200, note: 'Diagnostic cap confirmed thread-pool expansion contributes to RSS' },
  { worker: 'Final implementation', calls: 500, retained: 0, threads: '8 → 15', rssIncreaseKiB: 1144, note: 'Includes stable CUDA decode groups + SSE finish_reason' },
];

export const RSS_TIMELINE_FIXED_2000 = [
  { calls: 0, rssMiB: 1869.8, cudaMiB: 966.4, threads: 8 },
  { calls: 50, rssMiB: 1870.1, cudaMiB: 966.4, threads: 10 },
  { calls: 100, rssMiB: 1870.1, cudaMiB: 966.4, threads: 10 },
  { calls: 250, rssMiB: 1870.2, cudaMiB: 966.4, threads: 11 },
  { calls: 500, rssMiB: 1870.3, cudaMiB: 966.4, threads: 12 },
  { calls: 750, rssMiB: 1870.3, cudaMiB: 966.4, threads: 13 },
  { calls: 1000, rssMiB: 1870.9, cudaMiB: 966.4, threads: 15 },
  { calls: 1500, rssMiB: 1870.9, cudaMiB: 966.4, threads: 15 },
  { calls: 2000, rssMiB: 1870.9, cudaMiB: 966.4, threads: 15 },
];

export const EXPERIMENT_TABLE_ROWS = [
  { id: 'T4-PRE-C8-1', revision: '34ea979+#41', hw: 'Tesla T4 (FP16)', cap: 8, clients: 1, tokens: 256, tokS: 32.19, ttftMs: 35.58, p95S: 0.255, engine: 'Custom', parity: 'Pre-fix' },
  { id: 'T4-VLLM-C8-1', revision: 'vLLM 0.11.0', hw: 'Tesla T4 (FP16)', cap: 8, clients: 1, tokens: 256, tokS: 60.86, ttftMs: 32.06, p95S: 0.138, engine: 'vLLM', parity: 'Baseline' },
  { id: 'T4-PRE-C8-8', revision: '34ea979+#41', hw: 'Tesla T4 (FP16)', cap: 8, clients: 8, tokens: 256, tokS: 136.12, ttftMs: 87.29, p95S: 0.491, engine: 'Custom', parity: 'Pre-fix' },
  { id: 'T4-VLLM-C8-8', revision: 'vLLM 0.11.0', hw: 'Tesla T4 (FP16)', cap: 8, clients: 8, tokens: 256, tokS: 289.96, ttftMs: 83.06, p95S: 0.244, engine: 'vLLM', parity: 'Baseline' },
  { id: 'T4-PRE-C8-32', revision: '34ea979+#41', hw: 'Tesla T4 (FP16)', cap: 8, clients: 32, tokens: 256, tokS: 148.88, ttftMs: 729.11, p95S: 1.71, engine: 'Custom', parity: 'Pre-fix' },
  { id: 'T4-VLLM-C8-32', revision: 'vLLM 0.11.0', hw: 'Tesla T4 (FP16)', cap: 8, clients: 32, tokens: 256, tokS: 343.62, ttftMs: 389.41, p95S: 0.736, engine: 'vLLM', parity: 'Baseline' },
  { id: 'T4-PRE-C32-1', revision: '34ea979+#41', hw: 'Tesla T4 (FP16)', cap: 32, clients: 1, tokens: 894, tokS: 31.79, ttftMs: 36.93, p95S: 1.023, engine: 'Custom', parity: 'Pre-fix' },
  { id: 'T4-FIX-C32-1', revision: 'fc46843 (#42)', hw: 'Tesla T4 (FP16)', cap: 32, clients: 1, tokens: 894, tokS: 23.17, ttftMs: 37.04, p95S: 1.399, engine: 'Custom', parity: '384/384 Pass' },
  { id: 'T4-PRE-C32-8', revision: '34ea979+#41', hw: 'Tesla T4 (FP16)', cap: 32, clients: 8, tokens: 894, tokS: 137.58, ttftMs: 85.99, p95S: 1.788, engine: 'Custom', parity: 'Pre-fix' },
  { id: 'T4-FIX-C32-8', revision: 'fc46843 (#42)', hw: 'Tesla T4 (FP16)', cap: 32, clients: 8, tokens: 894, tokS: 112.31, ttftMs: 213.2, p95S: 2.205, engine: 'Custom', parity: '384/384 Pass' },
  { id: 'T4-PRE-C32-32', revision: '34ea979+#41', hw: 'Tesla T4 (FP16)', cap: 32, clients: 32, tokens: 894, tokS: 141.09, ttftMs: 2289.83, p95S: 6.201, engine: 'Custom', parity: '2×892 dup' },
  { id: 'T4-FIX-C32-32', revision: 'fc46843 (#42)', hw: 'Tesla T4 (FP16)', cap: 32, clients: 32, tokens: 894, tokS: 113.83, ttftMs: 2945.14, p95S: 7.815, engine: 'Custom', parity: '384/384 Pass' },
  { id: 'CPU-C2-1', revision: 'local CPU', hw: 'Ryzen 7 8840HS (FP32)', cap: 2, clients: 1, tokens: 64, tokS: 3.44, ttftMs: 392, p95S: 0.671, engine: 'Custom', parity: 'Pass' },
  { id: 'CPU-C2-8', revision: 'local CPU', hw: 'Ryzen 7 8840HS (FP32)', cap: 2, clients: 8, tokens: 64, tokS: 5.59, ttftMs: 1784, p95S: 3.322, engine: 'Custom', parity: 'Pass' },
  { id: 'CPU-C2-32', revision: 'local CPU', hw: 'Ryzen 7 8840HS (FP32)', cap: 2, clients: 32, tokens: 64, tokS: 4.1, ttftMs: 8258, p95S: 15.419, engine: 'Custom', parity: 'Pass' },
];
