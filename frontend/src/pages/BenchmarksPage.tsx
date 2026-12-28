import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  ChartNoAxesCombined,
  CheckCircle2,
  Download,
  HardDrive,
  MemoryStick,
  Scale,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CPU_BENCHMARK_CAP2,
  CPU_PROFILE_THREADS,
  EXPERIMENT_TABLE_ROWS,
  MEMORY_EXPERIMENTS,
  RSS_TIMELINE_FIXED_2000,
  T4_CAP32_BEFORE_AFTER,
  T4_DEVICE_PEAK_GIB,
  T4_PREFIX_CAP8_VLLM,
} from '../data/benchmarkData';
import { downloadTextFile, toCsv } from '../utils/format';
import { Badge, Button, Card, DataSourceBadge, Modal, SegmentedControl, useToast } from '../components/ui';

type BenchTab = 'vllm' | 'scaling' | 'memory' | 'cpu' | 'table';

const TOOLTIP_STYLE = {
  backgroundColor: 'rgba(21, 24, 29, 0.96)',
  border: '1px solid #3A414D',
  borderRadius: '10px',
  fontSize: '12px',
  fontFamily: 'JetBrains Mono, monospace',
  color: '#F3F4F6',
};

export function BenchmarksPage() {
  const { pushToast } = useToast();
  const [tab, setTab] = useState<BenchTab>('vllm');
  const [methodOpen, setMethodOpen] = useState(false);
  const [sortAsc, setSortAsc] = useState(false);
  const [filterEngine, setFilterEngine] = useState<'all' | 'Custom' | 'vLLM'>('all');

  const sortedRows = useMemo(() => {
    const filtered = EXPERIMENT_TABLE_ROWS.filter((r) => filterEngine === 'all' || r.engine === filterEngine);
    return [...filtered].sort((a, b) => (sortAsc ? a.tokS - b.tokS : b.tokS - a.tokS));
  }, [filterEngine, sortAsc]);

  const handleExport = () => {
    const csv = toCsv(EXPERIMENT_TABLE_ROWS);
    downloadTextFile('infera-verified-benchmarks.csv', csv, 'text/csv;charset=utf-8');
    pushToast('Exported verified benchmarks CSV', 'success');
  };

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6">
      <div className="mx-auto max-w-[1440px] space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <ChartNoAxesCombined className="h-5 w-5 text-[var(--chart-secondary)]" />
              <h1 className="text-[22px] font-semibold tracking-tight">Benchmarks & Performance</h1>
              <DataSourceBadge mode="historical" />
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Verified measurements from <code>results/t4/</code> (Kaggle Tesla T4, FP16) and <code>results/</code> (Ryzen 7 8840HS, FP32). Output caps & revisions are never mixed.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" leftIcon={<BookOpen className="h-3.5 w-3.5" />} onClick={() => setMethodOpen(true)}>
              Methodology
            </Button>
            <Button variant="primary" size="sm" leftIcon={<Download className="h-3.5 w-3.5" />} onClick={handleExport}>
              Export CSV
            </Button>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
          {[
            ['Peak Custom (Cap 8)', '148.88', 'tok/s', 'Pre-fix · 32 clients · T4'],
            ['vLLM Ref (Cap 8)', '343.62', 'tok/s', '2.31× custom · 256 tokens'],
            ['Corrected Scaling', '4.91×', '1→32', '23.17 → 113.83 tok/s (cap 32)'],
            ['Stability Trade-off', '-19.3%', 'tok/s', 'vs 141.09 pre-fix @ 32 clients'],
            ['HTTP Parity', '384/384', 'pass', '+ 100/100 fixed-prompt pass'],
            ['Peak Sampled VRAM', '1.57', 'GiB', 'Custom vs 12.83 GiB vLLM'],
          ].map(([label, val, unit, sub]) => (
            <Card key={label} className="p-3.5 space-y-1">
              <p className="text-[11px] font-medium text-[var(--text-secondary)]">{label}</p>
              <div className="flex items-baseline gap-1 font-mono tabular-nums">
                <span className="text-[22px] font-semibold text-[var(--text-primary)]">{val}</span>
                <span className="text-[11px] text-[var(--chart-secondary)]">{unit}</span>
              </div>
              <p className="text-[10px] text-[var(--text-muted)]">{sub}</p>
            </Card>
          ))}
        </div>

        <SegmentedControl<BenchTab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'vllm', label: 'Custom vs vLLM (Cap 8)', icon: <Scale className="h-3.5 w-3.5" /> },
            { value: 'scaling', label: 'Pre-Fix vs Post-Fix (Cap 32)', icon: <CheckCircle2 className="h-3.5 w-3.5" /> },
            { value: 'memory', label: 'Memory Investigation', icon: <MemoryStick className="h-3.5 w-3.5" /> },
            { value: 'cpu', label: 'CPU Fallback & Profiling', icon: <HardDrive className="h-3.5 w-3.5" /> },
            { value: 'table', label: 'All Verified Runs', icon: <ArrowUpDown className="h-3.5 w-3.5" /> },
          ]}
        />

        {tab === 'vllm' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Throughput: Custom vs vLLM (T4 FP16, Cap 8)</h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  All 18 trials emitted 256 tokens. Collected <strong>before</strong> CUDA decode-group parity fix (#42).
                </p>
              </div>
              <div className="h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={T4_PREFIX_CAP8_VLLM}>
                    <CartesianGrid stroke="rgba(137,147,164,0.14)" strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fill: '#8993A4', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#8993A4', fontSize: 11 }} unit=" t/s" />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="customTokS" name="Custom Engine (tok/s)" fill="#818CF8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="vllmTokS" name="vLLM 0.11.0 (tok/s)" fill="#2DD4BF" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Device Peak VRAM Policy Comparison (GiB)</h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  vLLM pre-allocates KV pools (<code>gpu_memory_utilization=0.8</code>); custom server allocates dynamically per request.
                </p>
              </div>
              <div className="h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={T4_DEVICE_PEAK_GIB}>
                    <CartesianGrid stroke="rgba(137,147,164,0.14)" strokeDasharray="3 3" />
                    <XAxis dataKey="cap" tick={{ fill: '#8993A4', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#8993A4', fontSize: 11 }} unit=" GiB" />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="customGiB" name="Custom (GiB)" fill="#818CF8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="vllmGiB" name="vLLM (GiB)" fill="#A78BFA" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        )}

        {tab === 'scaling' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Before vs After CUDA Parity Fix (Cap 32, 894 tokens)</h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Fixed 8-row decode buckets eliminate FP16 tie flips (384/384 HTTP match) at a transparent 19.3% 32-client throughput cost.
                </p>
              </div>
              <div className="h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={T4_CAP32_BEFORE_AFTER}>
                    <CartesianGrid stroke="rgba(137,147,164,0.14)" strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fill: '#8993A4', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#8993A4', fontSize: 11 }} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="earlierTokS" name="Earlier Dynamic Batch (tok/s)" fill="#64748B" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="fixedTokS" name="Corrected 8-Row Buckets (tok/s)" fill="#2DD4BF" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card className="space-y-3">
              <h2 className="text-sm font-semibold">P95 Latency & Mean TTFT (Corrected Cap 32)</h2>
              <div className="h-[270px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={T4_CAP32_BEFORE_AFTER}>
                    <CartesianGrid stroke="rgba(137,147,164,0.14)" strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fill: '#8993A4', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#8993A4', fontSize: 11 }} unit="s" />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line type="monotone" dataKey="earlierP95S" name="Earlier P95 (s)" stroke="#818CF8" strokeWidth={2} />
                    <Line type="monotone" dataKey="fixedP95S" name="Corrected P95 (s)" stroke="#FBBF24" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">
                8 clients achieved <strong>112.31 tok/s</strong> (nearly identical to 32 clients at 113.83 tok/s) with far lower P95 latency (2.21 s vs 7.81 s).
              </p>
            </Card>
          </div>
        )}

        {tab === 'memory' && (
          <div className="space-y-4">
            <Card className="space-y-3">
              <div>
                <h2 className="text-sm font-semibold">Fixed Worker 2,000-Call RSS & CUDA Allocation Timeline</h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  CUDA allocated stayed pinned at 1,013,360,640 bytes (966.4 MiB) with 0 live KV layers at every checkpoint. Strict zero RSS growth is <strong>not</strong> claimed (+48 KiB over calls 1,001–2,000).
                </p>
              </div>
              <div className="h-[240px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={RSS_TIMELINE_FIXED_2000}>
                    <CartesianGrid stroke="rgba(137,147,164,0.14)" strokeDasharray="3 3" />
                    <XAxis dataKey="calls" tick={{ fill: '#8993A4', fontSize: 11 }} />
                    <YAxis yAxisId="left" width={82} domain={[1869, 1872]} tick={{ fill: '#8993A4', fontSize: 11 }} tickFormatter={(v: number) => `${v.toFixed(1)} MiB`} />
                    <YAxis yAxisId="right" width={76} orientation="right" domain={[965, 968]} tick={{ fill: '#2DD4BF', fontSize: 11 }} tickFormatter={(v: number) => `${v.toFixed(1)} MiB`} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line yAxisId="left" type="monotone" dataKey="rssMiB" name="Host RSS (MiB)" stroke="#818CF8" strokeWidth={2.2} />
                    <Line yAxisId="right" type="monotone" dataKey="cudaMiB" name="CUDA Allocated (MiB)" stroke="#2DD4BF" strokeWidth={2.2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[var(--text-muted)]">
                  <tr>
                    <th className="py-2 pr-3">Experiment</th>
                    <th className="py-2 px-3">Calls</th>
                    <th className="py-2 px-3">Retained Requests</th>
                    <th className="py-2 px-3">Threads</th>
                    <th className="py-2 px-3">RSS Increase</th>
                    <th className="py-2 pl-3">Engineering Finding</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {MEMORY_EXPERIMENTS.map((m) => (
                    <tr key={m.worker} className="border-t border-[var(--border)]">
                      <td className="py-2 pr-3 font-sans font-medium text-[var(--text-primary)]">{m.worker}</td>
                      <td className="py-2 px-3">{m.calls.toLocaleString()}</td>
                      <td className="py-2 px-3">
                        <Badge tone={m.retained === 0 ? 'success' : 'warning'}>{m.retained}</Badge>
                      </td>
                      <td className="py-2 px-3">{m.threads}</td>
                      <td className="py-2 px-3 text-[var(--accent-hover)]">+{m.rssIncreaseKiB.toLocaleString()} KiB</td>
                      <td className="py-2 pl-3 font-sans text-[var(--text-secondary)]">{m.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          </div>
        )}

        {tab === 'cpu' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="space-y-3">
              <h2 className="text-sm font-semibold">Windows CPU Fallback (Ryzen 7 8840HS, FP32, Cap 2)</h2>
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={CPU_BENCHMARK_CAP2}>
                    <CartesianGrid stroke="rgba(137,147,164,0.14)" strokeDasharray="3 3" />
                    <XAxis dataKey="label" tick={{ fill: '#8993A4', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#8993A4', fontSize: 11 }} unit=" t/s" />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Bar dataKey="tokS" name="Throughput (tok/s)" fill="#60A5FA" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">
                HF Transformers serial reference vs custom cached path (cap 4): HF 5.16 tok/s vs Custom 4.65 tok/s median; all token IDs matched.
              </p>
            </Card>
            <Card className="space-y-3">
              <h2 className="text-sm font-semibold">OMP_NUM_THREADS Prefill vs Decode Profile (ms)</h2>
              <div className="h-[250px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={CPU_PROFILE_THREADS}>
                    <CartesianGrid stroke="rgba(137,147,164,0.14)" strokeDasharray="3 3" />
                    <XAxis dataKey="threads" tick={{ fill: '#8993A4', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#8993A4', fontSize: 11 }} unit=" ms" />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="prefillMs" name="Prefill (ms)" fill="#818CF8" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="decodeMs" name="Decode (ms)" fill="#2DD4BF" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
        )}

        {tab === 'table' && (
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl
                size="xs"
                value={filterEngine}
                onChange={setFilterEngine}
                options={[
                  { value: 'all', label: 'All Engines' },
                  { value: 'Custom', label: 'Custom' },
                  { value: 'vLLM', label: 'vLLM' },
                ]}
              />
              <Button variant="secondary" size="xs" leftIcon={<ArrowUpDown className="h-3 w-3" />} onClick={() => setSortAsc((v) => !v)}>
                Sort tok/s {sortAsc ? '↑' : '↓'}
              </Button>
            </div>
            <div className="overflow-x-auto rounded-[10px] border border-[var(--border)]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-2">Run ID</th>
                    <th className="px-3 py-2">Engine</th>
                    <th className="px-3 py-2">Revision</th>
                    <th className="px-3 py-2">Cap</th>
                    <th className="px-3 py-2">Clients</th>
                    <th className="px-3 py-2">Tokens</th>
                    <th className="px-3 py-2">tok/s</th>
                    <th className="px-3 py-2">TTFT (ms)</th>
                    <th className="px-3 py-2">P95 (s)</th>
                    <th className="px-3 py-2">Parity</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {sortedRows.map((r) => (
                    <tr key={r.id} className="border-t border-[var(--border)] hover:bg-[var(--surface-hover)]/50">
                      <td className="px-3 py-2 text-[var(--accent-hover)]">{r.id}</td>
                      <td className="px-3 py-2 font-sans">{r.engine}</td>
                      <td className="px-3 py-2 text-[var(--text-muted)]">{r.revision}</td>
                      <td className="px-3 py-2">{r.cap}</td>
                      <td className="px-3 py-2">{r.clients}</td>
                      <td className="px-3 py-2">{r.tokens}</td>
                      <td className="px-3 py-2 font-semibold text-[var(--chart-secondary)]">{r.tokS.toFixed(2)}</td>
                      <td className="px-3 py-2">{r.ttftMs.toFixed(1)}</td>
                      <td className="px-3 py-2">{r.p95S.toFixed(3)}</td>
                      <td className="px-3 py-2 font-sans">
                        <Badge tone={r.parity.includes('Pass') ? 'success' : r.parity.includes('dup') ? 'warning' : 'neutral'}>
                          {r.parity}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>

      <Modal open={methodOpen} onClose={() => setMethodOpen(false)} title="Benchmark Methodology & Caveats" maxWidth="max-w-lg">
        <div className="space-y-3 text-xs leading-relaxed text-[var(--text-secondary)]">
          <p>
            <strong>Hardware:</strong> Kaggle single Tesla T4 (15,360 MiB), driver 580.178.04, PyTorch 2.8.0+cu128, Transformers 4.57.3, vLLM 0.11.0, FP16.
          </p>
          <p>
            <strong>Counting difference:</strong> Custom counts streamed tokens excluding EOS. vLLM reports completion usage. Cap 8 is the cleanest apples-to-apples comparison (256 tokens in every trial).
          </p>
          <p>
            <strong>Honesty note:</strong> Medians are computed independently across 3 repeats per column. Pre-fix and post-fix custom runs remain clearly separated.
          </p>
        </div>
      </Modal>
    </div>
  );
}
