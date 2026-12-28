import { useEffect, useState } from 'react';
import { Braces, Pause, Play, RotateCcw } from 'lucide-react';
import { RECORDED_RUNS, recordedRunToTokenEvents } from '../data/demoTraces';
import { useInfera } from '../state/store';
import { cn } from '../utils/cn';
import { Badge, Button, Card, DataSourceBadge, SegmentedControl } from '../components/ui';

const CHIP_PALETTES = [
  'border-teal-400/40 bg-teal-400/12 text-teal-200',
  'border-indigo-400/40 bg-indigo-400/14 text-indigo-200',
  'border-sky-400/40 bg-sky-400/12 text-sky-200',
  'border-violet-400/40 bg-violet-400/14 text-violet-200',
  'border-emerald-400/40 bg-emerald-400/12 text-emerald-200',
];

const CHIP_PALETTES_LIGHT = [
  'border-teal-600/30 bg-teal-500/10 text-teal-900',
  'border-indigo-600/30 bg-indigo-500/10 text-indigo-900',
  'border-sky-600/30 bg-sky-500/10 text-sky-900',
  'border-violet-600/30 bg-violet-500/10 text-violet-900',
  'border-emerald-600/30 bg-emerald-500/10 text-emerald-900',
];

export function TokenInspectorPage() {
  const { inspectedTokens, setInspectedTokens, resolvedTheme } = useInfera();
  const [selectedIdx, setSelectedIdx] = useState(Math.min(3, Math.max(0, inspectedTokens.tokens.length - 1)));
  const [playing, setPlaying] = useState(false);
  const [playbackCount, setPlaybackCount] = useState<number>(inspectedTokens.tokens.length);

  useEffect(() => {
    setPlaybackCount(inspectedTokens.tokens.length);
    setSelectedIdx(Math.min(3, Math.max(0, inspectedTokens.tokens.length - 1)));
  }, [inspectedTokens]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setPlaybackCount((prev) => {
        if (prev >= inspectedTokens.tokens.length) {
          setPlaying(false);
          return prev;
        }
        setSelectedIdx(prev);
        return prev + 1;
      });
    }, 320);
    return () => window.clearInterval(id);
  }, [playing, inspectedTokens.tokens.length]);

  const tokens = inspectedTokens.tokens;
  const visibleTokens = tokens.slice(0, playbackCount);
  const selected = tokens[selectedIdx] ?? tokens[0] ?? null;
  const palettes = resolvedTheme === 'light' ? CHIP_PALETTES_LIGHT : CHIP_PALETTES;

  const bytePreview = (text: string) =>
    Array.from(new TextEncoder().encode(text))
      .map((b) => `0x${b.toString(16).toUpperCase().padStart(2, '0')}`)
      .join(' ');

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6">
      <div className="mx-auto max-w-[1440px] space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Braces className="h-5 w-5 text-[var(--accent)]" />
              <h1 className="text-[22px] font-semibold tracking-tight">Token Inspector</h1>
              <DataSourceBadge mode={inspectedTokens.source === 'live' ? 'live' : 'replay'} />
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Populated dynamically from live <code>POST /generate</code> SSE events or verbatim recorded traces in <code>demo/trace.json</code> (no hardcoded invented IDs).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
              onClick={() => {
                if (!playing && playbackCount >= tokens.length) setPlaybackCount(0);
                setPlaying((v) => !v);
              }}
            >
              {playing ? 'Pause Stream' : 'Replay Stream'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
              onClick={() => {
                setPlaying(false);
                setPlaybackCount(tokens.length);
              }}
            >
              Show All
            </Button>
          </div>
        </div>

        {/* Recorded trace switcher */}
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Active Prompt Trace</p>
            <p className="text-sm font-medium text-[var(--text-primary)] truncate">{inspectedTokens.label}</p>
          </div>
          <SegmentedControl
            size="xs"
            value={RECORDED_RUNS.find((r) => r.prompt === inspectedTokens.label)?.prompt ?? ''}
            onChange={(prompt) => {
              const run = RECORDED_RUNS.find((r) => r.prompt === prompt);
              if (run) {
                setInspectedTokens({ label: run.prompt, source: 'replay', tokens: recordedRunToTokenEvents(run) });
                setPlaying(false);
              }
            }}
            options={RECORDED_RUNS.map((r, i) => ({
              value: r.prompt,
              label: i === 0 ? 'France Trace' : i === 1 ? 'Planets Trace' : 'Ocean Trace',
            }))}
          />
        </Card>

        {/* Main 2-column token boundary view & details */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          <Card glow className="xl:col-span-8 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Colored Token Boundaries ({visibleTokens.length} / {tokens.length})</h2>
              <Badge tone="neutral">{inspectedTokens.source === 'live' ? 'Live SSE IDs' : 'demo/trace.json IDs'}</Badge>
            </div>
            <div className="flex flex-wrap gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--code-bg)] p-4 min-h-[110px]">
              {visibleTokens.map((tok, i) => {
                const active = i === selectedIdx;
                return (
                  <button
                    key={tok.index}
                    type="button"
                    onClick={() => setSelectedIdx(i)}
                    className={cn(
                      'rounded-[8px] border px-2.5 py-1.5 font-mono text-xs transition-all cursor-pointer tabular-nums',
                      palettes[i % palettes.length],
                      active && 'ring-2 ring-[var(--accent)] scale-[1.04] shadow-[var(--glow-indigo)]'
                    )}
                  >
                    <span className="opacity-70 mr-1">{tok.token_id}:</span>
                    <span className="font-semibold">
                      {tok.text === '' ? '⟨partial⟩' : tok.text.replace(/\n/g, '↵').replace(/^ /, '␣')}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Generated Token Timeline Table */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Arrival Timeline
              </h3>
              <div className="max-h-[260px] overflow-auto rounded-[10px] border border-[var(--border)]">
                <table className="w-full text-left font-mono text-xs tabular-nums">
                  <thead className="sticky top-0 bg-[var(--surface-elevated)] text-[var(--text-muted)]">
                    <tr>
                      <th className="px-3 py-1.5">#</th>
                      <th className="px-3 py-1.5">Token ID</th>
                      <th className="px-3 py-1.5">Text</th>
                      <th className="px-3 py-1.5">Δ ms</th>
                      <th className="px-3 py-1.5">Cumulative ms</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleTokens.map((t, i) => (
                      <tr
                        key={t.index}
                        onClick={() => setSelectedIdx(i)}
                        className={cn(
                          'border-t border-[var(--border)] cursor-pointer',
                          i === selectedIdx ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--surface-hover)]/50'
                        )}
                      >
                        <td className="px-3 py-1.5 text-[var(--text-muted)]">{t.index + 1}</td>
                        <td className="px-3 py-1.5 text-[var(--accent-hover)] font-semibold">{t.token_id}</td>
                        <td className="px-3 py-1.5">{JSON.stringify(t.text)}</td>
                        <td className="px-3 py-1.5">{t.deltaMs} ms</td>
                        <td className="px-3 py-1.5 text-[var(--chart-secondary)]">{t.cumulativeMs} ms</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Card>

          {/* Right detail panel + Future probability stub */}
          <div className="xl:col-span-4 space-y-4">
            <Card className="space-y-3">
              <h2 className="text-sm font-semibold">Selected Token Details</h2>
              {selected ? (
                <div className="space-y-2 font-mono text-xs tabular-nums">
                  {[
                    ['Position', `${selected.index + 1}`],
                    ['Token ID', String(selected.token_id)],
                    ['Decoded text', JSON.stringify(selected.text)],
                    ['UTF-8 bytes', bytePreview(selected.text) || '(empty partial)'],
                    ['Classification', 'Generated SSE token'],
                    ['Arrival', `${selected.cumulativeMs} ms (+${selected.deltaMs} ms)`],
                  ].map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2 border-b border-[var(--border)] pb-1.5 last:border-b-0">
                      <span className="font-sans text-[var(--text-muted)]">{k}</span>
                      <span className="text-right text-[var(--text-primary)] break-all">{v}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--text-muted)]">Select a token chip to inspect its metadata.</p>
              )}
            </Card>

            <Card className="space-y-3 border-dashed border-[var(--border-accent)]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold">Probability Inspection</h2>
                <DataSourceBadge mode="future" compact />
              </div>
              <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">
                The existing FastAPI backend does <strong>not</strong> return logits or top-k logprobs. Below is an <strong>illustrative UI preview</strong> only.
              </p>
              <div className="space-y-2 opacity-75">
                {[
                  ['(selected token)', 94.2],
                  ['(alt candidate #2)', 3.1],
                  ['(alt candidate #3)', 1.4],
                  ['(alt candidate #4)', 0.8],
                ].map(([label, pct]) => (
                  <div key={label as string} className="space-y-1">
                    <div className="flex justify-between font-mono text-[11px]">
                      <span className="text-[var(--text-secondary)]">{label}</span>
                      <span className="tabular-nums text-[var(--text-muted)]">{pct}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[var(--surface-selected)] overflow-hidden">
                      <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
