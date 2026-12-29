import { useEffect, useRef } from 'react';
import type { BackdropActivity } from '../../types/infera';
import { cn } from '../../utils/cn';

interface LivingCoreEntityProps {
  activity?: BackdropActivity;
  theme?: 'dark' | 'light';
  reducedMotion?: boolean;
  size?: number;
  className?: string;
  label?: string;
  sublabel?: string;
  showPedestal?: boolean;
}

/**
 * Interactive 3D-projected orbital gyroscope intelligence core inspired by the
 * user's reference design ("The Living Core Entity").
 *
 * - Drag to orbit / rotate the sphere in 3D
 * - Click to emit a luminous energy pulse
 * - Dynamically accelerates & shifts palette during prefill / decoding / error
 * - Renders cleanly as a static frame under prefers-reduced-motion
 */
export function LivingCoreEntity({
  activity = 'idle',
  theme = 'dark',
  reducedMotion = false,
  size = 280,
  className,
  label,
  sublabel,
  showPedestal = true,
}: LivingCoreEntityProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotRef = useRef({ rx: 0.36, ry: 0, vx: 0, vy: 0.0045, dragging: false, lx: 0, ly: 0 });
  const pulseRef = useRef(0);
  const actRef = useRef(activity);
  const themeRef = useRef(theme);
  actRef.current = activity;
  themeRef.current = theme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const systemReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const animate = !reducedMotion && !systemReduced;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = size;
    const h = showPedestal ? Math.round(size * 1.12) : size;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const cx = w / 2;
    const cy = showPedestal ? h * 0.44 : h / 2;
    const radius = size * 0.35;

    // Seed glowing inner neural lattice points on a unit sphere (Fibonacci spiral)
    const nodeCount = 58;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const sphereNodes = Array.from({ length: nodeCount }, (_, i) => {
      const y = 1 - (i / (nodeCount - 1)) * 2;
      const rr = Math.sqrt(Math.max(0, 1 - y * y));
      const theta = goldenAngle * i;
      return { x: Math.cos(theta) * rr, y, z: Math.sin(theta) * rr, phase: i * 0.47 };
    });

    const rings = [
      { tiltX: 0.42, tiltZ: 0.55, color: '56, 232, 255', scale: 1.08, speed: 0.72 },
      { tiltX: -0.58, tiltZ: -0.45, color: '167, 139, 250', scale: 1.04, speed: -0.58 },
      { tiltX: 1.12, tiltZ: 0.18, color: '96, 165, 250', scale: 0.96, speed: 0.44 },
      { tiltX: 0.12, tiltZ: 1.28, color: '56, 232, 255', scale: 0.88, speed: -0.84 },
      { tiltX: -0.95, tiltZ: 0.92, color: '251, 191, 36', scale: 0.76, speed: 1.05 },
    ];

    const project = (x: number, y: number, z: number, rx: number, ry: number) => {
      const cosy = Math.cos(ry), siny = Math.sin(ry);
      const x1 = x * cosy - z * siny;
      const z1 = x * siny + z * cosy;
      const cosx = Math.cos(rx), sinx = Math.sin(rx);
      const y2 = y * cosx - z1 * sinx;
      const z2 = y * sinx + z1 * cosx;
      const fov = 3.2;
      const scale = fov / (fov + z2 * 0.72);
      return { x: cx + x1 * radius * scale, y: cy + y2 * radius * scale, z: z2, s: scale };
    };

    let t = 0;
    let rafId = 0;

    const render = () => {
      const curAct = actRef.current;
      const isDark = themeRef.current === 'dark';
      const speedMult = curAct === 'decoding' ? 2.4 : curAct === 'prefill' ? 1.65 : curAct === 'error' ? 0.5 : 1;

      if (animate) {
        t += 0.016 * speedMult;
        if (!rotRef.current.dragging) {
          rotRef.current.ry += 0.0055 * speedMult + rotRef.current.vy * 0.35;
          rotRef.current.rx += rotRef.current.vx * 0.35;
          rotRef.current.vx *= 0.94;
          rotRef.current.vy *= 0.94;
        }
        pulseRef.current *= 0.92;
      }

      ctx.clearRect(0, 0, w, h);

      // Floor holographic light pedestal
      if (showPedestal) {
        const py = h * 0.90;
        const cone = ctx.createLinearGradient(cx, cy + radius * 0.65, cx, py);
        cone.addColorStop(0, isDark ? 'rgba(56, 232, 255, 0.0)' : 'rgba(14, 116, 144, 0.0)');
        cone.addColorStop(0.65, isDark ? 'rgba(56, 232, 255, 0.16)' : 'rgba(14, 116, 144, 0.08)');
        cone.addColorStop(1, isDark ? 'rgba(167, 139, 250, 0.34)' : 'rgba(109, 40, 217, 0.18)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(cx - radius * 0.42, cy + radius * 0.55);
        ctx.lineTo(cx + radius * 0.42, cy + radius * 0.55);
        ctx.lineTo(cx + radius * 0.85, py);
        ctx.lineTo(cx - radius * 0.85, py);
        ctx.closePath();
        ctx.fill();

        const baseGlow = ctx.createRadialGradient(cx, py, 2, cx, py, radius * 0.88);
        baseGlow.addColorStop(0, isDark ? 'rgba(125, 243, 255, 0.88)' : 'rgba(14, 116, 144, 0.45)');
        baseGlow.addColorStop(0.45, isDark ? 'rgba(56, 232, 255, 0.28)' : 'rgba(14, 116, 144, 0.16)');
        baseGlow.addColorStop(1, 'rgba(56, 232, 255, 0)');
        ctx.fillStyle = baseGlow;
        ctx.beginPath();
        ctx.ellipse(cx, py, radius * 0.9, radius * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = isDark ? 'rgba(125, 243, 255, 0.72)' : 'rgba(14, 116, 144, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(cx, py, radius * 0.7, radius * 0.095, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Outer spherical aura
      const auraColor = curAct === 'error' ? '251, 113, 133' : curAct === 'prefill' ? '167, 139, 250' : '56, 232, 255';
      const breathe = 1 + Math.sin(t * 2.1) * 0.06 + pulseRef.current * 0.22;
      const aura = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius * 1.45 * breathe);
      aura.addColorStop(0, `rgba(${auraColor}, ${isDark ? 0.34 : 0.18})`);
      aura.addColorStop(0.45, `rgba(167, 139, 250, ${isDark ? 0.18 : 0.09})`);
      aura.addColorStop(1, `rgba(${auraColor}, 0)`);
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.45 * breathe, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      if (isDark) ctx.globalCompositeOperation = 'lighter';

      // Projected inner neural constellation web
      const projNodes = sphereNodes.map((n) => ({
        ...project(n.x * 0.72, n.y * 0.72, n.z * 0.72, rotRef.current.rx, rotRef.current.ry),
        phase: n.phase,
      }));
      for (let i = 0; i < projNodes.length; i++) {
        const a = projNodes[i];
        for (let j = i + 1; j < projNodes.length; j++) {
          const b = projNodes[j];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < radius * 0.42) {
            ctx.strokeStyle = isDark
              ? `rgba(125, 211, 252, ${(1 - d / (radius * 0.42)) * 0.22})`
              : `rgba(14, 116, 144, ${(1 - d / (radius * 0.42)) * 0.16})`;
            ctx.lineWidth = 0.7;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
        const sparkAlpha = 0.4 + 0.5 * Math.sin(t * 2.6 + a.phase);
        ctx.fillStyle = `rgba(${i % 3 === 0 ? '251, 191, 36' : i % 2 === 0 ? '56, 232, 255' : '167, 139, 250'}, ${sparkAlpha * (isDark ? 0.9 : 0.65)})`;
        ctx.beginPath();
        ctx.arc(a.x, a.y, (1.1 + a.s * 0.9) * (1 + pulseRef.current * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }

      // 5 Gyroscopic glowing orbital rings + traveling token photon
      const ringSegs = 64;
      for (const ring of rings) {
        const rgb = curAct === 'error' ? '251, 113, 133' : isDark ? ring.color : ring.color === '56, 232, 255' ? '14, 116, 144' : ring.color === '251, 191, 36' ? '180, 83, 9' : '109, 40, 217';
        const phase = t * ring.speed;
        ctx.beginPath();
        ctx.strokeStyle = `rgba(${rgb}, ${isDark ? 0.78 : 0.58})`;
        ctx.lineWidth = ring.scale > 1 ? 2.1 : 1.4;
        for (let i = 0; i <= ringSegs; i++) {
          const ang = (i / ringSegs) * Math.PI * 2;
          const x0 = Math.cos(ang) * ring.scale;
          const y0 = Math.sin(ang) * ring.scale;
          // Apply ring tilt
          const y1 = y0 * Math.cos(ring.tiltX + phase * 0.14);
          const z1 = y0 * Math.sin(ring.tiltX + phase * 0.14);
          const x2 = x0 * Math.cos(ring.tiltZ) - y1 * Math.sin(ring.tiltZ);
          const y2 = x0 * Math.sin(ring.tiltZ) + y1 * Math.cos(ring.tiltZ);
          const pt = project(x2, y2, z1, rotRef.current.rx, rotRef.current.ry);
          if (i === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        }
        ctx.stroke();

        // Orbiting photon node
        const pAng = phase * 1.4;
        const px0 = Math.cos(pAng) * ring.scale;
        const py0 = Math.sin(pAng) * ring.scale;
        const py1 = py0 * Math.cos(ring.tiltX + phase * 0.14);
        const pz1 = py0 * Math.sin(ring.tiltX + phase * 0.14);
        const px2 = px0 * Math.cos(ring.tiltZ) - py1 * Math.sin(ring.tiltZ);
        const py2 = px0 * Math.sin(ring.tiltZ) + py1 * Math.cos(ring.tiltZ);
        const pp = project(px2, py2, pz1, rotRef.current.rx, rotRef.current.ry);
        const glow = ctx.createRadialGradient(pp.x, pp.y, 0, pp.x, pp.y, 10);
        glow.addColorStop(0, `rgba(255, 255, 255, ${isDark ? 0.95 : 0.7})`);
        glow.addColorStop(0.35, `rgba(${rgb}, 0.85)`);
        glow.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, 10, 0, Math.PI * 2);
        ctx.fill();
      }

      // Radiant core singularity
      const coreR = radius * (0.24 + pulseRef.current * 0.12 + Math.sin(t * 3.1) * 0.025);
      const core = ctx.createRadialGradient(cx, cy, 1, cx, cy, coreR * 1.8);
      core.addColorStop(0, isDark ? 'rgba(255, 255, 255, 0.98)' : 'rgba(255, 255, 255, 0.9)');
      core.addColorStop(0.28, `rgba(${auraColor}, 0.92)`);
      core.addColorStop(0.68, 'rgba(167, 139, 250, 0.42)');
      core.addColorStop(1, 'rgba(56, 232, 255, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(cx, cy, coreR * 1.8, 0, Math.PI * 2);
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
            <p className="font-display text-xs font-semibold uppercase tracking-[0.22em] text-[var(--text-primary)] drop-shadow-[0_0_10px_rgba(56,232,255,0.45)]">
              {label}
            </p>
          )}
          {sublabel && (
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
              {sublabel}
            </p>
          )}
        </div>
      )}
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Interactive orbital neural core visualization — drag to rotate, click to pulse"
        title="Drag to orbit · Click to pulse"
        onPointerDown={(e) => {
          rotRef.current.dragging = true;
          rotRef.current.lx = e.clientX;
          rotRef.current.ly = e.clientY;
          pulseRef.current = 1;
          (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!rotRef.current.dragging) return;
          const dx = e.clientX - rotRef.current.lx;
          const dy = e.clientY - rotRef.current.ly;
          rotRef.current.lx = e.clientX;
          rotRef.current.ly = e.clientY;
          rotRef.current.ry += dx * 0.012;
          rotRef.current.rx = Math.max(-1.2, Math.min(1.2, rotRef.current.rx + dy * 0.012));
          rotRef.current.vy = dx * 0.008;
          rotRef.current.vx = dy * 0.008;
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
