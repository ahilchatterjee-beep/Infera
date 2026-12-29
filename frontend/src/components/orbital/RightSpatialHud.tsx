import { ExecutionTrace } from './ExecutionTrace';
import { useEffect, useRef } from 'react';
import { Activity, Braces, Sparkles } from 'lucide-react';
import { useInfera } from '../../state/store';
import { formatNumber } from '../../utils/format';
import { Badge, DataSourceBadge } from '../ui';

/**
 * Right-hand Orbital Spatial HUD wing (shown on xl+ when HUD toggle is enabled).
 * Canvases size dynamically via ResizeObserver to preserve exact 1:1 pixel aspect ratio
 * with zero squishing or label overlap.
 */
export function RightSpatialHud({ speedMultiplier = 1 }: { speedMultiplier?: number }) {
  const {
    resolvedTheme,
    settings,
    activeSection,
    activeConversation,
    backdropActivity,
    inspectedTokens,
    connectionStatus,
    serverMetrics,
    setActiveSection,
  } = useInfera();

  const nebulaRef = useRef<HTMLCanvasElement | null>(null);
  const heatRef = useRef<HTMLCanvasElement | null>(null);
  const rotRef = useRef({ ry: 0.4, rx: 0.2, dragging: false, lx: 0, ly: 0 });
  const actRef = useRef(backdropActivity);
  const themeRef = useRef(resolvedTheme);
  const spdRef = useRef(speedMultiplier);
  actRef.current = backdropActivity;
  themeRef.current = resolvedTheme;
  spdRef.current = speedMultiplier;

  // Dynamic-aspect drag-to-orbit 3D Embedding Nebula
  useEffect(() => {
    const canvas = nebulaRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const systemReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const animate = !settings.reducedMotion && !systemReduced;

    let w = 236;
    let h = 148;
    const fit = () => {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(160, Math.floor(rect.width || 236));
      h = Math.max(110, Math.floor(rect.height || 148));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);

    const clusters = [
      { cx: -0.62, cy: -0.26, cz: 0.14, rgb: '0, 240, 255', label: 'KV' },
      { cx: 0.58, cy: -0.28, cz: -0.14, rgb: '179, 102, 255', label: 'ROPE' },
      { cx: 0.02, cy: 0.48, cz: 0.12, rgb: '255, 191, 71', label: 'GQA' },
    ];
    const pts = Array.from({ length: 54 }, (_, i) => {
      const c = clusters[i % clusters.length];
      return {
        x: c.cx + (Math.random() - 0.5) * 0.52,
        y: c.cy + (Math.random() - 0.5) * 0.44,
        z: c.cz + (Math.random() - 0.5) * 0.46,
        rgb: c.rgb,
        r: 1.0 + Math.random() * 1.4,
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
      const scale = 2.6 / (2.6 + z2);
      return { x: w / 2 + x1 * (w * 0.34) * scale, y: h / 2 + y2 * (h * 0.38) * scale, s: scale };
    };

    const draw = () => {
      const isDark = themeRef.current === 'dark';
      const boost = actRef.current === 'retrieving' ? 1.45 : actRef.current === 'decoding' ? 2.4 : actRef.current === 'prefill' ? 1.7 : 0.8;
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
          if (d < 36) {
            ctx.strokeStyle = `rgba(${a.rgb}, ${(1 - d / 36) * (isDark ? 0.28 : 0.16)})`;
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        ctx.fillStyle = `rgba(${a.rgb}, ${a.tw * (isDark ? 0.94 : 0.7)})`;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r * a.s, 0, Math.PI * 2);
        ctx.fill();
      }

      const anchors = [
        { x: 24, y: 15 },
        { x: w - 26, y: 15 },
        { x: w / 2, y: h - 7 },
      ];
      clusters.forEach((c, idx) => {
        const cp = proj(c.cx, c.cy, c.cz);
        const g = ctx.createRadialGradient(cp.x, cp.y, 0, cp.x, cp.y, 32 * cp.s);
        g.addColorStop(0, `rgba(${c.rgb}, ${isDark ? 0.34 : 0.16})`);
        g.addColorStop(1, `rgba(${c.rgb}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, 32 * cp.s, 0, Math.PI * 2);
        ctx.fill();

        // Pin labels to separated corners with subtle leader line so labels never collide during 3D orbit
        const anchor = anchors[idx];
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = `rgba(${c.rgb}, ${isDark ? 0.4 : 0.35})`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(cp.x, cp.y);
        ctx.lineTo(anchor.x, anchor.y - 3);
        ctx.stroke();

        ctx.font = '600 8.5px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = isDark ? 'rgba(4, 8, 18, 0.78)' : 'rgba(255,255,255,0.88)';
        ctx.fillRect(anchor.x - 18, anchor.y - 10, 36, 12);
        ctx.fillStyle = isDark ? `rgba(${c.rgb}, 0.98)` : 'rgba(15,23,42,0.88)';
        ctx.fillText(c.label, anchor.x, anchor.y - 1);
        if (isDark) ctx.globalCompositeOperation = 'lighter';
      });

      ctx.globalCompositeOperation = 'source-over';
      if (animate) rafId = window.requestAnimationFrame(draw);
    };
    draw();
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [settings.reducedMotion]);

  // Dynamic-aspect ambient density plasma heatmap
  useEffect(() => {
    const canvas = heatRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const systemReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const animate = !settings.reducedMotion && !systemReduced;

    let w = 90;
    let h = 112;
    const fit = () => {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(48, Math.floor(rect.width || 90));
      h = Math.max(48, Math.floor(rect.height || 112));
      canvas.width = w;
      canvas.height = h;
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(canvas);

    let t = 0;
    let rafId = 0;

    const draw = () => {
      if (animate) t += 0.04 * spdRef.current * (actRef.current === 'decoding' ? 2 : 1);
      ctx.clearRect(0, 0, w, h);
      const blobs = [
        { x: 0.36 + Math.sin(t * 0.8) * 0.14, y: 0.38 + Math.cos(t * 0.6) * 0.12, c: '0, 240, 255' },
        { x: 0.65 + Math.cos(t * 0.7) * 0.12, y: 0.36 + Math.sin(t * 0.9) * 0.12, c: '255, 191, 71' },
        { x: 0.5 + Math.sin(t * 0.5) * 0.16, y: 0.72 + Math.cos(t * 0.75) * 0.08, c: '179, 102, 255' },
      ];
      for (const b of blobs) {
        const g = ctx.createRadialGradient(b.x * w, b.y * h, 1, b.x * w, b.y * h, Math.max(w, h) * 0.44);
        g.addColorStop(0, `rgba(${b.c}, 0.92)`);
        g.addColorStop(0.55, `rgba(${b.c}, 0.32)`);
        g.addColorStop(1, `rgba(${b.c}, 0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      if (animate) rafId = window.requestAnimationFrame(draw);
    };
    draw();
    return () => {
      window.cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [settings.reducedMotion]);

  const isLive = connectionStatus === 'connected';
  const activeSlots = serverMetrics?.active_requests ?? 0;
  const last = activeSection === 'chat' ? activeConversation?.messages.at(-1) : undefined;
  const recentTokens = (last?.trace ? last.tokens ?? [] : inspectedTokens.tokens).slice(-6);

  return (
    <aside
      aria-label="Right spatial telemetry HUD"
      className="infera-right-hud-surface infera-wing-right hidden xl:flex w-[240px] 2xl:w-[258px] shrink-0 h-full flex-col gap-2.5 overflow-y-auto p-2.5 relative z-20"
    >
      {last?.trace && <ExecutionTrace trace={last.trace} compact />}
      {/* Semantic Nebula */}
      <div className="infera-glass-accent rounded-[12px] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2 whitespace-nowrap">
          <span className="inline-flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-primary)]">
            <Sparkles className="h-3 w-3 text-[var(--accent)] shrink-0" /> Semantic Nebula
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
            className="block w-full h-[146px] cursor-grab active:cursor-grabbing"
            aria-label="Interactive 3D ambient embedding nebula"
          />
        </div>
        <p className="text-[9.5px] font-mono text-[var(--text-muted)] leading-tight">
          Ambient decorative cluster · drag to rotate.
        </p>
      </div>

      {/* Token Waterfall + Ambient Density */}
      <div className="infera-glass rounded-[12px] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2 whitespace-nowrap">
          <span className="inline-flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-primary)]">
            <Braces className="h-3 w-3 text-[var(--accent-violet)] shrink-0" /> Waterfall
          </span>
          <DataSourceBadge mode={last?.trace ? (last.trace.replay ? 'replay' : 'live') : inspectedTokens.source === 'live' ? 'live' : 'replay'} compact />
        </div>
        <div className="grid grid-cols-12 gap-1.5 items-stretch">
          <div className="col-span-7 flex flex-col gap-1 rounded-[8px] border border-[var(--border)] bg-[var(--code-bg)] p-1.5 font-mono text-[9.5px] tabular-nums">
            {recentTokens.map((t) => (
              <div key={t.index} className="flex items-center justify-between gap-1 rounded bg-[var(--accent-soft)]/50 px-1.5 py-0.5 leading-tight">
                <span className="text-[var(--accent)] font-semibold shrink-0">{t.token_id}</span>
                <span className="truncate text-[var(--text-secondary)]">
                  {t.text === '' ? '⟨·⟩' : t.text.replace(/\n/g, '↵').replace(/^ /, '·')}
                </span>
              </div>
            ))}
          </div>
          <div className="col-span-5 flex flex-col gap-1">
            <div className="flex-1 min-h-[110px] overflow-hidden rounded-[8px] border border-[var(--border)] bg-[var(--code-bg)]">
              <canvas ref={heatRef} className="block h-full w-full" aria-hidden="true" />
            </div>
            <span className="text-center font-mono text-[8px] uppercase text-[var(--text-muted)] whitespace-nowrap">
              Density
            </span>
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

      {/* Server Matrix */}
      <div className="infera-glass rounded-[12px] p-2.5 space-y-2">
        <div className="flex items-center justify-between gap-2 whitespace-nowrap">
          <span className="inline-flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-[0.12em] text-[var(--text-primary)]">
            <Activity className="h-3 w-3 text-[var(--success)] shrink-0" /> Server Matrix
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
