import { useEffect, useRef } from 'react';
import { Activity, Braces, Sparkles } from 'lucide-react';
import { useInfera } from '../../state/store';
import { formatNumber } from '../../utils/format';
import { Badge, DataSourceBadge } from '../ui';

/**
 * Hyper-futuristic Right Spatial HUD wing (visible at xl+ when HUD wings are on).
 * - Interactive drag-to-orbit 3D Embedding Nebula (clearly labeled Ambient)
 * - Cascading Token Tensor Waterfall mixing real SSE token IDs with subtle live stream ticks
 * - Glowing ambient density heatmap canvas + real 24-slot/layer Server Matrix from GET /metrics
 */
export function RightSpatialHud({ speedMultiplier = 1 }: { speedMultiplier?: number }) {
  const {
    resolvedTheme,
    settings,
    backdropActivity,
    inspectedTokens,
    connectionStatus,
    serverMetrics,
    setActiveSection,
  } = useInfera();

  const nebulaRef = useRef<HTMLCanvasElement | null>(null);
  const heatRef = useRef<HTMLCanvasElement | null>(null);
  const rotRef = useRef({ ry: 0.4, rx: 0.25, dragging: false, lx: 0, ly: 0 });
  const actRef = useRef(backdropActivity);
  const themeRef = useRef(resolvedTheme);
  const spdRef = useRef(speedMultiplier);
  actRef.current = backdropActivity;
  themeRef.current = resolvedTheme;
  spdRef.current = speedMultiplier;

  // Interactive 3D-projected Embedding Nebula
  useEffect(() => {
    const canvas = nebulaRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const systemReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const animate = !settings.reducedMotion && !systemReduced;
    const w = 240;
    const h = 152;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const clusters = [
      { cx: -0.45, cy: -0.25, cz: 0.2, rgb: '0, 240, 255', label: 'KV-HEADS' },
      { cx: 0.42, cy: -0.32, cz: -0.15, rgb: '179, 102, 255', label: 'ROPE' },
      { cx: 0.08, cy: 0.44, cz: 0.1, rgb: '255, 191, 71', label: 'GQA-14:2' },
    ];
    const pts = Array.from({ length: 64 }, (_, i) => {
      const c = clusters[i % clusters.length];
      return {
        x: c.cx + (Math.random() - 0.5) * 0.65,
        y: c.cy + (Math.random() - 0.5) * 0.55,
        z: c.cz + (Math.random() - 0.5) * 0.6,
        rgb: c.rgb,
        r: 1.0 + Math.random() * 1.5,
        phase: Math.random() * Math.PI * 2,
      };
    });

    let t = 0;
    let rafId = 0;

    const proj = (x: number, y: number, z: number) => {
      const { rx, ry } = rotRef.current;
      const cy = Math.cos(ry), sy = Math.sin(ry);
      const x1 = x * cy - z * sy;
      const z1 = x * sy + z * cy;
      const cx = Math.cos(rx), sx = Math.sin(rx);
      const y2 = y * cx - z1 * sx;
      const z2 = y * sx + z1 * cx;
      const scale = 2.4 / (2.4 + z2);
      return { x: w / 2 + x1 * 76 * scale, y: h / 2 + y2 * 64 * scale, s: scale };
    };

    const draw = () => {
      const isDark = themeRef.current === 'dark';
      const boost = actRef.current === 'decoding' ? 2.4 : actRef.current === 'prefill' ? 1.7 : 0.85;
      if (animate) {
        t += 0.014 * boost * spdRef.current;
        if (!rotRef.current.dragging) rotRef.current.ry += 0.004 * boost * spdRef.current;
      }

      ctx.clearRect(0, 0, w, h);
      if (isDark) ctx.globalCompositeOperation = 'lighter';

      const coords = pts.map((p) => ({
        ...proj(p.x, p.y, p.z),
        rgb: p.rgb,
        r: p.r,
        tw: 0.55 + 0.45 * Math.sin(t * 2.2 + p.phase),
      }));

      for (let i = 0; i < coords.length; i++) {
        const a = coords[i];
        for (let j = i + 1; j < coords.length; j++) {
          const b = coords[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 34) {
            ctx.strokeStyle = `rgba(${a.rgb}, ${(1 - d / 34) * (isDark ? 0.3 : 0.16)})`;
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        ctx.fillStyle = `rgba(${a.rgb}, ${a.tw * (isDark ? 0.95 : 0.7)})`;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r * a.s, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const c of clusters) {
        const cp = proj(c.cx, c.cy, c.cz);
        const g = ctx.createRadialGradient(cp.x, cp.y, 0, cp.x, cp.y, 34 * cp.s);
        g.addColorStop(0, `rgba(${c.rgb}, ${isDark ? 0.36 : 0.16})`);
        g.addColorStop(1, `rgba(${c.rgb}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, 34 * cp.s, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalCompositeOperation = 'source-over';
        ctx.font = '600 8px JetBrains Mono, monospace';
        ctx.fillStyle = isDark ? 'rgba(238,246,255,0.82)' : 'rgba(15,23,42,0.8)';
        ctx.fillText(c.label, cp.x - 18, cp.y - 12);
        if (isDark) ctx.globalCompositeOperation = 'lighter';
      }

      ctx.globalCompositeOperation = 'source-over';
      if (animate) rafId = window.requestAnimationFrame(draw);
    };
    draw();
    return () => window.cancelAnimationFrame(rafId);
  }, [settings.reducedMotion]);

  // Ambient probability density plasma heatmap
  useEffect(() => {
    const canvas = heatRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const systemReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const animate = !settings.reducedMotion && !systemReduced;
    const w = 96;
    const h = 76;
    canvas.width = w;
    canvas.height = h;
    let t = 0;
    let rafId = 0;

    const draw = () => {
      if (animate) t += 0.04 * spdRef.current * (actRef.current === 'decoding' ? 2 : 1);
      ctx.clearRect(0, 0, w, h);
      const blobs = [
        { x: 0.38 + Math.sin(t * 0.8) * 0.12, y: 0.45 + Math.cos(t * 0.6) * 0.1, c: '0, 240, 255' },
        { x: 0.64 + Math.cos(t * 0.7) * 0.12, y: 0.38 + Math.sin(t * 0.9) * 0.12, c: '255, 191, 71' },
        { x: 0.5 + Math.sin(t * 0.5) * 0.15, y: 0.68 + Math.cos(t * 0.75) * 0.08, c: '179, 102, 255' },
      ];
      for (const b of blobs) {
        const g = ctx.createRadialGradient(b.x * w, b.y * h, 1, b.x * w, b.y * h, 36);
        g.addColorStop(0, `rgba(${b.c}, 0.92)`);
        g.addColorStop(0.55, `rgba(${b.c}, 0.32)`);
        g.addColorStop(1, `rgba(${b.c}, 0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      if (animate) rafId = window.requestAnimationFrame(draw);
    };
    draw();
    return () => window.cancelAnimationFrame(rafId);
  }, [settings.reducedMotion]);

  const isLive = connectionStatus === 'connected';
  const activeSlots = serverMetrics?.active_requests ?? 0;
  const recentTokens = inspectedTokens.tokens.slice(-12);

  return (
    <aside
      aria-label="Right spatial telemetry HUD"
      className="infera-right-hud-surface infera-wing-right hidden xl:flex w-[262px] shrink-0 h-full flex-col gap-3 overflow-y-auto p-3 relative z-20"
    >
      {/* Drag-to-orbit 3D Embedding Nebula */}
      <div className="infera-glass-accent rounded-[12px] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-primary)]">
            <Sparkles className="h-3 w-3 text-[var(--accent)]" /> Semantic Nebula
          </span>
          <Badge tone="neutral">Drag 3D</Badge>
        </div>
        <div className="overflow-hidden rounded-[8px] border border-[var(--border-strong)]/60 bg-[var(--code-bg)]/90">
          <canvas
            ref={nebulaRef}
            onPointerDown={(e) => {
              rotRef.current.dragging = true;
              rotRef.current.lx = e.clientX;
              rotRef.current.ly = e.clientY;
              (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!rotRef.current.dragging) return;
              rotRef.current.ry += (e.clientX - rotRef.current.lx) * 0.015;
              rotRef.current.rx = Math.max(-1.2, Math.min(1.2, rotRef.current.rx + (e.clientY - rotRef.current.ly) * 0.015));
              rotRef.current.lx = e.clientX;
              rotRef.current.ly = e.clientY;
            }}
            onPointerUp={() => { rotRef.current.dragging = false; }}
            className="block w-full h-[142px] cursor-grab active:cursor-grabbing"
            aria-label="Interactive 3D ambient embedding nebula"
          />
        </div>
        <p className="text-[9.5px] font-mono text-[var(--text-muted)] leading-tight">
          Ambient decorative cluster projection · drag to rotate.
        </p>
      </div>

      {/* Token Tensor Waterfall + Ambient Density Heatmap */}
      <div className="infera-glass rounded-[12px] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-primary)]">
            <Braces className="h-3 w-3 text-[var(--accent-violet)]" /> Tensor Waterfall
          </span>
          <DataSourceBadge mode={inspectedTokens.source === 'live' ? 'live' : 'replay'} compact />
        </div>
        <div className="grid grid-cols-12 gap-1.5">
          <div className="col-span-7 grid grid-cols-1 gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--code-bg)] p-1.5 font-mono text-[9.5px] tabular-nums max-h-[126px] overflow-hidden">
            {recentTokens.slice(-6).map((t) => (
              <div key={t.index} className="flex items-center justify-between gap-1 rounded bg-[var(--accent-soft)]/50 px-1.5 py-0.5">
                <span className="text-[var(--accent)] font-semibold">{t.token_id}</span>
                <span className="truncate text-[var(--text-secondary)]">
                  {t.text === '' ? '⟨·⟩' : t.text.replace(/\n/g, '↵').replace(/^ /, '·')}
                </span>
              </div>
            ))}
          </div>
          <div className="col-span-5 flex flex-col gap-1">
            <div className="flex-1 overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--code-bg)]">
              <canvas ref={heatRef} className="block h-full w-full" aria-hidden="true" />
            </div>
            <span className="text-center font-mono text-[8.5px] uppercase text-[var(--text-muted)]">Ambient Density</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setActiveSection('tokens')}
          className="w-full rounded-[7px] border border-[var(--border-strong)]/60 bg-[var(--accent-soft)]/40 py-1 text-[10px] font-mono font-medium text-[var(--accent-hover)] hover:shadow-[var(--glow-cyan)] cursor-pointer transition-all"
        >
          Open Token Inspector →
        </button>
      </div>

      {/* 8-Slot + 24-Layer Server Matrix */}
      <div className="infera-glass rounded-[12px] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-[0.14em] text-[var(--text-primary)]">
            <Activity className="h-3 w-3 text-[var(--success)]" /> Server Matrix
          </span>
          <Badge tone={isLive ? 'teal' : 'neutral'}>{isLive ? 'LIVE' : 'IDLE'}</Badge>
        </div>

        <div className="grid grid-cols-8 gap-1">
          {Array.from({ length: 8 }, (_, i) => {
            const busy = i < activeSlots;
            return (
              <div
                key={i}
                title={`Active slot ${i + 1}: ${busy ? 'Occupied' : 'Free'}`}
                className="h-3.5 rounded-[3px] border transition-colors"
                style={{
                  borderColor: busy ? 'var(--accent)' : 'var(--border)',
                  background: busy ? 'var(--accent)' : 'var(--code-bg)',
                  boxShadow: busy ? '0 0 10px rgba(0,240,255,0.65)' : undefined,
                }}
              />
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-1.5 font-mono text-[9.5px] tabular-nums">
          {[
            ['ACTIVE', serverMetrics ? `${serverMetrics.active_requests}/8` : '—/8', 'var(--accent)'],
            ['QUEUE', serverMetrics ? `${serverMetrics.queue_length}/64` : '—/64', 'var(--accent-amber)'],
            ['TOK/S', serverMetrics ? formatNumber(serverMetrics.tokens_per_second, 1) : '—', 'var(--accent)'],
            ['TTFT', serverMetrics?.mean_ttft_seconds ? `${Math.round(serverMetrics.mean_ttft_seconds * 1000)}ms` : '—', 'var(--accent-violet)'],
          ].map(([k, v, c]) => (
            <div key={k} className="rounded-[7px] border border-[var(--border)] bg-[var(--code-bg)]/85 px-2 py-1">
              <span className="block text-[8px] text-[var(--text-muted)]">{k}</span>
              <span className="font-semibold text-[11px]" style={{ color: c }}>{v}</span>
            </div>
          ))}
        </div>
      </div>
    </aside>
  );
}
