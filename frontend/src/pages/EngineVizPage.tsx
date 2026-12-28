import { useEffect, useMemo, useState } from 'react';
import { INPUT_TOKENS, MAX_OUTPUT_TOKENS, charLabel, inputLabel, outputLabel } from '../api/contextLimits';
import {
  Cpu,
  Layers,
  ListOrdered,
  Maximize2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Workflow,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { cn } from '../utils/cn';
import { Badge, Button, Card, DataSourceBadge, Modal, SegmentedControl } from '../components/ui';

type EngineTab = 'batching' | 'pipeline' | 'scheduler' | 'kvcache';
type SlotState = 'empty' | 'prefill' | 'decode' | 'completed' | 'cancelled' | 'failed';

interface SimSlot {
  slotIndex: number;
  reqId: string | null;
  state: SlotState;
  promptLen: number;
  generated: number;
  maxTokens: number;
  elapsedMs: number;
  tokS: number;
  color: string;
  spark: number[];
}

const SLOT_COLORS = ['#2DD4BF', '#818CF8', '#60A5FA', '#A78BFA', '#34D399', '#38BDF8', '#C084FC', '#FBBF24'];

function makeInitialSlots(): SimSlot[] {
  return [
    { slotIndex: 0, reqId: 'R-4029', state: 'decode', promptLen: 24, generated: 41, maxTokens: 64, elapsedMs: 1840, tokS: 28.4, color: SLOT_COLORS[0], spark: [14, 22, 18, 28, 25, 31, 28] },
    { slotIndex: 1, reqId: 'R-4031', state: 'prefill', promptLen: 38, generated: 0, maxTokens: 128, elapsedMs: 42, tokS: 0, color: SLOT_COLORS[1], spark: [4, 8, 12, 18, 24, 16, 20] },
    { slotIndex: 2, reqId: 'R-4032', state: 'decode', promptLen: 18, generated: 89, maxTokens: 128, elapsedMs: 3620, tokS: 29.8, color: SLOT_COLORS[2], spark: [24, 29, 27, 32, 30, 31, 30] },
    { slotIndex: 3, reqId: 'R-4034', state: 'decode', promptLen: 14, generated: 12, maxTokens: 32, elapsedMs: 520, tokS: 31.2, color: SLOT_COLORS[3], spark: [18, 26, 24, 30, 33, 29, 31] },
    { slotIndex: 4, reqId: 'R-4035', state: 'decode', promptLen: 29, generated: 16, maxTokens: 64, elapsedMs: 740, tokS: 27.6, color: SLOT_COLORS[4], spark: [20, 22, 26, 24, 28, 27, 28] },
    { slotIndex: 5, reqId: 'R-4036', state: 'completed', promptLen: 16, generated: 32, maxTokens: 32, elapsedMs: 1280, tokS: 29.1, color: SLOT_COLORS[5], spark: [26, 30, 29, 28, 27, 22, 12] },
    { slotIndex: 6, reqId: null, state: 'empty', promptLen: 0, generated: 0, maxTokens: 0, elapsedMs: 0, tokS: 0, color: '#64748B', spark: [] },
    { slotIndex: 7, reqId: 'R-4038', state: 'prefill', promptLen: 52, generated: 0, maxTokens: 64, elapsedMs: 58, tokS: 0, color: SLOT_COLORS[6], spark: [6, 12, 16, 10, 18, 22, 19] },
  ];
}

interface PipelineNode {
  id: string;
  label: string;
  module: string;
  input: string;
  output: string;
  shape: string;
  desc: string;
  x: number;
  y: number;
}

const PIPELINE_NODES: PipelineNode[] = [
  { id: 'prompt', label: 'User Prompt', module: 'server/app.py', input: 'HTTP JSON', output: `str (<=${charLabel} chars)`, shape: 'text', desc: `POST /generate validates prompt, history, max_new_tokens (1–${outputLabel}), temperature (>=0), top_p ((0,1]), and seed.`, x: 60, y: 140 },
  { id: 'tokenizer', label: 'HF Tokenizer', module: 'engine/decoding.py', input: 'prompt + history', output: `input_ids (<=${inputLabel} tok)`, shape: '[1, prompt_len]', desc: 'Applies the chat template and retains recent whole exchanges that fit alongside the prompt.', x: 225, y: 140 },
  { id: 'scheduler', label: 'FIFO Scheduler', module: 'engine/scheduler.py', input: 'Request', output: 'Active batch (<=8)', shape: 'queue cap 64', desc: 'Thread-safe OrderedDict FIFO. Evicts finished rows immediately and admits waiting requests on next iteration.', x: 390, y: 140 },
  { id: 'batch', label: 'Batch Formation', module: 'engine/batching.py', input: 'rows + caches', output: 'padded ids, pos, mask', shape: 'CUDA: 8-row / 64-key bucket', desc: 'Right-pads inputs without storing padding in KV caches. On CUDA, prefill runs solo and decode pads to 8 rows for FP16 tie stability.', x: 555, y: 140 },
  { id: 'embed', label: 'Token Embedding', module: 'engine/model.py', input: 'input_ids', output: 'hidden states', shape: '[B, L, hidden_size]', desc: 'Lookup embedding matrix tied with lm_head when tie_word_embeddings is enabled.', x: 720, y: 140 },
  { id: 'decoder', label: '24× Decoder Layers', module: 'engine/model.py', input: 'hidden + RoPE + mask', output: 'hidden states', shape: 'RMSNorm → GQA → SiLU MLP', desc: 'Custom full-attention Qwen2 blocks: rotary positional embeddings, grouped-query attention with dynamic KVCache, gated SiLU FFN.', x: 720, y: 290 },
  { id: 'kvcache', label: 'Per-Request KV Cache', module: 'engine/cache.py', input: 'new K, V', output: 'concat K, V', shape: '[1, kv_heads, seq_len, head_dim]', desc: 'Dynamic per-request dictionary of layers storing rotated keys & unexpanded values via torch.cat (NOT paged attention). Cleared on finish or disconnect.', x: 500, y: 315 },
  { id: 'norm', label: 'Final RMSNorm', module: 'engine/model.py', input: 'hidden states', output: 'last valid state', shape: '[B, hidden_size]', desc: 'Slices only each row’s final valid position (cache.last) before projecting vocabulary logits.', x: 350, y: 290 },
  { id: 'lmhead', label: 'LM Head', module: 'engine/model.py', input: 'hidden', output: 'vocab logits', shape: '[B, vocab_size]', desc: 'Projects final state to vocabulary scores (bias-free linear layer sharing embedding weights).', x: 185, y: 290 },
  { id: 'sampler', label: 'Sampling Engine', module: 'engine/sampling.py', input: 'logits[i]', output: 'token_id', shape: 'temp=0 greedy / top-p RNG', desc: 'Per-request torch.Generator guarantees interleaved requests with equal seeds produce reproducible draws.', x: 60, y: 290 },
];

export function EngineVizPage() {
  const [tab, setTab] = useState<EngineTab>('batching');
  const [slots, setSlots] = useState<SimSlot[]>(() => makeInitialSlots());
  const [queue, setQueue] = useState<string[]>(['R-4039', 'R-4040', 'R-4041']);
  const [nextReqNum, setNextReqNum] = useState(4042);
  const [running, setRunning] = useState(false);
  const [cudaBucketView, setCudaBucketView] = useState(true);
  const [selectedReqId, setSelectedReqId] = useState<string>('R-4029');
  const [cleanupLog, setCleanupLog] = useState<string[]>([
    'R-4028 completed (length) → 24 KV layers released',
    'R-4027 disconnected → cancelled & cache cleared',
  ]);

  // Pipeline state
  const [zoom, setZoom] = useState(1);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('decoder');
  const [stepIdx, setStepIdx] = useState(0);
  const [pipelineFull, setPipelineFull] = useState(false);

  const stepSimulation = () => {
    const nextQueue = [...queue];
    const released: string[] = [];
    let reqCounter = nextReqNum;

    const updated = slots.map((slot) => {
      if (slot.state === 'completed' || slot.state === 'cancelled' || slot.state === 'failed') {
        if (slot.reqId) released.push(`${slot.reqId} finished → 24 KV layers cleared`);
        if (nextQueue.length > 0) {
          const admitted = nextQueue.shift()!;
          return {
            slotIndex: slot.slotIndex,
            reqId: admitted,
            state: 'prefill' as SlotState,
            promptLen: 14 + (reqCounter++ % 36),
            generated: 0,
            maxTokens: [32, 64, 128][slot.slotIndex % 3],
            elapsedMs: 38,
            tokS: 0,
            color: SLOT_COLORS[slot.slotIndex % SLOT_COLORS.length],
            spark: [8, 12, 16, 18, 22],
          };
        }
        return { ...slot, reqId: null, state: 'empty' as SlotState, generated: 0, maxTokens: 0, promptLen: 0, elapsedMs: 0, tokS: 0, spark: [] };
      }
      if (slot.state === 'empty') {
        if (nextQueue.length > 0) {
          const admitted = nextQueue.shift()!;
          return {
            slotIndex: slot.slotIndex,
            reqId: admitted,
            state: 'prefill' as SlotState,
            promptLen: 16 + slot.slotIndex * 5,
            generated: 0,
            maxTokens: [32, 64, 128][slot.slotIndex % 3],
            elapsedMs: 40,
            tokS: 0,
            color: SLOT_COLORS[slot.slotIndex % SLOT_COLORS.length],
            spark: [6, 14, 18],
          };
        }
        return slot;
      }
      if (slot.state === 'prefill') {
        return {
          ...slot,
          state: 'decode' as SlotState,
          generated: 1,
          elapsedMs: slot.elapsedMs + 42,
          tokS: 26 + (slot.slotIndex % 5) * 1.4,
          spark: [...slot.spark.slice(-6), 24 + (slot.slotIndex % 6)],
        };
      }
      const nextGen = slot.generated + 4;
      if (nextGen >= slot.maxTokens) {
        return {
          ...slot,
          generated: slot.maxTokens,
          state: 'completed' as SlotState,
          elapsedMs: slot.elapsedMs + 145,
        };
      }
      const rate = 26 + ((slot.slotIndex * 3 + nextGen) % 7) * 0.9;
      return {
        ...slot,
        generated: nextGen,
        elapsedMs: slot.elapsedMs + 145,
        tokS: rate,
        spark: [...slot.spark.slice(-6), Math.round(rate)],
      };
    });

    setSlots(updated);
    setQueue(nextQueue);
    setNextReqNum(reqCounter);
    if (released.length) {
      setCleanupLog((log) => [...released, ...log].slice(0, 8));
    }
  };

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (tab === 'pipeline') {
        setStepIdx((i) => (i + 1) % PIPELINE_NODES.length);
        setSelectedNodeId(PIPELINE_NODES[(stepIdx + 1) % PIPELINE_NODES.length].id);
      } else {
        stepSimulation();
      }
    }, 1150);
    return () => window.clearInterval(id);
  });

  const enqueueRequests = (count: number) => {
    setQueue((prev) => {
      const room = Math.max(0, 64 - prev.length);
      const added = Math.min(count, room);
      const items = Array.from({ length: added }, (_, i) => `R-${nextReqNum + i}`);
      setNextReqNum((n) => n + added);
      return [...prev, ...items];
    });
  };

  const resetSim = () => {
    setRunning(false);
    setSlots(makeInitialSlots());
    setQueue(['R-4039', 'R-4040', 'R-4041']);
    setNextReqNum(4042);
    setCleanupLog(['R-4028 completed (length) → 24 KV layers released']);
  };

  const activeDecodeGroups = useMemo(() => {
    const groups = new Map<number, SimSlot[]>();
    for (const s of slots) {
      if (s.state === 'decode') {
        const seqLen = s.promptLen + s.generated;
        const bucket = (Math.floor(seqLen / 64) + 1) * 64;
        const arr = groups.get(bucket) ?? [];
        arr.push(s);
        groups.set(bucket, arr);
      }
    }
    return [...groups.entries()].sort((a, b) => a[0] - b[0]);
  }, [slots]);

  const activeCount = slots.filter((s) => s.state === 'prefill' || s.state === 'decode').length;
  const totalCachedTokens = slots.reduce(
    (sum, s) => sum + (s.state === 'prefill' || s.state === 'decode' ? s.promptLen + s.generated : 0),
    0
  );
  // Rough FP16 KV estimate for Qwen2-0.5B (24 layers × 2 KV heads × 64 dim × 2 bytes K+V × 2 tensors ≈ 12 KiB/token)
  const estKvBytes = totalCachedTokens * 24 * 2 * 64 * 2 * 2;
  const selectedSlot = slots.find((s) => s.reqId === selectedReqId) ?? slots.find((s) => s.reqId !== null) ?? null;
  const selectedNode = PIPELINE_NODES.find((n) => n.id === selectedNodeId) ?? PIPELINE_NODES[0];

  const pipelineSvg = (
    <svg
      viewBox="0 0 880 420"
      className="w-full h-auto transition-transform duration-150"
      style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
    >
      <defs>
        <marker id="inferaArrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#818CF8" />
        </marker>
        <marker id="inferaArrowTeal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#2DD4BF" />
        </marker>
      </defs>

      {/* Top row forward edges */}
      <path d="M 135 140 L 155 140" stroke="#818CF8" strokeWidth="1.8" markerEnd="url(#inferaArrow)" className={running ? 'animate-infera-flow' : ''} />
      <path d="M 300 140 L 320 140" stroke="#818CF8" strokeWidth="1.8" markerEnd="url(#inferaArrow)" className={running ? 'animate-infera-flow' : ''} />
      <path d="M 465 140 L 485 140" stroke="#818CF8" strokeWidth="1.8" markerEnd="url(#inferaArrow)" className={running ? 'animate-infera-flow' : ''} />
      <path d="M 630 140 L 650 140" stroke="#818CF8" strokeWidth="1.8" markerEnd="url(#inferaArrow)" className={running ? 'animate-infera-flow' : ''} />
      {/* Down to decoder */}
      <path d="M 720 172 L 720 256" stroke="#818CF8" strokeWidth="1.8" markerEnd="url(#inferaArrow)" className={running ? 'animate-infera-flow' : ''} />
      {/* Decoder <-> KV cache */}
      <path d="M 645 304 L 580 315" stroke="#2DD4BF" strokeWidth="1.8" markerEnd="url(#inferaArrowTeal)" />
      <path d="M 580 302 L 645 290" stroke="#2DD4BF" strokeWidth="1.8" markerEnd="url(#inferaArrowTeal)" />
      {/* Bottom row left */}
      <path d="M 645 280 Q 520 230 425 280" stroke="#818CF8" strokeWidth="1.6" fill="none" markerEnd="url(#inferaArrow)" />
      <path d="M 275 290 L 258 290" stroke="#818CF8" strokeWidth="1.8" markerEnd="url(#inferaArrow)" />
      <path d="M 110 290 L 130 290" stroke="transparent" />
      <path d="M 135 290 L 132 290" stroke="transparent" />
      <path d="M 118 290 L 130 290" stroke="transparent" />
      {/* Autoregressive decode loop back to Batch/Scheduler */}
      <path
        d="M 60 255 Q 60 62 390 62 Q 555 62 555 104"
        fill="none"
        stroke="#2DD4BF"
        strokeWidth="1.8"
        strokeDasharray="6 5"
        markerEnd="url(#inferaArrowTeal)"
        className={running ? 'animate-infera-flow' : ''}
      />
      <text x="310" y="50" textAnchor="middle" fill="#2DD4BF" fontSize="11" fontFamily="JetBrains Mono, monospace">
        autoregressive decode loop (unfinished → next iteration token)
      </text>

      {PIPELINE_NODES.map((n) => {
        const active = n.id === selectedNodeId;
        const isKv = n.id === 'kvcache';
        return (
          <g
            key={n.id}
            transform={`translate(${n.x - 72}, ${n.y - 32})`}
            onClick={() => setSelectedNodeId(n.id)}
            className="cursor-pointer"
          >
            <rect
              width="144"
              height="64"
              rx="10"
              fill={active ? (isKv ? 'rgba(45,212,191,0.18)' : 'rgba(129,140,248,0.20)') : 'rgba(21,24,29,0.92)'}
              stroke={active ? (isKv ? '#2DD4BF' : '#818CF8') : isKv ? 'rgba(45,212,191,0.45)' : '#3A414D'}
              strokeWidth={active ? '2' : '1.2'}
            />
            <text x="72" y="25" textAnchor="middle" fill="#F3F4F6" fontSize="11.5" fontWeight="600" fontFamily="Inter, sans-serif">
              {n.label}
            </text>
            <text x="72" y="42" textAnchor="middle" fill={isKv ? '#2DD4BF' : '#A5B4FC'} fontSize="9.5" fontFamily="JetBrains Mono, monospace">
              {n.module}
            </text>
            <text x="72" y="55" textAnchor="middle" fill="#8993A4" fontSize="8.5" fontFamily="JetBrains Mono, monospace">
              {n.shape.slice(0, 22)}
            </text>
          </g>
        );
      })}
    </svg>
  );

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6">
      <div className="mx-auto max-w-[1440px] space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Cpu className="h-5 w-5 text-[var(--accent)]" />
              <h1 className="text-[22px] font-semibold tracking-tight">Engine Visualization</h1>
              <DataSourceBadge mode="simulated" />
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Interactive architectural simulation faithfully reflecting <code>engine/batching.py</code>, <code>engine/scheduler.py</code>, <code>engine/cache.py</code>, and <code>engine/model.py</code>. Not live server telemetry.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={running ? 'destructive' : 'primary'}
              size="sm"
              leftIcon={running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
              onClick={() => setRunning((v) => !v)}
            >
              {running ? 'Pause Replay' : 'Play Replay'}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<SkipForward className="h-3.5 w-3.5" />}
              onClick={() => {
                if (tab === 'pipeline') {
                  const next = (stepIdx + 1) % PIPELINE_NODES.length;
                  setStepIdx(next);
                  setSelectedNodeId(PIPELINE_NODES[next].id);
                } else {
                  stepSimulation();
                }
              }}
            >
              Step
            </Button>
            <Button variant="secondary" size="sm" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={() => enqueueRequests(2)}>
              Inject +2
            </Button>
            <Button variant="ghost" size="sm" leftIcon={<RotateCcw className="h-3.5 w-3.5" />} onClick={resetSim}>
              Reset
            </Button>
          </div>
        </div>

        {/* Navigation tabs */}
        <SegmentedControl<EngineTab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'batching', label: 'Continuous Batching', icon: <Cpu className="h-3.5 w-3.5" /> },
            { value: 'pipeline', label: 'Inference Pipeline', icon: <Workflow className="h-3.5 w-3.5" /> },
            { value: 'scheduler', label: 'Request Scheduler', icon: <ListOrdered className="h-3.5 w-3.5" /> },
            { value: 'kvcache', label: 'KV Cache Map (24 Layers)', icon: <Layers className="h-3.5 w-3.5" /> },
          ]}
        />

        {/* Tab 1: Continuous Batching (signature view matching reference image!) */}
        {tab === 'batching' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
              {/* Left 8 Scheduler Slots */}
              <Card glow className="xl:col-span-8 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold uppercase tracking-wide">
                      Active Scheduler Slots ({activeCount}/8 Occupied)
                    </h2>
                    <p className="text-[11px] text-[var(--text-muted)]">
                      Logical slots in <code>Scheduler(capacity=64, batch_size=8)</code> · Click any slot to inspect its KV cache
                    </p>
                  </div>
                  <Button
                    variant={cudaBucketView ? 'tertiary' : 'secondary'}
                    size="xs"
                    onClick={() => setCudaBucketView((v) => !v)}
                  >
                    {cudaBucketView ? 'Hide' : 'Show'} CUDA 8-Row Buckets
                  </Button>
                </div>

                {/* 4x2 grid of scheduler slots */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {slots.map((slot) => {
                    const pct = slot.maxTokens > 0 ? Math.min(100, Math.round((slot.generated / slot.maxTokens) * 100)) : 0;
                    const isSelected = slot.reqId && slot.reqId === selectedReqId;
                    const stateColor =
                      slot.state === 'decode'
                        ? 'var(--chart-secondary)'
                        : slot.state === 'prefill'
                        ? 'var(--accent)'
                        : slot.state === 'completed'
                        ? 'var(--info)'
                        : 'var(--text-muted)';

                    return (
                      <button
                        key={slot.slotIndex}
                        type="button"
                        onClick={() => slot.reqId && setSelectedReqId(slot.reqId)}
                        className={cn(
                          'relative rounded-[11px] border p-3 text-left transition-all cursor-pointer min-h-[112px] flex flex-col justify-between overflow-hidden',
                          slot.state === 'empty'
                            ? 'border-dashed border-[var(--border)] bg-[var(--surface)]/30 opacity-70 cursor-default'
                            : isSelected
                            ? 'border-[var(--border-accent)] bg-[var(--surface-selected)]/85 shadow-[var(--glow-indigo)]'
                            : 'border-[var(--border-strong)]/80 bg-[var(--surface-elevated)]/75 hover:border-[var(--border-accent)]'
                        )}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-mono text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap">
                              {slot.reqId ?? 'Empty'}
                            </span>
                            <span
                              className="rounded-full px-1.5 py-0.5 text-[10px] font-medium capitalize whitespace-nowrap border"
                              style={{ color: stateColor, borderColor: `${stateColor}55`, background: `${stateColor}18` }}
                            >
                              {slot.state}
                            </span>
                          </div>
                          {slot.state !== 'empty' && (
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-mono text-[11px] font-semibold tabular-nums text-[var(--text-primary)] whitespace-nowrap">
                                {slot.state === 'prefill'
                                  ? `Prefill ${slot.promptLen} tok`
                                  : `${slot.tokS.toFixed(1)} tok/s`}
                              </p>
                              {slot.spark.length > 2 && (
                                <svg width="34" height="16" className="shrink-0" aria-hidden="true">
                                  <polyline
                                    fill="none"
                                    stroke={stateColor}
                                    strokeWidth="1.5"
                                    points={slot.spark
                                      .map((v, i) => {
                                        const x = (i / (slot.spark.length - 1)) * 34;
                                        const y = 14 - Math.min(12, (v / 36) * 12);
                                        return `${x.toFixed(1)},${y.toFixed(1)}`;
                                      })
                                      .join(' ')}
                                  />
                                </svg>
                              )}
                            </div>
                          )}
                        </div>

                        {slot.state === 'empty' ? (
                          <p className="text-[11px] text-[var(--text-muted)]">Available slot</p>
                        ) : (
                          <div className="space-y-1.5 mt-2">
                            <div className="h-1.5 w-full rounded-full bg-black/35 overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{ width: `${Math.max(4, pct)}%`, background: stateColor }}
                              />
                            </div>
                            <div className="flex justify-between font-mono text-[10px] tabular-nums text-[var(--text-muted)]">
                              <span>{slot.generated}/{slot.maxTokens} tok</span>
                              <span>KV:{slot.promptLen + slot.generated}</span>
                            </div>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Waiting queue strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)]/75 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mr-1">
                      Queue Depth:
                    </span>
                    {queue.slice(0, 8).map((id) => (
                      <span
                        key={id}
                        className="rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--text-secondary)]"
                      >
                        {id}
                      </span>
                    ))}
                    {queue.length > 8 && (
                      <span className="font-mono text-[10.5px] text-[var(--text-muted)]">+{queue.length - 8} more</span>
                    )}
                    {queue.length === 0 && <span className="text-[11px] text-[var(--text-muted)]">Empty</span>}
                  </div>
                  <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
                    <span className="text-[var(--text-muted)]">{queue.length}/64 waiting</span>
                    <Badge tone={queue.length > 48 ? 'warning' : 'success'}>
                      Backpressure: {queue.length > 48 ? 'Elevated' : 'Healthy'}
                    </Badge>
                  </div>
                </div>

                {/* Legend */}
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] text-[var(--text-muted)]">
                  {[
                    ['Decode', 'var(--chart-secondary)'],
                    ['Prefill', 'var(--accent)'],
                    ['Completed', 'var(--info)'],
                    ['Empty', 'var(--border-strong)'],
                    ['CUDA Pad Row', '#64748B'],
                  ].map(([label, color]) => (
                    <span key={label} className="inline-flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
                      {label}
                    </span>
                  ))}
                </div>
              </Card>

              {/* Right 24-layer KV Cache Memory Map (echoing reference image!) */}
              <Card className="xl:col-span-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold uppercase tracking-wide">KV Cache Memory Map</h2>
                    <p className="text-[11px] text-[var(--text-muted)]">Dynamic 24-layer allocation (not paged)</p>
                  </div>
                  <Badge tone="teal">{totalCachedTokens} tok</Badge>
                </div>

                {/* 24-layer glowing grid */}
                <div className="space-y-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--code-bg)] p-3">
                  <div className="grid grid-cols-6 gap-1.5">
                    {Array.from({ length: 24 }, (_, layer) => {
                      const ratio = Math.min(1, totalCachedTokens / 480);
                      const bg =
                        ratio < 0.05
                          ? 'rgba(100,116,139,0.22)'
                          : layer % 3 === 0
                          ? `rgba(45, 212, 191, ${0.28 + ratio * 0.62})`
                          : layer % 3 === 1
                          ? `rgba(129, 140, 248, ${0.28 + ratio * 0.62})`
                          : `rgba(167, 139, 250, ${0.28 + ratio * 0.62})`;
                      return (
                        <div
                          key={layer}
                          title={`Layer ${layer} · ${activeCount} active caches · ~${((estKvBytes / 24) / 1024).toFixed(1)} KiB`}
                          className="flex h-7 items-center justify-center rounded-[5px] border border-[var(--border-strong)]/60 font-mono text-[9.5px] font-semibold text-[var(--text-primary)] tabular-nums transition-colors"
                          style={{ background: bg }}
                        >
                          L{layer}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex justify-between font-mono text-[11px] tabular-nums">
                  <span className="text-[var(--text-secondary)]">Est. FP16 KV footprint</span>
                  <span className="font-semibold text-[var(--chart-secondary)]">
                    {(estKvBytes / (1024 * 1024)).toFixed(2)} MiB
                  </span>
                </div>

                {selectedSlot && (
                  <div className="rounded-[10px] border border-[var(--border-accent)] bg-[var(--accent-soft)]/50 p-2.5 text-[11px] font-mono tabular-nums space-y-1">
                    <div className="flex justify-between">
                      <span className="text-[var(--text-secondary)]">Selected</span>
                      <span className="font-semibold text-[var(--text-primary)]">{selectedSlot.reqId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-muted)]">K / V tensor shape</span>
                      <span className="text-[var(--text-primary)]">
                        [1, 2, {selectedSlot.promptLen + selectedSlot.generated}, 64]
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[var(--text-muted)]">Cached layers</span>
                      <span className="text-[var(--text-primary)]">24 / 24</span>
                    </div>
                  </div>
                )}

                <div className="border-t border-[var(--border)] pt-2 space-y-1">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Recent Cache Cleanup Events
                  </p>
                  {cleanupLog.slice(0, 3).map((evt, idx) => (
                    <p key={idx} className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                      • {evt}
                    </p>
                  ))}
                </div>
              </Card>
            </div>

            {/* CUDA Fixed 8-Row Decode Groups & 64-Token Key-Length Buckets */}
            {cudaBucketView && (
              <Card className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold">
                      Physical CUDA Decode Execution Groups (<code>_stable_logits</code>)
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Each decode bucket pads to <code>DECODE_ROWS = 8</code> rows with key length rounded to <code>KEY_BLOCK = 64</code> so unrelated peers cannot flip FP16 argmax ties.
                    </p>
                  </div>
                  <Badge tone="warning">Dashed = temporary discarded pad row</Badge>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {activeDecodeGroups.map(([bucket, members]) => {
                    const padCount = 8 - members.length;
                    return (
                      <div key={bucket} className="rounded-[10px] border border-[var(--border)] bg-[var(--code-bg)] p-3 space-y-2">
                        <div className="flex justify-between font-mono text-[11px]">
                          <span className="text-[var(--chart-secondary)] font-semibold">
                            Key Bucket: {bucket} tokens
                          </span>
                          <span className="text-[var(--text-muted)]">
                            {members.length} real + {padCount} padded rows
                          </span>
                        </div>
                        <div className="grid grid-cols-4 sm:grid-cols-8 gap-1.5">
                          {members.map((m) => (
                            <div
                              key={m.reqId}
                              className="rounded-[6px] border px-1.5 py-2 text-center font-mono text-[9.5px] font-semibold text-[var(--text-primary)]"
                              style={{ background: `${m.color}33`, borderColor: m.color }}
                            >
                              {m.reqId?.replace('R-', '')}
                            </div>
                          ))}
                          {Array.from({ length: padCount }, (_, i) => (
                            <div
                              key={`pad-${i}`}
                              className="rounded-[6px] border border-dashed border-[var(--border-strong)] bg-white/[0.02] px-1.5 py-2 text-center font-mono text-[9px] text-[var(--text-muted)]"
                            >
                              PAD
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                  {activeDecodeGroups.length === 0 && (
                    <p className="text-xs text-[var(--text-muted)]">No decode rows active — press Step or Play Replay.</p>
                  )}
                </div>
              </Card>
            )}
          </div>
        )}

        {/* Tab 2: Interactive Inference Pipeline */}
        {tab === 'pipeline' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
            <Card className="xl:col-span-8 space-y-3 overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Custom Qwen2 Forward Pass & Serving Pipeline</h2>
                <div className="flex items-center gap-1">
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setZoom((z) => Math.max(0.7, z - 0.15))} aria-label="Zoom out">
                    <ZoomOut className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="xs" onClick={() => setZoom(1)}>
                    {Math.round(zoom * 100)}%
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setZoom((z) => Math.min(1.35, z + 0.15))} aria-label="Zoom in">
                    <ZoomIn className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setPipelineFull(true)} aria-label="Fullscreen diagram">
                    <Maximize2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <div className="overflow-auto rounded-[10px] border border-[var(--border)] bg-[var(--code-bg)] p-2">
                {pipelineSvg}
              </div>
            </Card>
            <Card className="xl:col-span-4 space-y-3">
              <Badge tone="accent">{selectedNode.module}</Badge>
              <h2 className="text-[18px] font-semibold">{selectedNode.label}</h2>
              <p className="text-sm leading-relaxed text-[var(--text-secondary)]">{selectedNode.desc}</p>
              <div className="space-y-2 border-t border-[var(--border)] pt-3 text-xs font-mono">
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)] font-sans">Input</span>
                  <span className="text-right text-[var(--text-primary)]">{selectedNode.input}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)] font-sans">Output</span>
                  <span className="text-right text-[var(--text-primary)]">{selectedNode.output}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--text-muted)] font-sans">Shape / Rule</span>
                  <span className="text-right text-[var(--chart-secondary)]">{selectedNode.shape}</span>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* Tab 3: Request Scheduler */}
        {tab === 'scheduler' && (
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Bounded FIFO Admission Queue (Capacity: 64)</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Overflow beyond 64 waiting requests returns HTTP <code>429 Request queue full</code> immediately.
                </p>
              </div>
              <div className="flex gap-2">
                <Button variant="secondary" size="xs" onClick={() => enqueueRequests(1)}>+1 Request</Button>
                <Button variant="secondary" size="xs" onClick={() => enqueueRequests(8)}>+8 Burst</Button>
                <Button variant="primary" size="xs" onClick={stepSimulation}>Advance Iteration</Button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
              <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-elevated)]/60 p-3">
                <span className="block font-sans text-[10.5px] text-[var(--text-muted)]">Waiting Queue</span>
                <span className="text-lg font-semibold text-[var(--accent-hover)]">{queue.length} / 64</span>
              </div>
              <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-elevated)]/60 p-3">
                <span className="block font-sans text-[10.5px] text-[var(--text-muted)]">Active Batch</span>
                <span className="text-lg font-semibold text-[var(--chart-secondary)]">{activeCount} / 8</span>
              </div>
              <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-elevated)]/60 p-3">
                <span className="block font-sans text-[10.5px] text-[var(--text-muted)]">Free Slots</span>
                <span className="text-lg font-semibold text-[var(--success)]">{8 - activeCount}</span>
              </div>
              <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-elevated)]/60 p-3">
                <span className="block font-sans text-[10.5px] text-[var(--text-muted)]">Backpressure</span>
                <span className={cn('text-lg font-semibold', queue.length >= 64 ? 'text-[var(--error)]' : queue.length > 32 ? 'text-[var(--warning)]' : 'text-[var(--success)]')}>
                  {queue.length >= 64 ? 'HTTP 429' : queue.length > 32 ? 'High' : 'Healthy'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5 rounded-[10px] border border-[var(--border)] bg-[var(--code-bg)] p-3 min-h-[76px]">
              {queue.map((id, i) => (
                <div
                  key={id}
                  className="flex flex-col items-center justify-center rounded-[7px] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-2.5 py-1.5 font-mono text-[11px]"
                >
                  <span className="text-[var(--text-primary)] font-semibold">{id}</span>
                  <span className="text-[9px] text-[var(--text-muted)]">pos #{i + 1}</span>
                </div>
              ))}
              {queue.length === 0 && (
                <p className="m-auto text-xs text-[var(--text-muted)]">FIFO queue empty — click +8 Burst to simulate backpressure.</p>
              )}
            </div>
          </Card>
        )}

        {/* Tab 4: KV Cache Segments */}
        {tab === 'kvcache' && (
          <Card className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Per-Request Dynamic KV Cache Segments</h2>
                <p className="text-xs text-[var(--text-secondary)]">
                  Each active request owns a contiguous dynamic tensor pair per layer updated via <code>torch.cat</code>. PagedAttention is <strong>not</strong> implemented in this server.
                </p>
              </div>
              <Badge tone="teal">Total cached: {totalCachedTokens} tokens (~{(estKvBytes / (1024 * 1024)).toFixed(2)} MiB FP16)</Badge>
            </div>
            <div className="space-y-2.5">
              {slots
                .filter((s) => s.reqId !== null)
                .map((s) => {
                  const seqLen = s.promptLen + s.generated;
                  const maxWindow = INPUT_TOKENS + MAX_OUTPUT_TOKENS;
                  const promptPct = (s.promptLen / maxWindow) * 100;
                  const genPct = (s.generated / maxWindow) * 100;
                  return (
                    <div key={s.reqId} className="space-y-1">
                      <div className="flex justify-between font-mono text-[11px] tabular-nums">
                        <span className="text-[var(--text-primary)] font-medium">
                          {s.reqId} <span className="text-[var(--text-muted)]">({s.state})</span>
                        </span>
                        <span className="text-[var(--text-secondary)]">
                          {s.promptLen} prompt + {s.generated} gen = {seqLen} tok · [1, 2, {seqLen}, 64]
                        </span>
                      </div>
                      <div className="flex h-5 w-full rounded-[6px] border border-[var(--border)] bg-[var(--code-bg)] overflow-hidden p-0.5 gap-0.5">
                        <div
                          className="h-full rounded-l-[4px]"
                          style={{ width: `${Math.max(2, promptPct * 3)}%`, background: s.color }}
                          title={`Prefill prompt KV: ${s.promptLen} tokens`}
                        />
                        <div
                          className="h-full rounded-r-[4px] opacity-65"
                          style={{ width: `${Math.max(0.5, genPct * 3)}%`, background: s.color }}
                          title={`Decoded KV: ${s.generated} tokens`}
                        />
                      </div>
                    </div>
                  );
                })}
            </div>
          </Card>
        )}
      </div>

      <Modal open={pipelineFull} onClose={() => setPipelineFull(false)} title="Inference Pipeline (Fullscreen)" maxWidth="max-w-6xl">
        <div className="rounded-[10px] border border-[var(--border)] bg-[var(--code-bg)] p-4">{pipelineSvg}</div>
      </Modal>
    </div>
  );
}
