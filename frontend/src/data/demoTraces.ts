import type { Conversation, TokenEvent } from '../types/infera';

/**
 * Verbatim recorded SSE output from repository demo/trace.json.
 * Source: Qwen2-0.5B-Instruct on local FastAPI server (POST /generate).
 * DO NOT alter token IDs — these are the exact recorded IDs.
 */
export interface RecordedRun {
  prompt: string;
  events: Array<{ timeSec: number; token_id?: number; text: string }>;
}

export const RECORDED_TRACE_METRICS = {
  completed: 3,
  failed: 0,
  cancelled: 0,
  generated_tokens: 57,
  tokens_per_second: 5.436856161772007,
  mean_ttft_seconds: 0.3386666666677532,
  queue_length: 0,
  active_requests: 0,
};

export const RECORDED_RUNS: RecordedRun[] = [
  {
    prompt: 'What is the capital of France?',
    events: [
      { timeSec: 0.416, token_id: 785, text: 'The' },
      { timeSec: 0.575, token_id: 6722, text: ' capital' },
      { timeSec: 0.736, token_id: 315, text: ' of' },
      { timeSec: 0.896, token_id: 9625, text: ' France' },
      { timeSec: 1.053, token_id: 374, text: ' is' },
      { timeSec: 1.226, token_id: 12095, text: ' Paris' },
      { timeSec: 1.385, token_id: 13, text: '.' },
      { timeSec: 1.546, text: '' },
    ],
  },
  {
    prompt: 'List three planets.',
    events: [
      { timeSec: 0.34, token_id: 39814, text: 'Sure' },
      { timeSec: 0.497, token_id: 11, text: ',' },
      { timeSec: 0.654, token_id: 1588, text: ' here' },
      { timeSec: 0.815, token_id: 525, text: ' are' },
      { timeSec: 0.976, token_id: 2326, text: ' three' },
      { timeSec: 1.136, token_id: 32875, text: ' planets' },
      { timeSec: 1.301, token_id: 1447, text: ':\n\n' },
      { timeSec: 1.462, token_id: 16, text: '1' },
      { timeSec: 1.619, token_id: 13, text: '.' },
      { timeSec: 1.786, token_id: 43562, text: ' Mercury' },
      { timeSec: 1.949, token_id: 198, text: '\n' },
      { timeSec: 2.109, token_id: 17, text: '2' },
      { timeSec: 2.259, token_id: 13, text: '.' },
      { timeSec: 2.425, token_id: 48976, text: ' Venus' },
      { timeSec: 2.576, token_id: 198, text: '\n' },
      { timeSec: 2.732, token_id: 18, text: '3' },
      { timeSec: 2.89, token_id: 13, text: '.' },
      { timeSec: 3.049, token_id: 21048, text: ' Mars' },
      { timeSec: 3.21, text: '' },
    ],
  },
  {
    prompt: 'What is the largest ocean on Earth?',
    events: [
      { timeSec: 0.368, token_id: 785, text: 'The' },
      { timeSec: 0.524, token_id: 7772, text: ' largest' },
      { timeSec: 0.679, token_id: 17951, text: ' ocean' },
      { timeSec: 0.836, token_id: 389, text: ' on' },
      { timeSec: 1.003, token_id: 9237, text: ' Earth' },
      { timeSec: 1.165, token_id: 374, text: ' is' },
      { timeSec: 1.323, token_id: 279, text: ' the' },
      { timeSec: 1.475, token_id: 16462, text: ' Pacific' },
      { timeSec: 1.638, token_id: 21575, text: ' Ocean' },
      { timeSec: 1.792, token_id: 13, text: '.' },
      { timeSec: 1.949, token_id: 1084, text: ' It' },
      { timeSec: 2.102, token_id: 374, text: ' is' },
      { timeSec: 2.272, token_id: 7407, text: ' located' },
      { timeSec: 2.441, token_id: 304, text: ' in' },
      { timeSec: 2.605, token_id: 279, text: ' the' },
      { timeSec: 2.777, token_id: 18494, text: ' western' },
      { timeSec: 2.953, token_id: 16462, text: ' Pacific' },
      { timeSec: 3.128, token_id: 21575, text: ' Ocean' },
      { timeSec: 3.303, token_id: 323, text: ' and' },
      { timeSec: 3.471, token_id: 374, text: ' is' },
      { timeSec: 3.654, token_id: 279, text: ' the' },
      { timeSec: 3.824, token_id: 2086, text: ' second' },
      { timeSec: 3.999, token_id: 66967, text: '-largest' },
      { timeSec: 4.171, token_id: 17951, text: ' ocean' },
      { timeSec: 4.348, token_id: 304, text: ' in' },
      { timeSec: 4.524, token_id: 3793, text: ' terms' },
      { timeSec: 4.686, token_id: 315, text: ' of' },
      { timeSec: 4.853, token_id: 7329, text: ' surface' },
      { timeSec: 5.028, token_id: 3082, text: ' area' },
      { timeSec: 5.201, token_id: 13, text: '.' },
      { timeSec: 5.373, token_id: 1084, text: ' It' },
      { timeSec: 5.539, token_id: 374, text: ' is' },
      { timeSec: 5.539, text: '' },
    ],
  },
];

export function recordedRunToTokenEvents(run: RecordedRun): TokenEvent[] {
  let prevMs = 0;
  return run.events
    .filter((e): e is { timeSec: number; token_id: number; text: string } => typeof e.token_id === 'number')
    .map((e, idx) => {
      const cumMs = Math.round(e.timeSec * 1000);
      const deltaMs = idx === 0 ? cumMs : cumMs - prevMs;
      prevMs = cumMs;
      return {
        index: idx,
        token_id: e.token_id,
        text: e.text,
        timestampMs: cumMs,
        deltaMs,
        cumulativeMs: cumMs,
      };
    });
}

export const STARTER_PROMPTS = [
  {
    id: 'explain',
    category: 'Explain a concept',
    prompt: 'Explain how a Transformer processes a sentence.',
  },
  {
    id: 'code',
    category: 'Write code',
    prompt: 'Write a Python function to implement binary search.',
  },
  {
    id: 'explore',
    category: 'Explore AI',
    prompt: 'What is the difference between training and inference?',
  },
  {
    id: 'creative',
    category: 'Get creative',
    prompt: 'Write a short science fiction story about an artificial intelligence.',
  },
];

export function createSeedConversations(): Conversation[] {
  const now = Date.now();
  const isoAgo = (ms: number) => new Date(now - ms).toISOString();
  const franceTokens = recordedRunToTokenEvents(RECORDED_RUNS[0]);

  return [
    {
      id: 'conv-kv-explain',
      title: 'Transformer Decoding & KV Cache',
      pinned: true,
      createdAt: isoAgo(1000 * 60 * 40),
      updatedAt: isoAgo(1000 * 60 * 8),
      messages: [
        {
          id: 'm-1',
          role: 'user',
          content: 'Explain how continuous batching and KV caching work together in this custom Qwen2 inference engine, including the attention math.',
          createdAt: isoAgo(1000 * 60 * 10),
        },
        {
          id: 'm-2',
          role: 'assistant',
          content: `In **Infera's custom PyTorch engine** (\`engine/batching.py\`, \`engine/cache.py\`, \`engine/model.py\`), **continuous batching** and **per-request KV caching** reduce redundant compute at every decoding step:

- **Iteration-level scheduling:** The bounded FIFO queue (capacity \`64\`) feeds up to \`8\` active request slots. Finished requests leave immediately after a decode step, opening their slot on the next iteration.
- **Dynamic per-request KV cache:** Each layer stores rotated keys and unexpanded values shaped \`[1, kv_heads, seq_len, head_dim]\`. During decode, only the newly generated token passes through projections and appends via \`torch.cat\`.
- **CUDA shape stability:** To prevent FP16 tie flips caused by peer batch changes, CUDA prefills run independently and decode rows group into fixed \`8\`-row passes bucketed to multiples of \`64\` keys.

### Scaled Dot-Product Attention with Cached Keys & Values

$$\\text{Attention}(Q_t, K_{1:t}, V_{1:t}) = \\text{softmax}\\!\\left(\\frac{Q_t K_{1:t}^{\\top}}{\\sqrt{d_k}} + M\\right) V_{1:t}$$

> **Design note:** KV storage excludes right-padding. Temporary dummy rows used on CUDA for 8-row shape stability carry private \`KVCache()\` instances discarded after the forward call.

\`\`\`python
def append(self, index, key, value):
    if index in self.layers:
        old_k, old_v = self.layers[index]
        key = torch.cat([old_k, key], dim=2)
        value = torch.cat([old_v, value], dim=2)
    self.layers[index] = (key, value)
    return key, value
\`\`\``,
          createdAt: isoAgo(1000 * 60 * 9),
          status: 'completed',
          params: { max_new_tokens: 256, temperature: 0, top_p: 1, seed: 42, preset: 'deterministic' },
          stats: {
            inputTokens: 32,
            generatedTokens: 168,
            totalTokens: 200,
            ttftMs: 37,
            generationMs: 5240,
            totalLatencyMs: 5277,
            throughputTokS: 31.8,
            finishReason: 'stop',
            model: 'Qwen2-0.5B-Instruct',
            device: 'Illustrative sample',
            precision: 'FP16',
            temperature: 0,
            topP: 1,
            seed: 42,
            source: 'replay',
            timingNote: 'Illustrative walkthrough message — switch to live server or Replay trace for measured timings.',
          },
        },
      ],
    },
    {
      id: 'conv-france-trace',
      title: 'Verified Trace: Capital of France',
      pinned: true,
      createdAt: isoAgo(1000 * 60 * 120),
      updatedAt: isoAgo(1000 * 60 * 65),
      messages: [
        {
          id: 'm-f1',
          role: 'user',
          content: RECORDED_RUNS[0].prompt,
          createdAt: isoAgo(1000 * 60 * 66),
        },
        {
          id: 'm-f2',
          role: 'assistant',
          content: 'The capital of France is Paris.',
          createdAt: isoAgo(1000 * 60 * 65),
          status: 'completed',
          tokens: franceTokens,
          rawSse: [
            ...franceTokens.map((t) => `event: token\ndata: ${JSON.stringify({ token_id: t.token_id, text: t.text })}`),
            'event: done\ndata: {"text":""}',
          ],
          params: { max_new_tokens: 32, temperature: 0, top_p: 1, seed: 42, preset: 'deterministic' },
          stats: {
            inputTokens: null,
            generatedTokens: 7,
            totalTokens: null,
            ttftMs: 416,
            generationMs: 1130,
            totalLatencyMs: 1546,
            throughputTokS: 4.53,
            finishReason: 'stop',
            model: 'Qwen2-0.5B-Instruct',
            device: 'CPU (recorded trace)',
            precision: 'FP32',
            temperature: 0,
            topP: 1,
            seed: 42,
            source: 'replay',
            timingNote: 'Recorded directly in repository demo/trace.json (first token at 0.416s, terminal event at 1.546s).',
          },
        },
      ],
    },
    {
      id: 'conv-binary-search',
      title: 'Python Binary Search Implementation',
      pinned: false,
      createdAt: isoAgo(1000 * 60 * 60 * 26),
      updatedAt: isoAgo(1000 * 60 * 60 * 25),
      messages: [
        {
          id: 'm-b1',
          role: 'user',
          content: 'Write a Python function to implement binary search.',
          createdAt: isoAgo(1000 * 60 * 60 * 25),
        },
        {
          id: 'm-b2',
          role: 'assistant',
          content: `Here is a clean iterative binary search running in $O(\\log n)$ time and $O(1)$ extra space:

\`\`\`python
def binary_search(nums: list[int], target: int) -> int:
    left, right = 0, len(nums) - 1
    while left <= right:
        mid = left + (right - left) // 2
        if nums[mid] == target:
            return mid
        if nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1
\`\`\`

| Case | Time | Space |
|---|---|---|
| Best (middle hit) | $O(1)$ | $O(1)$ |
| Average / Worst | $O(\\log n)$ | $O(1)$ |`,
          createdAt: isoAgo(1000 * 60 * 60 * 25),
          status: 'completed',
          params: { max_new_tokens: 128, temperature: 0.2, top_p: 0.9, seed: null, preset: 'precise' },
        },
      ],
    },
    {
      id: 'conv-empty-new',
      title: 'New conversation',
      pinned: false,
      createdAt: isoAgo(1000 * 60 * 2),
      updatedAt: isoAgo(1000 * 60 * 2),
      messages: [],
    },
  ];
}
