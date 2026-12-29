import { useEffect, useRef } from 'react';
import { Activity, Braces, Sparkles } from 'lucide-react';
import { useInfera } from '../../state/store';
import { formatNumber } from '../../utils/format';
import { Badge, DataSourceBadge } from '../ui';

/**
 * Right-hand Orbital Spatial HUD wing (shown on wide screens for Chat).
 * - Decorative Embedding Nebula canvas (explicitly labeled Decorative)
 * - Real Token Waterfall populated from actual latest SSE / replay token IDs
 * - Real live server capacity matrix from GET /metrics
 */
export function RightSpatialHud() {
  const {
    resolvedTheme,
    settings,
    backdropActivity,
    inspectedTokens,
    connectionStatus,
    serverMetrics,
    setActiveSection,
  } = useInfera();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const actRef = useRef(backdropActivity);
  const themeRef = useRef(resolvedTheme);
  actRef.current = backdropActivity;
  themeRef.current = resolvedTheme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const systemReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const animate = !settings.reducedMotion && !systemReduced;
    const w = 236;
    const h = 148;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const clusters = [
      { cx: 0.28, cy: 0.34, color: '56, 232, 255', label: 'KV' },
      { cx: 0.72, cy: 0.28, color: '167, 139, 250', label: 'ROPE' },
      { cx: 0.56, cy: 0.74, color: '251, 191, 36', label: 'GQA' },
    ];
    const pts = Array.from({ length: 42 }, (_, i) => {
      const c = clusters[i % clusters.length];
      return {
        bx: c.cx + (Math.random() - 0.5) * 0.34,
        by: c.cy + (Math.random() - 0.5) * 0.34,
        phase: Math.random() * Math.PI * 2,
        amp: 0.015 + Math.random() * 0.025,
        color: c.color,
        r: 1.1 + Math.random() * 1.4,
      };
    });

    let t = 0;
    let rafId = 0;

    const draw = () => {
      const isDark = themeRef.current === 'dark';
      const speed = actRef.current === 'decoding' ? 2.2 : actRef.current === 'prefill' ? 1.5 : 0.7;
      if (animate) t += 0.014 * speed;

      ctx.clearRect(0, 0, w, h);
      // Subtle axes cross
      ctx.strokeStyle = isDark ? 'rgba(56,232,255,0.10)' : 'rgba(14,116,144,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();

      const coords = pts.map((p) => ({
        x: (p.bx + Math.sin(t + p.phase) * p.amp) * w,
        y: (p.by + Math.cos(t * 0.8 + p.phase) * p.amp) * h,
        color: p.color,
        r: p.r,
      }));

      for (let i = 0; i < coords.length; i++) {
        const a = coords[i];
        for (let j = i + 1; j < coords.length; j++) {
          const b = coords[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 42) {
            ctx.strokeStyle = `rgba(${a.color}, ${(1 - d / 42) * (isDark ? 0.24 : 0.16)})`;
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        ctx.fillStyle = `rgba(${a.color}, ${isDark ? 0.92 : 0.72})`;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cluster halo glows
      for (const c of clusters) {
        const gx = c.cx * w;
        const gy = c.cy * h;
        const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 36);
        g.addColorStop(0, `rgba(${c.color}, ${isDark ? 0.26 : 0.14})`);
        g.addColorStop(1, `rgba(${c.color}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(gx, gy, 36, 0, Math.PI * 2);
        ctx.fill();
      }

      if (animate) rafId = window.requestAnimationFrame(draw);
    };
    draw();
    return () => window.cancelAnimationFrame(rafId);
  }, [settings.reducedMotion]);

  const isLive = connectionStatus === 'connected';
  const activeSlots = serverMetrics?.active_requests ?? 0;
  const recentTokens = inspectedTokens.tokens.slice(-14);

  return (
    <aside
      aria-label="Spatial telemetry HUD"
      className="infera-right-hud-surface hidden 2xl:flex w-[264px] shrink-0 h-full flex-col gap-3 overflow-y-auto p-3.5 relative z-20"
    >
      {/* Embedding Nebula visual */}
      <div className="infera-glass rounded-[12px] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-display text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)]">
            <Sparkles className="h-3 w-3 text-[var(--accent)]" /> Attention Lattice
          </span>
          <Badge tone="neutral">Ambient</Badge>
        </div>
        <div className="overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--code-bg)] p-1">
          <canvas ref={canvasRef} className="block w-full h-[140px]" aria-hidden="true" />
        </div>
        <p className="text-[10px] text-[var(--text-muted)] leading-tight">
          Decorative projection mirroring active phase — not live embeddings.
        </p>
      </div>

      {/* Real-time Token Waterfall */}
      <div className="infera-glass rounded-[12px] p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-display text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)]">
            <Braces className="h-3 w-3 text-[var(--accent-violet)]" /> Token Waterfall
          </span>
          <DataSourceBadge mode={inspectedTokens.source === 'live' ? 'live' : 'replay'} compact />
        </div>
        <div className="grid grid-cols-2 gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--code-bg)] p-2 font-mono text-[9.5px] tabular-nums max-h-[156px] overflow-hidden">
          {recentTokens.map((t) => (
            <div
              key={t.index}
              className="flex items-center justify-between gap-1 rounded bg-[var(--surface-elevated)]/80 px-1.5 py-0.5 border border-[var(--border)]/60"
            >
              <span className="text-[var(--accent)]">{t.token_id}</span>
              <span className="truncate text-[var(--text-secondary)]">
                {t.text === '' ? '⟨·⟩' : t.text.replace(/\n/g, '↵').replace(/^ /, '·')}
              </span>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setActiveSection('tokens')}
          className="w-full rounded-[7px] border border-[var(--border)] bg-[var(--surface-elevated)]/70 py-1 text-[10.5px] font-mono text-[var(--accent-hover)] hover:border-[var(--border-strong)] cursor-pointer transition-colors"
        >
          Inspect Full Trace →
        </button>
      </div>

      {/* Slot / Cache Utilization Matrix */}
      <div className="infera-glass rounded-[12px] p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-display text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-primary)]">
            <Activity className="h-3 w-3 text-[var(--success)]" /> Server Matrix
          </span>
          <Badge tone={isLive ? 'teal' : 'neutral'}>{isLive ? 'LIVE' : 'IDLE'}</Badge>
        </div>

        {/* 8 real active slot indicator tiles */}
        <div className="grid grid-cols-8 gap-1">
          {Array.from({ length: 8 }, (_, i) => {
            const busy = i < activeSlots;
            return (
              <div
                key={i}
                title={`Batch slot ${i + 1}: ${busy ? 'Active' : 'Free'}`}
                className="h-4 rounded-[3px] border transition-colors"
                style={{
                  borderColor: busy ? 'var(--accent)' : 'var(--border)',
                  background: busy ? 'var(--accent)' : 'var(--code-bg)',
                  boxShadow: busy ? '0 0 8px rgba(56,232,255,0.5)' : undefined,
                }}
              />
            );
          })}
        </div>

        <div className="space-y-1.5 font-mono text-[10.5px] tabular-nums">
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Active / Queue</span>
            <span className="text-[var(--text-primary)]">
              {serverMetrics ? `${serverMetrics.active_requests}/8 · ${serverMetrics.queue_length}/64` : '— / 8 · — / 64'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Lifetime tok/s</span>
            <span className="text-[var(--accent)]">
              {serverMetrics ? formatNumber(serverMetrics.tokens_per_second, 1) : '—'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Generated</span>
            <span className="text-[var(--text-primary)]">
              {serverMetrics ? formatNumber(serverMetrics.generated_tokens) : '—'}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-[var(--text-muted)]">Mean TTFT</span>
            <span className="text-[var(--accent-violet)]">
              {serverMetrics?.mean_ttft_seconds !== null && serverMetrics?.mean_ttft_seconds !== undefined
                ? `${Math.round(serverMetrics.mean_ttft_seconds * 1000)} ms`
                : '—'}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );
}
