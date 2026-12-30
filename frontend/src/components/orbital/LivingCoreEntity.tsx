import { useEffect, useRef } from 'react';
import type { BackdropActivity } from '../../types/infera';
import { cn } from '../../utils/cn';

interface LivingCoreEntityProps {
  activity?: BackdropActivity;
  theme?: 'dark' | 'light';
  reducedMotion?: boolean;
  speedMultiplier?: number;
  size?: number;
  className?: string;
  label?: string;
  sublabel?: string;
  showPedestal?: boolean;
}

/**
 * Supercharged interactive 3D-projected orbital quantum intelligence sphere:
 * - 7 counter-rotating tilted luminous gyroscope rings with photon flares
 * - Volumetric geodesic plasma filament web & crackling inner energy arcs
 * - Holographic emitter pedestal projecting upward light cone + concentric ripples
 * - Drag freely in 3D with inertia momentum; click to trigger energy supernova burst
 */
export function LivingCoreEntity({
  activity = 'idle',
  theme = 'dark',
  reducedMotion = false,
  speedMultiplier = 1,
  size = 330,
  className,
  label,
  sublabel,
  showPedestal = true,
}: LivingCoreEntityProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotRef = useRef({ rx: 0.32, ry: 0, vx: 0, vy: 0.005, dragging: false, lx: 0, ly: 0 });
  const burstRef = useRef(0);
  const actRef = useRef(activity);
  const themeRef = useRef(theme);
  const speedRef = useRef(speedMultiplier);
  actRef.current = activity;
  themeRef.current = theme;
  speedRef.current = speedMultiplier;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const systemReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const animate = !reducedMotion && !systemReduced;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = size;
    const h = showPedestal ? Math.round(size * 1.18) : size;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = w / 2;
    const cy = showPedestal ? h * 0.43 : h / 2;
    const radius = size * 0.36;

    const nodeCount = 82;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const nodes = Array.from({ length: nodeCount }, (_, i) => {
      const y = 1 - (i / (nodeCount - 1)) * 2;
      const rr = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      return { x: Math.cos(theta) * rr, y, z: Math.sin(theta) * rr, phase: i * 0.39 };
    });

    const rings = [
      { tiltX: 0.38, tiltZ: 0.52, color: '0, 240, 255', scale: 1.14, speed: 0.85, width: 2.3 },
      { tiltX: -0.56, tiltZ: -0.44, color: '179, 102, 255', scale: 1.1, scaleY: 0.96, speed: -0.72, width: 2.2 },
      { tiltX: 1.08, tiltZ: 0.22, color: '96, 165, 250', scale: 1.03, speed: 0.56, width: 1.7 },
      { tiltX: 0.1, tiltZ: 1.26, color: '0, 240, 255', scale: 0.94, speed: -1.04, width: 1.5 },
      { tiltX: -0.92, tiltZ: 0.88, color: '255, 191, 71', scale: 0.85, speed: 1.18, width: 1.6 },
      { tiltX: 0.72, tiltZ: -1.1, color: '192, 132, 252', scale: 0.74, speed: -1.32, width: 1.3 },
      { tiltX: 1.48, tiltZ: -0.25, color: '165, 243, 252', scale: 0.62, speed: 1.6, width: 1.2 },
    ];

    const project = (x: number, y: number, z: number, rx: number, ry: number) => {
      const cosy = Math.cos(ry), siny = Math.sin(ry);
      const x1 = x * cosy - z * siny;
      const z1 = x * siny + z * cosy;
      const cosx = Math.cos(rx), sinx = Math.sin(rx);
      const y2 = y * cosx - z1 * sinx;
      const z2 = y * sinx + z1 * cosx;
      const fov = 3.0;
      const s = fov / (fov + z2 * 0.76);
      return { x: cx + x1 * radius * s, y: cy + y2 * radius * s, z: z2, s };
    };

    let t = 0;
    let rafId = 0;

    const render = () => {
      const curAct = actRef.current;
      const isDark = themeRef.current === 'dark';
      const phaseMult = curAct === 'retrieving' ? 1.55 : curAct === 'waiting' ? 1.2 : curAct === 'decoding' ? 2.6 : curAct === 'prefill' ? 1.85 : curAct === 'error' ? 0.5 : 1;
      const spd = Math.max(0.15, speedRef.current) * phaseMult;

      if (animate) {
        t += 0.016 * spd;
        if (!rotRef.current.dragging) {
          rotRef.current.ry += 0.006 * spd + rotRef.current.vy * 0.4;
          rotRef.current.rx += rotRef.current.vx * 0.4;
          rotRef.current.vx *= 0.94;
          rotRef.current.vy *= 0.94;
        }
        burstRef.current *= 0.91;
      }

      ctx.clearRect(0, 0, w, h);

      // Towering holographic projector pedestal & glowing beam cone
      if (showPedestal) {
        const py = h * 0.89;
        const cone = ctx.createLinearGradient(cx, cy + radius * 0.35, cx, py);
        cone.addColorStop(0, 'rgba(0, 240, 255, 0)');
        cone.addColorStop(0.5, isDark ? 'rgba(0, 240, 255, 0.22)' : 'rgba(8, 145, 178, 0.12)');
        cone.addColorStop(1, isDark ? 'rgba(179, 102, 255, 0.52)' : 'rgba(109, 40, 217, 0.26)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(cx - radius * 0.44, cy + radius * 0.38);
        ctx.lineTo(cx + radius * 0.44, cy + radius * 0.38);
        ctx.lineTo(cx + radius * 0.92, py);
        ctx.lineTo(cx - radius * 0.92, py);
        ctx.closePath();
        ctx.fill();

        const baseGlow = ctx.createRadialGradient(cx, py, 2, cx, py, radius * 1.05);
        baseGlow.addColorStop(0, isDark ? 'rgba(207, 250, 254, 0.98)' : 'rgba(8, 145, 178, 0.55)');
        baseGlow.addColorStop(0.28, isDark ? 'rgba(0, 240, 255, 0.52)' : 'rgba(8, 145, 178, 0.24)');
        baseGlow.addColorStop(0.62, isDark ? 'rgba(179, 102, 255, 0.22)' : 'rgba(109, 40, 217, 0.10)');
        baseGlow.addColorStop(1, 'rgba(0, 240, 255, 0)');
        ctx.fillStyle = baseGlow;
        ctx.beginPath();
        ctx.ellipse(cx, py, radius * 1.05, radius * 0.17, 0, 0, Math.PI * 2);
        ctx.fill();

        // Concentric emitter rings with animated pulse
        for (let ri = 0; ri < 3; ri++) {
          const rScale = 0.55 + ri * 0.18 + Math.sin(t * 2 + ri) * 0.025;
          ctx.strokeStyle = isDark
            ? `rgba(125, 243, 255, ${0.85 - ri * 0.22})`
            : `rgba(8, 145, 178, ${0.65 - ri * 0.16})`;
          ctx.lineWidth = ri === 0 ? 2 : 1.1;
          ctx.beginPath();
          ctx.ellipse(cx, py, radius * rScale, radius * rScale * 0.145, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Expansive outer volumetric sphere glow
      const primaryRgb = curAct === 'error' ? '251, 113, 133' : curAct === 'prefill' ? '179, 102, 255' : '0, 240, 255';
      const breathe = 1 + Math.sin(t * 2.4) * 0.055 + burstRef.current * 0.28;
      const halo = ctx.createRadialGradient(cx, cy, radius * 0.12, cx, cy, radius * 1.55 * breathe);
      halo.addColorStop(0, `rgba(${primaryRgb}, ${isDark ? 0.52 : 0.24})`);
      halo.addColorStop(0.38, `rgba(179, 102, 255, ${isDark ? 0.28 : 0.12})`);
      halo.addColorStop(0.75, `rgba(0, 240, 255, ${isDark ? 0.08 : 0.04})`);
      halo.addColorStop(1, 'rgba(0, 240, 255, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.55 * breathe, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      if (isDark) ctx.globalCompositeOperation = 'lighter';

      // Geodesic neural web inside sphere
      const proj = nodes.map((n) => ({
        ...project(n.x * 0.78, n.y * 0.78, n.z * 0.78, rotRef.current.rx, rotRef.current.ry),
        phase: n.phase,
      }));
      for (let i = 0; i < proj.length; i++) {
        const a = proj[i];
        for (let j = i + 1; j < proj.length; j++) {
          const b = proj[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < radius * 0.41) {
            const hue = (i + j) % 3 === 0 ? '179, 102, 255' : '0, 240, 255';
            ctx.strokeStyle = `rgba(${hue}, ${(1 - d / (radius * 0.41)) * (isDark ? 0.34 : 0.18)})`;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        const tw = 0.45 + 0.55 * Math.sin(t * 3.1 + a.phase);
        const col = i % 4 === 0 ? '255, 191, 71' : i % 2 === 0 ? '0, 240, 255' : '179, 102, 255';
        ctx.fillStyle = `rgba(${col}, ${tw * (isDark ? 0.96 : 0.7)})`;
        ctx.beginPath();
        ctx.arc(a.x, a.y, (1.2 + a.s * 1.1) * (1 + burstRef.current * 0.45), 0, Math.PI * 2);
        ctx.fill();
      }

      // 7 Counter-rotating glowing gyroscopic plasma rings + flaring photon sparks
      const segs = 72;
      for (const ring of rings) {
        const rgb = curAct === 'error' ? '251, 113, 133' : isDark ? ring.color : ring.color === '255, 191, 71' ? '180, 83, 9' : ring.color.startsWith('179') || ring.color.startsWith('192') ? '109, 40, 217' : '8, 145, 178';
        const phase = t * ring.speed;
        const rScale = ring.scale * (1 + burstRef.current * 0.1);
        ctx.beginPath();
        ctx.strokeStyle = `rgba(${rgb}, ${isDark ? 0.88 : 0.65})`;
        ctx.lineWidth = ring.width;
        for (let i = 0; i <= segs; i++) {
          const ang = (i / segs) * Math.PI * 2;
          const x0 = Math.cos(ang) * rScale;
          const y0 = Math.sin(ang) * rScale * (ring.scaleY ?? 1);
          const y1 = y0 * Math.cos(ring.tiltX + phase * 0.18);
          const z1 = y0 * Math.sin(ring.tiltX + phase * 0.18);
          const x2 = x0 * Math.cos(ring.tiltZ) - y1 * Math.sin(ring.tiltZ);
          const y2 = x0 * Math.sin(ring.tiltZ) + y1 * Math.cos(ring.tiltZ);
          const pt = project(x2, y2, z1, rotRef.current.rx, rotRef.current.ry);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();

        // Two opposing luminous orbiting flares per ring
        for (let f = 0; f < 2; f++) {
          const fAng = phase * 1.6 + f * Math.PI;
          const fx0 = Math.cos(fAng) * rScale;
          const fy0 = Math.sin(fAng) * rScale * (ring.scaleY ?? 1);
          const fy1 = fy0 * Math.cos(ring.tiltX + phase * 0.18);
          const fz1 = fy0 * Math.sin(ring.tiltX + phase * 0.18);
          const fx2 = fx0 * Math.cos(ring.tiltZ) - fy1 * Math.sin(ring.tiltZ);
          const fy2 = fx0 * Math.sin(ring.tiltZ) + fy1 * Math.cos(ring.tiltZ);
          const pp = project(fx2, fy2, fz1, rotRef.current.rx, rotRef.current.ry);
          const gg = ctx.createRadialGradient(pp.x, pp.y, 0, pp.x, pp.y, 14);
          gg.addColorStop(0, `rgba(255,255,255,${isDark ? 1 : 0.85})`);
          gg.addColorStop(0.32, `rgba(${rgb}, 0.92)`);
          gg.addColorStop(1, `rgba(${rgb}, 0)`);
          ctx.fillStyle = gg;
          ctx.beginPath();
          ctx.arc(pp.x, pp.y, 14, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Click burst shockwave ring
      if (burstRef.current > 0.04) {
        const bRad = radius * (1.2 + (1 - burstRef.current) * 0.65);
        ctx.strokeStyle = `rgba(0, 240, 255, ${burstRef.current * 0.9})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(cx, cy, bRad, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Radiant core singularity
      const coreR = radius * (0.28 + burstRef.current * 0.16 + Math.sin(t * 3.4) * 0.03);
      const core = ctx.createRadialGradient(cx, cy, 1, cx, cy, coreR * 1.9);
      core.addColorStop(0, 'rgba(255, 255, 255, 1)');
      core.addColorStop(0.24, `rgba(${primaryRgb}, 0.96)`);
      core.addColorStop(0.58, 'rgba(179, 102, 255, 0.56)');
      core.addColorStop(1, 'rgba(0, 240, 255, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * 1.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      if (animate) rafId = window.requestAnimationFrame(render);
    };

    render();
    return () => window.cancelAnimationFrame(rafId);
  }, [size, reducedMotion, showPedestal]);

  return (
    <div className={cn('flex flex-col items-center select-none', className)}>
      {(label || sublabel) && (
        <div className="mb-1 text-center">
          {label && (
            <p className="font-display text-[13px] font-bold uppercase tracking-[0.26em] text-[var(--text-primary)] drop-shadow-[0_0_12px_rgba(0,240,255,0.62)]">
              {label}
            </p>
          )}
          {sublabel && (
            <p className="mt-0.5 font-mono text-[9.5px] uppercase tracking-[0.18em] text-[var(--accent-hover)]/85">
              {sublabel}
            </p>
          )}
        </div>
      )}
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Interactive orbital neural core visualization — drag to rotate, click to pulse"
        title="Drag to orbit in 3D · Click for energy pulse"
        onPointerDown={(e) => {
          rotRef.current.dragging = true;
          rotRef.current.lx = e.clientX;
          rotRef.current.ly = e.clientY;
          burstRef.current = 1;
          (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!rotRef.current.dragging) return;
          const dx = e.clientX - rotRef.current.lx;
          const dy = e.clientY - rotRef.current.ly;
          rotRef.current.lx = e.clientX;
          rotRef.current.ly = e.clientY;
          rotRef.current.ry += dx * 0.013;
          rotRef.current.rx = Math.max(-1.25, Math.min(1.25, rotRef.current.rx + dy * 0.013));
          rotRef.current.vy = dx * 0.009;
          rotRef.current.vx = dy * 0.009;
        }}
        onPointerUp={() => {
          rotRef.current.dragging = false;
        }}
        onPointerCancel={() => {
          rotRef.current.dragging = false;
        }}
        className="cursor-grab active:cursor-grabbing"
      />
    </div>
  );
}
