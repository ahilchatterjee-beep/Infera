import { spaceMode } from '../api/space';
import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Clock,
  Cpu,
  Download,
  Gauge,
  HardDrive,
  LayoutDashboard,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  Server,
  Table as TableIcon,
  Zap,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RECORDED_TRACE_METRICS } from '../data/demoTraces';
import { useInfera } from '../state/store';
import type { TelemetrySample } from '../types/infera';
import { cn } from '../utils/cn';
import { downloadTextFile, formatNumber, toCsv } from '../utils/format';
import { Badge, Button, Card, DataSourceBadge, Drawer, Modal, SegmentedControl, useToast } from '../components/ui';

type DashTab = 'overview' | 'performance' | 'hardware' | 'requests' | 'errors';

function buildEducationalSimSeries(): TelemetrySample[] {
  const now = Date.now();
  return Array.from({ length: 24 }, (_, i) => {
    const t = now - (23 - i) * 5000;
    const wave = Math.sin(i * 0.45) * 18 + Math.cos(i * 0.28) * 10;
    const active = Math.max(1, Math.min(8, Math.round(4 + Math.sin(i * 0.4) * 3)));
    const queued = Math.max(0, Math.round(3 + Math.sin(i * 0.35 - 1) * 5));
    return {
      timestamp: t,
      label: new Date(t).toLocaleTimeString([], { hour12: false, minute: '2-digit', second: '2-digit' }),
      lifetimeTokS: Math.max(12, 82 + wave * 0.5),
      rollingTokS: Math.max(18, 96 + wave),
      activeRequests: active,
      queueLength: queued,
      meanTtftMs: Math.round(115 + Math.max(0, queued) * 32 + Math.sin(i * 0.5) * 18),
      completed: 140 + i * 3,
      failed: i > 17 ? 1 : 0,
      cancelled: i > 10 ? 2 : 1,
      generatedTokens: 4200 + i * 165,
      source: 'simulated',
    };
  });
}

function KpiCard({
  label,
  value,
  unit,
  icon,
  tone = 'neutral',
  hint,
  sparkData,
}: {
  label: string;
  value: string;
  unit?: string;
  icon: React.ReactNode;
  tone?: 'neutral' | 'teal' | 'accent' | 'warning' | 'error' | 'success';
  hint?: string;
  sparkData?: number[];
}) {
  const accentColor =
    tone === 'teal'
      ? 'var(--chart-secondary)'
      : tone === 'accent'
      ? 'var(--accent)'
      : tone === 'warning'
      ? 'var(--warning)'
      : tone === 'error'
      ? 'var(--error)'
      : tone === 'success'
      ? 'var(--success)'
      : 'var(--text-muted)';

  return (
    <Card className="flex flex-col justify-between gap-2.5 p-3.5 hover:border-[var(--border-strong)]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-medium text-[var(--text-secondary)]">{label}</span>
        <span style={{ color: accentColor }}>{icon}</span>
      </div>
      <div className="flex items-end justify-between gap-2">
        <div className="min-w-0">
          <span className="font-mono text-[26px] font-semibold leading-none tracking-tight tabular-nums text-[var(--text-primary)]">
            {value}
          </span>
          {unit && <span className="ml-1.5 font-mono text-[11px] text-[var(--text-muted)]">{unit}</span>}
        </div>
        {sparkData && sparkData.length > 2 && (
          <svg width="64" height="24" className="shrink-0 overflow-visible" aria-hidden="true">
            <polyline
              fill="none"
              stroke={accentColor}
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={sparkData
                .map((v, idx) => {
                  const max = Math.max(...sparkData, 1);
                  const min = Math.min(...sparkData, 0);
                  const x = (idx / (sparkData.length - 1)) * 64;
                  const y = 22 - ((v - min) / Math.max(1, max - min)) * 18;
                  return `${x.toFixed(1)},${y.toFixed(1)}`;
                })
                .join(' ')}
            />
          </svg>
        )}
      </div>
      {hint && <p className="text-[10.5px] text-[var(--text-muted)] leading-snug">{hint}</p>}
    </Card>
  );
}

const TOOLTIP_STYLE = {
  backgroundColor: 'rgba(21, 24, 29, 0.96)',
  border: '1px solid #3A414D',
  borderRadius: '10px',
  fontSize: '12px',
  fontFamily: 'JetBrains Mono, monospace',
  color: '#F3F4F6',
};

export function DashboardPage() {
  const {
    connectionStatus,
    serverMetrics,
    telemetryHistory,
    metricsPaused,
    setMetricsPaused,
    refreshMetrics,
  } = useInfera();
  const { pushToast } = useToast();

  const [tab, setTab] = useState<DashTab>('overview');
  const [range, setRange] = useState<'1m' | '5m' | '15m' | '1h' | 'session'>('5m');
  const [showSimPreview, setShowSimPreview] = useState(connectionStatus !== 'connected');
  const [showTableId, setShowTableId] = useState<string | null>(null);
  const [expandedChart, setExpandedChart] = useState<'throughput' | 'queue' | 'latency' | null>(null);
  const [selectedReqId, setSelectedReqId] = useState<string | null>(null);

  const isLive = connectionStatus === 'connected' && serverMetrics !== null;
  const activeMode = isLive ? 'live' : showSimPreview ? 'simulated' : 'replay';

  const series = useMemo(() => {
    if (isLive && telemetryHistory.length > 0) return telemetryHistory;
    if (showSimPreview) return buildEducationalSimSeries();
    return [];
  }, [isLive, telemetryHistory, showSimPreview]);

  const metrics = isLive
    ? serverMetrics
    : showSimPreview && series.length
    ? {
        completed: series[series.length - 1].completed,
        failed: series[series.length - 1].failed,
        cancelled: series[series.length - 1].cancelled,
        generated_tokens: series[series.length - 1].generatedTokens,
        tokens_per_second: series[series.length - 1].lifetimeTokS,
        mean_ttft_seconds: (series[series.length - 1].meanTtftMs ?? 0) / 1000,
        queue_length: series[series.length - 1].queueLength,
        active_requests: series[series.length - 1].activeRequests,
      }
    : RECORDED_TRACE_METRICS;

  const avgRolling = series.length ? series.reduce((a, b) => a + b.rollingTokS, 0) / series.length : 0;

  const sampleRequests = useMemo(
    () => [
      { id: 'req-4029', status: 'Completed', submitted: '18:01:42', inTok: 28, genTok: 32, maxTok: 32, ttftMs: 41, latMs: 1120, tokS: 29.6, reason: 'length' },
      { id: 'req-4031', status: 'Completed', submitted: '18:01:48', inTok: 19, genTok: 7, maxTok: 32, ttftMs: 36, latMs: 290, tokS: 27.4, reason: 'stop' },
      { id: 'req-4032', status: 'Cancelled', submitted: '18:01:55', inTok: 46, genTok: 12, maxTok: 128, ttftMs: 52, latMs: 440, tokS: 30.8, reason: 'cancelled' },
      { id: 'req-4034', status: 'Failed', submitted: '18:02:04', inTok: 1090, genTok: 0, maxTok: 32, ttftMs: null, latMs: 14, tokS: null, reason: 'http_413' },
    ],
    []
  );

  const exportCsv = () => {
    const csv = toCsv(
      series.map((s) => ({
        time: s.label,
        source: s.source,
        lifetime_tok_s: s.lifetimeTokS.toFixed(2),
        rolling_tok_s: s.rollingTokS.toFixed(2),
        active_requests: s.activeRequests,
        queue_length: s.queueLength,
        mean_ttft_ms: s.meanTtftMs ?? '',
        generated_tokens: s.generatedTokens,
      }))
    );
    downloadTextFile('infera-telemetry.csv', csv, 'text/csv;charset=utf-8');
    pushToast('Telemetry exported as CSV', 'success');
  };

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6">
      <div className="mx-auto max-w-[1440px] space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <LayoutDashboard className="h-5 w-5 text-[var(--chart-secondary)]" />
              <h1 className="text-[22px] font-semibold tracking-tight">Inference Dashboard</h1>
              <DataSourceBadge mode={activeMode} />
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              {isLive
                ? 'Polling GET /metrics every 2.5s. Lifetime throughput includes server idle time; rolling tok/s measures interval deltas.'
                : showSimPreview
                ? spaceMode ? 'Simulated preview. ZeroGPU does not expose server metrics.' : 'Showing illustrative client-side telemetry preview because the local server is offline. Never mistaken for live metrics.'
                : spaceMode ? 'Recorded snapshot from demo/trace.json. ZeroGPU does not expose server metrics.' : 'Showing verbatim snapshot from demo/trace.json (3 requests, 57 tokens). Connect localhost:8000 for live polling.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!isLive && (
              <Button
                variant={showSimPreview ? 'tertiary' : 'secondary'}
                size="xs"
                onClick={() => setShowSimPreview((v) => !v)}
              >
                {showSimPreview ? 'Show demo/trace.json snapshot' : 'Preview simulated charts'}
              </Button>
            )}
            <SegmentedControl
              size="xs"
              value={range}
              onChange={setRange}
              options={[
                { value: '1m', label: '1m' },
                { value: '5m', label: '5m' },
                { value: '15m', label: '15m' },
                { value: '1h', label: '1h' },
                { value: 'session', label: 'Session' },
              ]}
            />
            <Button
              variant="secondary"
              size="xs"
              leftIcon={metricsPaused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
              onClick={() => setMetricsPaused(!metricsPaused)}
            >
              {metricsPaused ? 'Resume' : 'Pause'}
            </Button>
            <Button variant="secondary" size="xs" leftIcon={<RefreshCw className="h-3 w-3" />} onClick={() => void refreshMetrics()}>
              Refresh
            </Button>
            <Button
              variant="secondary"
              size="xs"
              disabled={!series.length}
              leftIcon={<Download className="h-3 w-3" />}
              onClick={exportCsv}
            >
              CSV
            </Button>
          </div>
        </div>

        {/* Sub-tabs */}
        <SegmentedControl<DashTab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'overview', label: 'Overview', icon: <Activity className="h-3.5 w-3.5" /> },
            { value: 'performance', label: 'Performance', icon: <Gauge className="h-3.5 w-3.5" /> },
            { value: 'hardware', label: 'Hardware', icon: <Cpu className="h-3.5 w-3.5" /> },
            { value: 'requests', label: 'Requests', icon: <TableIcon className="h-3.5 w-3.5" /> },
            { value: 'errors', label: 'Errors', icon: <AlertTriangle className="h-3.5 w-3.5" /> },
          ]}
        />

        {(tab === 'overview' || tab === 'performance') && (
          <>
            {/* Primary 6 KPI Cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
              <KpiCard
                label="Requests Completed"
                value={formatNumber(metrics.completed)}
                icon={<Server className="h-4 w-4" />}
                tone="success"
                sparkData={series.map((s) => s.completed)}
                hint="GET /metrics: completed"
              />
              <KpiCard
                label="Active Requests"
                value={String(metrics.active_requests)}
                unit="/ 8"
                icon={<Activity className="h-4 w-4" />}
                tone="accent"
                sparkData={series.map((s) => s.activeRequests)}
                hint="Batch slots occupied"
              />
              <KpiCard
                label="Queue Depth"
                value={String(metrics.queue_length)}
                unit="/ 64"
                icon={<Clock className="h-4 w-4" />}
                tone={metrics.queue_length > 32 ? 'warning' : 'neutral'}
                sparkData={series.map((s) => s.queueLength)}
                hint="FIFO waiting requests"
              />
              <KpiCard
                label="Token Throughput"
                value={formatNumber(metrics.tokens_per_second, 1)}
                unit="tok/s"
                icon={<Zap className="h-4 w-4" />}
                tone="teal"
                sparkData={series.map((s) => s.rollingTokS)}
                hint="Process lifetime avg"
              />
              <KpiCard
                label="Mean TTFT"
                value={metrics.mean_ttft_seconds !== null ? formatNumber(metrics.mean_ttft_seconds * 1000, 0) : '—'}
                unit={metrics.mean_ttft_seconds !== null ? 'ms' : ''}
                icon={<Gauge className="h-4 w-4" />}
                tone="accent"
                sparkData={series.map((s) => s.meanTtftMs ?? 0)}
                hint="Includes queue wait"
              />
              <KpiCard
                label="Generated Tokens"
                value={formatNumber(metrics.generated_tokens)}
                icon={<BarChart3 className="h-4 w-4" />}
                tone="teal"
                sparkData={series.map((s) => s.generatedTokens)}
                hint="Excluding EOS"
              />
            </div>

            {/* Secondary KPI Row */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
              <KpiCard label="Total Requests" value={formatNumber(metrics.completed + metrics.failed + metrics.cancelled)} icon={<Server className="h-3.5 w-3.5" />} />
              <KpiCard label="Failed Requests" value={formatNumber(metrics.failed)} tone={metrics.failed > 0 ? 'error' : 'neutral'} icon={<AlertTriangle className="h-3.5 w-3.5" />} />
              <KpiCard label="Cancelled" value={formatNumber(metrics.cancelled)} tone="warning" icon={<Pause className="h-3.5 w-3.5" />} />
              <KpiCard label="Batch Occupancy" value={`${Math.round((metrics.active_requests / 8) * 100)}%`} tone="accent" icon={<Cpu className="h-3.5 w-3.5" />} />
              <KpiCard label="Server Uptime" value="—" hint="Not exposed by /metrics" icon={<Clock className="h-3.5 w-3.5" />} />
              <KpiCard label="Memory Usage" value="—" hint="Requires backend ext." icon={<HardDrive className="h-3.5 w-3.5" />} />
            </div>

            {/* Main Charts */}
            <Card className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Token Throughput Timeline (tok/s)</h2>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Teal = interval delta estimate (rolling) · Indigo = process-lifetime average reported by GET /metrics
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="xs"
                    leftIcon={<TableIcon className="h-3 w-3" />}
                    onClick={() => setShowTableId(showTableId === 'throughput' ? null : 'throughput')}
                  >
                    Table
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7"
                    aria-label="Expand throughput chart"
                    onClick={() => setExpandedChart('throughput')}
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              {series.length > 0 ? (
                <div className="h-[260px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={series}>
                      <defs>
                        <linearGradient id="inferaTealArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#2DD4BF" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="#2DD4BF" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="inferaIndigoArea" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#818CF8" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#818CF8" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="rgba(137,147,164,0.14)" strokeDasharray="3 3" />
                      <XAxis dataKey="label" tick={{ fill: '#8993A4', fontSize: 11 }} />
                      <YAxis tick={{ fill: '#8993A4', fontSize: 11 }} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <ReferenceLine y={avgRolling} stroke="#2DD4BF" strokeDasharray="4 4" strokeOpacity={0.5} />
                      <Area type="monotone" dataKey="rollingTokS" name="Rolling tok/s" stroke="#2DD4BF" strokeWidth={2} fill="url(#inferaTealArea)" />
                      <Area type="monotone" dataKey="lifetimeTokS" name="Lifetime avg tok/s" stroke="#818CF8" strokeWidth={2} fill="url(#inferaIndigoArea)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <div className="flex h-[200px] items-center justify-center rounded-[10px] border border-dashed border-[var(--border-strong)] text-xs text-[var(--text-muted)]">
                  Enable simulated preview to render time-series charts.
                </div>
              )}

              {showTableId === 'throughput' && series.length > 0 && (
                <div className="max-h-48 overflow-auto rounded-[8px] border border-[var(--border)]">
                  <table className="w-full text-left font-mono text-[11px] tabular-nums">
                    <thead className="bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                      <tr>
                        <th className="px-3 py-1.5">Time</th>
                        <th className="px-3 py-1.5">Rolling tok/s</th>
                        <th className="px-3 py-1.5">Lifetime tok/s</th>
                        <th className="px-3 py-1.5">Source</th>
                      </tr>
                    </thead>
                    <tbody>
                      {series.map((s) => (
                        <tr key={s.timestamp} className="border-t border-[var(--border)]">
                          <td className="px-3 py-1">{s.label}</td>
                          <td className="px-3 py-1 text-[var(--chart-secondary)]">{s.rollingTokS.toFixed(1)}</td>
                          <td className="px-3 py-1 text-[var(--accent-hover)]">{s.lifetimeTokS.toFixed(1)}</td>
                          <td className="px-3 py-1">{s.source}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Active Requests & Waiting Queue</h2>
                  <Badge tone="neutral">Cap: 8 / 64</Badge>
                </div>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={series}>
                      <CartesianGrid stroke="rgba(137,147,164,0.14)" strokeDasharray="3 3" />
                      <XAxis dataKey="label" tick={{ fill: '#8993A4', fontSize: 10 }} />
                      <YAxis tick={{ fill: '#8993A4', fontSize: 10 }} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Bar dataKey="activeRequests" name="Active (max 8)" fill="#818CF8" radius={[3, 3, 0, 0]} />
                      <Bar dataKey="queueLength" name="Queued (max 64)" fill="#2DD4BF" radius={[3, 3, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Mean TTFT Trend (ms)</h2>
                  <Badge tone="neutral">P50/P95/P99: Future</Badge>
                </div>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={series}>
                      <CartesianGrid stroke="rgba(137,147,164,0.14)" strokeDasharray="3 3" />
                      <XAxis dataKey="label" tick={{ fill: '#8993A4', fontSize: 10 }} />
                      <YAxis tick={{ fill: '#8993A4', fontSize: 10 }} />
                      <Tooltip contentStyle={TOOLTIP_STYLE} />
                      <Line type="monotone" dataKey="meanTtftMs" name="Mean TTFT (ms)" stroke="#A78BFA" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          </>
        )}

        {tab === 'hardware' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-[var(--chart-secondary)]" />
                  <h2 className="text-sm font-semibold">CPU & Host Memory</h2>
                </div>
                <DataSourceBadge mode="unavailable" />
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Live host CPU %, core utilization, and resident RSS are not exposed by the current <code>GET /metrics</code> endpoint.
              </p>
              <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-elevated)]/60 p-3 text-xs space-y-1.5">
                <p className="font-medium text-[var(--text-primary)]">Verified historical reference (results/README.md)</p>
                <p className="font-mono text-[var(--text-muted)]">Ryzen 7 8840HS · PyTorch 2.8.0 · FP32 · OMP_NUM_THREADS=4</p>
                <p className="font-mono text-[var(--text-muted)]">RSS after 500 seq. calls: 2,334.2 → 2,338.9 MiB (+4.54 MiB)</p>
              </div>
            </Card>
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <HardDrive className="h-4 w-4 text-[var(--accent)]" />
                  <h2 className="text-sm font-semibold">CUDA / GPU Telemetry</h2>
                </div>
                <Badge tone="neutral">CPU-only mode healthy</Badge>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                CPU inference supports FP32 and BF16. GPU telemetry is unavailable in CPU mode.
              </p>
              <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-elevated)]/60 p-3 text-xs space-y-1.5">
                <p className="font-medium text-[var(--text-primary)]">Verified historical T4 reference (results/t4/device.csv)</p>
                <p className="font-mono text-[var(--text-muted)]">Tesla T4 · 15,360 MiB VRAM · Driver 580.178.04 · FP16</p>
                <p className="font-mono text-[var(--text-muted)]">Peak sampled: 1.57 GiB (custom) vs 12.83 GiB (vLLM) at cap 32</p>
              </div>
            </Card>
          </div>
        )}

        {tab === 'requests' && (
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold">Request Monitoring Table</h2>
                <DataSourceBadge mode="future" />
              </div>
              <span className="text-[11px] text-[var(--text-muted)]">
                Per-request listing requires a backend extension. Showing illustrative schema rows (no prompt contents shown).
              </span>
            </div>
            <div className="hidden md:block overflow-x-auto rounded-[10px] border border-[var(--border)]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                  <tr>
                    <th className="px-3 py-2">Request ID</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Submitted</th>
                    <th className="px-3 py-2">In / Out / Max</th>
                    <th className="px-3 py-2">TTFT</th>
                    <th className="px-3 py-2">Latency</th>
                    <th className="px-3 py-2">Throughput</th>
                    <th className="px-3 py-2">Finish</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular-nums">
                  {sampleRequests.map((r) => (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedReqId(r.id)}
                      className="border-t border-[var(--border)] hover:bg-[var(--surface-hover)]/60 cursor-pointer"
                    >
                      <td className="px-3 py-2 text-[var(--accent-hover)]">{r.id}</td>
                      <td className="px-3 py-2">
                        <Badge tone={r.status === 'Completed' ? 'success' : r.status === 'Cancelled' ? 'warning' : 'error'}>
                          {r.status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-[var(--text-muted)]">{r.submitted}</td>
                      <td className="px-3 py-2">{r.inTok} / {r.genTok} / {r.maxTok}</td>
                      <td className="px-3 py-2">{r.ttftMs !== null ? `${r.ttftMs} ms` : '—'}</td>
                      <td className="px-3 py-2">{r.latMs} ms</td>
                      <td className="px-3 py-2 text-[var(--chart-secondary)]">{r.tokS ? `${r.tokS} tok/s` : '—'}</td>
                      <td className="px-3 py-2">{r.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Mobile card layout */}
            <div className="space-y-2 md:hidden">
              {sampleRequests.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setSelectedReqId(r.id)}
                  className="w-full rounded-[10px] border border-[var(--border)] bg-[var(--surface-elevated)]/60 p-3 text-left space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-[var(--accent-hover)]">{r.id}</span>
                    <Badge tone={r.status === 'Completed' ? 'success' : r.status === 'Cancelled' ? 'warning' : 'error'}>
                      {r.status}
                    </Badge>
                  </div>
                  <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                    {r.genTok}/{r.maxTok} tok · {r.ttftMs ?? '—'} ms TTFT · {r.latMs} ms total
                  </p>
                </button>
              ))}
            </div>
          </Card>
        )}

        {tab === 'errors' && (
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Error Rate & Failed Requests</h2>
              <Badge tone={metrics.failed > 0 ? 'warning' : 'success'}>
                {metrics.failed === 0 ? 'Healthy · 0 failures' : `${metrics.failed} failed`}
              </Badge>
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Error rate across total completed + failed + cancelled requests:{' '}
              <span className={cn('font-mono font-semibold tabular-nums', metrics.failed > 0 ? 'text-[var(--warning)]' : 'text-[var(--success)]')}>
                {formatNumber(
                  (metrics.failed / Math.max(1, metrics.completed + metrics.failed + metrics.cancelled)) * 100,
                  2
                )}
                %
              </span>
            </p>
            <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-elevated)]/60 p-3.5 text-xs text-[var(--text-muted)]">
              Common HTTP rejection codes handled gracefully by the frontend client: <code>413</code> prompt too long, <code>422</code> invalid parameters, <code>429</code> queue full (64 max), <code>503</code> worker unavailable.
            </div>
          </Card>
        )}
      </div>

      {/* Expanded Chart Modal */}
      <Modal
        open={!!expandedChart}
        onClose={() => setExpandedChart(null)}
        title="Token Throughput (Expanded View)"
        maxWidth="max-w-5xl"
      >
        <div className="h-[420px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={series}>
              <CartesianGrid stroke="rgba(137,147,164,0.16)" strokeDasharray="3 3" />
              <XAxis dataKey="label" tick={{ fill: '#8993A4', fontSize: 11 }} />
              <YAxis tick={{ fill: '#8993A4', fontSize: 11 }} />
              <Tooltip contentStyle={TOOLTIP_STYLE} />
              <Area type="monotone" dataKey="rollingTokS" name="Rolling tok/s" stroke="#2DD4BF" strokeWidth={2.2} fill="#2DD4BF" fillOpacity={0.18} />
              <Area type="monotone" dataKey="lifetimeTokS" name="Lifetime tok/s" stroke="#818CF8" strokeWidth={2.2} fill="#818CF8" fillOpacity={0.12} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Modal>

      {/* Request Details Drawer */}
      <Drawer
        open={!!selectedReqId}
        onClose={() => setSelectedReqId(null)}
        title={`Request ${selectedReqId ?? ''}`}
        subtitle="Illustrative per-request schema preview"
      >
        <div className="space-y-3 text-xs">
          <DataSourceBadge mode="future" />
          <p className="text-[var(--text-secondary)]">
            Prompt contents are intentionally hidden by default in monitoring views. Add a backend <code>GET /requests/{'{id}'}</code> endpoint to inspect live request timelines.
          </p>
        </div>
      </Drawer>
    </div>
  );
}
