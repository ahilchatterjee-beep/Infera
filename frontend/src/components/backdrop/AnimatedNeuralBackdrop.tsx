import { useEffect, useRef } from 'react';
import type { BackdropActivity } from '../../types/infera';

interface AnimatedNeuralBackdropProps {
  theme: 'dark' | 'light';
  enabled?: boolean;
  intensity?: number; // 0..100
  reducedMotion?: boolean;
  activity?: BackdropActivity;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hue: 'indigo' | 'teal' | 'violet';
  alpha: number;
  phase: number;
}

interface Ripple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
}

interface FiberRibbon {
  yRatio: number;
  amplitude: number;
  frequency: number;
  speed: number;
  phase: number;
  tilt: number;
  width: number;
  strands: number;
  palette: 'indigo' | 'teal' | 'violet';
}

const RIBBONS: FiberRibbon[] = [
  { yRatio: 0.24, amplitude: 95, frequency: 1.4, speed: 0.22, phase: 0.2, tilt: -0.26, width: 1.6, strands: 7, palette: 'teal' },
  { yRatio: 0.36, amplitude: 118, frequency: 1.15, speed: 0.18, phase: 1.9, tilt: -0.18, width: 1.4, strands: 8, palette: 'indigo' },
  { yRatio: 0.58, amplitude: 132, frequency: 0.95, speed: 0.16, phase: 3.4, tilt: 0.21, width: 1.5, strands: 7, palette: 'violet' },
  { yRatio: 0.78, amplitude: 84, frequency: 1.55, speed: 0.24, phase: 4.8, tilt: -0.14, width: 1.2, strands: 6, palette: 'teal' },
];

function getPaletteRGB(palette: 'indigo' | 'teal' | 'violet', activity: BackdropActivity, theme: 'dark' | 'light'): string {
  if (activity === 'error' && palette === 'violet') {
    return theme === 'dark' ? '248, 113, 113' : '185, 28, 28';
  }
  if (theme === 'light') {
    if (palette === 'teal') return '13, 148, 136';
    if (palette === 'violet') return '124, 58, 237';
    return '79, 70, 229';
  }
  if (palette === 'teal') return '45, 212, 191';
  if (palette === 'violet') return '167, 139, 250';
  return '129, 140, 248';
}

export function AnimatedNeuralBackdrop({
  theme,
  enabled = true,
  intensity = 72,
  reducedMotion = false,
  activity = 'idle',
}: AnimatedNeuralBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, active: false });
  const ripplesRef = useRef<Ripple[]>([]);
  const activityRef = useRef<BackdropActivity>(activity);
  const themeRef = useRef(theme);
  const intensityRef = useRef(intensity);
  const reducedRef = useRef(reducedMotion);

  activityRef.current = activity;
  themeRef.current = theme;
  intensityRef.current = intensity;
  reducedRef.current = reducedMotion;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !enabled) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const systemReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const particleCount = Math.min(54, Math.max(26, Math.floor((width * height) / 28000)));
    const palettes: Array<'indigo' | 'teal' | 'violet'> = ['indigo', 'teal', 'violet'];
    const particles: Particle[] = Array.from({ length: particleCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.24,
      vy: (Math.random() - 0.5) * 0.18,
      r: 1.1 + Math.random() * 1.9,
      hue: palettes[i % palettes.length],
      alpha: 0.22 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
    }));

    const onPointerMove = (e: PointerEvent) => {
      pointerRef.current.tx = e.clientX / Math.max(1, width);
      pointerRef.current.ty = e.clientY / Math.max(1, height);
      pointerRef.current.active = true;
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      // Only ripple when clicking non-control surfaces so UI remains calm.
      if (target && target.closest('button, input, textarea, select, a, [role="dialog"]')) return;
      ripplesRef.current.push({
        x: e.clientX,
        y: e.clientY,
        r: 8,
        maxR: Math.min(width, height) * 0.28,
        alpha: 0.34,
      });
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    let time = 0;
    let rafId = 0;
    let lastTs = performance.now();

    const drawFrame = (dt: number, animate: boolean) => {
      const curTheme = themeRef.current;
      const curActivity = activityRef.current;
      const factor = Math.max(0, Math.min(1, intensityRef.current / 100));
      const isDark = curTheme === 'dark';

      const speedMult =
        curActivity === 'decoding' ? 2.15 : curActivity === 'prefill' ? 1.65 : curActivity === 'error' ? 0.75 : 1;

      if (animate) {
        time += dt * 0.001 * speedMult;
      }

      // Smooth pointer spring
      const p = pointerRef.current;
      p.x += (p.tx - p.x) * (animate ? 0.05 : 1);
      p.y += (p.ty - p.y) * (animate ? 0.05 : 1);
      const pxOffset = (p.x - 0.5) * 48 * factor;
      const pyOffset = (p.y - 0.5) * 34 * factor;

      // Clear & paint base ambient radial aurora
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = isDark ? '#0B0D10' : '#FAFAFB';
      ctx.fillRect(0, 0, width, height);

      const glows = [
        { x: width * 0.16 + pxOffset * 0.35, y: height * 0.14 + pyOffset * 0.35, r: Math.max(width, height) * 0.44, rgb: getPaletteRGB('teal', curActivity, curTheme), a: isDark ? 0.14 : 0.07 },
        { x: width * 0.78 - pxOffset * 0.4, y: height * 0.22 - pyOffset * 0.25, r: Math.max(width, height) * 0.48, rgb: getPaletteRGB('indigo', curActivity, curTheme), a: isDark ? 0.18 : 0.08 },
        { x: width * 0.62 + pxOffset * 0.2, y: height * 0.86 - pyOffset * 0.35, r: Math.max(width, height) * 0.42, rgb: getPaletteRGB('violet', curActivity, curTheme), a: isDark ? 0.14 : 0.06 },
      ];

      for (const g of glows) {
        const grad = ctx.createRadialGradient(g.x, g.y, 0, g.x, g.y, g.r);
        grad.addColorStop(0, `rgba(${g.rgb}, ${g.a * factor})`);
        grad.addColorStop(0.55, `rgba(${g.rgb}, ${g.a * 0.28 * factor})`);
        grad.addColorStop(1, `rgba(${g.rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);
      }

      // Draw subtle architectural grid lines fading near edges
      ctx.strokeStyle = isDark ? `rgba(129, 140, 248, ${0.032 * factor})` : `rgba(79, 70, 229, ${0.035 * factor})`;
      ctx.lineWidth = 1;
      const gridStep = 56;
      ctx.beginPath();
      for (let gx = (pxOffset * 0.15) % gridStep; gx < width; gx += gridStep) {
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, height);
      }
      for (let gy = (pyOffset * 0.15) % gridStep; gy < height; gy += gridStep) {
        ctx.moveTo(0, gy);
        ctx.lineTo(width, gy);
      }
      ctx.stroke();

      // Diagonal fiber-optic neural wave ribbons
      ctx.save();
      if (isDark) {
        ctx.globalCompositeOperation = 'lighter';
      }

      const steps = 42;
      for (const ribbon of RIBBONS) {
        const rgb = getPaletteRGB(ribbon.palette, curActivity, curTheme);
        for (let s = 0; s < ribbon.strands; s++) {
          const strandRatio = s / Math.max(1, ribbon.strands - 1);
          const spread = (strandRatio - 0.5) * (isDark ? 92 : 76);
          const baseAlpha = (isDark ? 0.26 : 0.14) * factor * (1 - Math.abs(strandRatio - 0.5) * 1.15);
          const activityBoost = curActivity === 'decoding' ? 1.32 : curActivity === 'prefill' ? 1.2 : 1;

          const grad = ctx.createLinearGradient(0, height * ribbon.yRatio, width, height * ribbon.yRatio);
          grad.addColorStop(0, `rgba(${rgb}, 0)`);
          grad.addColorStop(0.24, `rgba(${rgb}, ${baseAlpha * 0.85 * activityBoost})`);
          grad.addColorStop(0.55, `rgba(${rgb}, ${baseAlpha * 1.2 * activityBoost})`);
          grad.addColorStop(0.84, `rgba(${rgb}, ${baseAlpha * 0.7 * activityBoost})`);
          grad.addColorStop(1, `rgba(${rgb}, 0)`);

          ctx.beginPath();
          ctx.strokeStyle = grad;
          ctx.lineWidth = ribbon.width * (s === Math.floor(ribbon.strands / 2) ? 1.45 : 0.85);

          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const x = u * (width + 120) - 60;
            const diag = (u - 0.5) * height * ribbon.tilt;
            const wave1 = Math.sin(u * Math.PI * 2 * ribbon.frequency + time * ribbon.speed * 2 + ribbon.phase + s * 0.22) * ribbon.amplitude * (0.45 + 0.55 * factor);
            const wave2 = Math.cos(u * Math.PI * 3.1 - time * ribbon.speed * 1.3 + s * 0.34) * (ribbon.amplitude * 0.26);
            const pointerPull = Math.exp(-Math.pow((u - p.x) * 2.4, 2)) * (p.y - 0.5) * 58 * factor;
            const y = height * ribbon.yRatio + diag + spread + wave1 + wave2 + pointerPull;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();

          // Traveling token pulse dot along center strand
          if (s === Math.floor(ribbon.strands / 2) && factor > 0.15) {
            const u = ((time * ribbon.speed * 0.42 + ribbon.phase * 0.25) % 1 + 1) % 1;
            const x = u * (width + 120) - 60;
            const diag = (u - 0.5) * height * ribbon.tilt;
            const wave1 = Math.sin(u * Math.PI * 2 * ribbon.frequency + time * ribbon.speed * 2 + ribbon.phase + s * 0.22) * ribbon.amplitude * (0.45 + 0.55 * factor);
            const wave2 = Math.cos(u * Math.PI * 3.1 - time * ribbon.speed * 1.3 + s * 0.34) * (ribbon.amplitude * 0.26);
            const pointerPull = Math.exp(-Math.pow((u - p.x) * 2.4, 2)) * (p.y - 0.5) * 58 * factor;
            const y = height * ribbon.yRatio + diag + spread + wave1 + wave2 + pointerPull;

            const pulseGrad = ctx.createRadialGradient(x, y, 0, x, y, curActivity === 'decoding' ? 18 : 13);
            pulseGrad.addColorStop(0, `rgba(${rgb}, ${Math.min(0.95, 0.72 * factor * activityBoost)})`);
            pulseGrad.addColorStop(0.35, `rgba(${rgb}, ${0.28 * factor})`);
            pulseGrad.addColorStop(1, `rgba(${rgb}, 0)`);
            ctx.fillStyle = pulseGrad;
            ctx.beginPath();
            ctx.arc(x, y, curActivity === 'decoding' ? 18 : 13, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Neural constellation particles + faint links
      const mx = p.x * width;
      const my = p.y * height;

      for (let i = 0; i < particles.length; i++) {
        const pt = particles[i];
        if (animate) {
          pt.x += pt.vx * speedMult;
          pt.y += pt.vy * speedMult;
          if (pt.x < -20) pt.x = width + 20;
          if (pt.x > width + 20) pt.x = -20;
          if (pt.y < -20) pt.y = height + 20;
          if (pt.y > height + 20) pt.y = -20;
        }
        const rgb = getPaletteRGB(pt.hue, curActivity, curTheme);
        const twinkle = 0.65 + 0.35 * Math.sin(time * 1.4 + pt.phase);
        ctx.fillStyle = `rgba(${rgb}, ${pt.alpha * twinkle * factor * (isDark ? 0.9 : 0.45)})`;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();

        // Nearby link lines
        for (let j = i + 1; j < particles.length; j++) {
          const other = particles[j];
          const dx = pt.x - other.x;
          const dy = pt.y - other.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 130) {
            const linkAlpha = (1 - dist / 130) * (isDark ? 0.14 : 0.08) * factor;
            ctx.strokeStyle = `rgba(${rgb}, ${linkAlpha})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(pt.x, pt.y);
            ctx.lineTo(other.x, other.y);
            ctx.stroke();
          }
        }

        // Gentle magnetic filament toward cursor
        if (p.active && factor > 0.15) {
          const md = Math.hypot(pt.x - mx, pt.y - my);
          if (md < 180) {
            ctx.strokeStyle = `rgba(${getPaletteRGB('teal', curActivity, curTheme)}, ${(1 - md / 180) * (isDark ? 0.24 : 0.12) * factor})`;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(pt.x, pt.y);
            ctx.lineTo(mx, my);
            ctx.stroke();
          }
        }
      }

      // Interactive ripples
      if (ripplesRef.current.length) {
        const nextRipples: Ripple[] = [];
        for (const r of ripplesRef.current) {
          if (animate) {
            r.r += dt * 0.22;
            r.alpha *= 0.965;
          }
          if (r.r < r.maxR && r.alpha > 0.01) {
            const rgb = getPaletteRGB(curActivity === 'error' ? 'violet' : 'teal', curActivity, curTheme);
            ctx.strokeStyle = `rgba(${rgb}, ${r.alpha * factor})`;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
            ctx.stroke();
            nextRipples.push(r);
          }
        }
        ripplesRef.current = nextRipples;
      }

      ctx.restore();
    };

    const shouldAnimate = !reducedRef.current && !systemReduced;
    drawFrame(16, false);

    if (shouldAnimate) {
      const loop = (ts: number) => {
        const dt = Math.min(48, Math.max(8, ts - lastTs));
        lastTs = ts;
        if (!document.hidden) {
          drawFrame(dt, true);
        }
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [enabled, reducedMotion]);

  if (!enabled) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 bg-[var(--bg)]"
      />
    );
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 block h-full w-full"
    />
  );
}
