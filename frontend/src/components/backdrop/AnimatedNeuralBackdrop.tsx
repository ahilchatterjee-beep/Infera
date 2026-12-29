import { useEffect, useRef } from 'react';
import type { BackdropActivity } from '../../types/infera';

interface AnimatedNeuralBackdropProps {
  theme: 'dark' | 'light';
  enabled?: boolean;
  intensity?: number; // 0..100
  reducedMotion?: boolean;
  activity?: BackdropActivity;
}

interface Star {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  hue: 'cyan' | 'violet' | 'amber';
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
}

function rgbFor(hue: 'cyan' | 'violet' | 'amber', activity: BackdropActivity, theme: 'dark' | 'light'): string {
  if (activity === 'error' && hue === 'violet') {
    return theme === 'dark' ? '251, 113, 133' : '190, 18, 60';
  }
  if (theme === 'light') {
    if (hue === 'cyan') return '14, 116, 144';
    if (hue === 'violet') return '109, 40, 217';
    return '180, 83, 9';
  }
  if (hue === 'cyan') return '56, 232, 255';
  if (hue === 'violet') return '167, 139, 250';
  return '251, 191, 36';
}

/**
 * Orbital Quantum Cockpit animated Canvas 2D backdrop:
 * - Curved metallic architectural canopy arches & glowing ice-cyan light ribs
 * - Twin-helix energy ribbons sweeping behind the workspace
 * - Deep starfield dust + gentle constellation vectors with pointer parallax
 * - Click shockwaves & phase-reactive speed (idle / prefill / decoding / error)
 */
export function AnimatedNeuralBackdrop({
  theme,
  enabled = true,
  intensity = 78,
  reducedMotion = false,
  activity = 'idle',
}: AnimatedNeuralBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0.5, y: 0.48, tx: 0.5, ty: 0.48, active: false });
  const wavesRef = useRef<Shockwave[]>([]);
  const activityRef = useRef(activity);
  const themeRef = useRef(theme);
  const intensityRef = useRef(intensity);

  activityRef.current = activity;
  themeRef.current = theme;
  intensityRef.current = intensity;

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

    const starCount = Math.min(84, Math.max(40, Math.floor((width * height) / 18000)));
    const hues: Array<'cyan' | 'violet' | 'amber'> = ['cyan', 'cyan', 'violet', 'violet', 'amber'];
    const stars: Star[] = Array.from({ length: starCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.7 + Math.random() * 1.9,
      vx: (Math.random() - 0.5) * 0.22,
      vy: (Math.random() - 0.5) * 0.16,
      phase: Math.random() * Math.PI * 2,
      hue: hues[i % hues.length],
    }));

    const onPointerMove = (e: PointerEvent) => {
      pointerRef.current.tx = e.clientX / Math.max(1, width);
      pointerRef.current.ty = e.clientY / Math.max(1, height);
      pointerRef.current.active = true;
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, input, textarea, select, a, [role="dialog"], [role="slider"]')) return;
      wavesRef.current.push({ x: e.clientX, y: e.clientY, r: 8, maxR: Math.min(width, height) * 0.34, alpha: 0.42 });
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
        curActivity === 'decoding' ? 2.2 : curActivity === 'prefill' ? 1.65 : curActivity === 'error' ? 0.7 : 1;

      if (animate) time += dt * 0.001 * speedMult;

      const p = pointerRef.current;
      p.x += (p.tx - p.x) * (animate ? 0.05 : 1);
      p.y += (p.ty - p.y) * (animate ? 0.05 : 1);
      const px = (p.x - 0.5) * 44 * factor;
      const py = (p.y - 0.5) * 28 * factor;

      // Deep orbital sky gradient
      const sky = ctx.createRadialGradient(width * 0.52 + px * 0.25, height * 0.45 + py * 0.2, 20, width * 0.5, height * 0.5, Math.max(width, height) * 0.78);
      if (isDark) {
        sky.addColorStop(0, '#0c1933');
        sky.addColorStop(0.45, '#071022');
        sky.addColorStop(1, '#02050c');
      } else {
        sky.addColorStop(0, '#f4f9ff');
        sky.addColorStop(0.55, '#e7f0fb');
        sky.addColorStop(1, '#d9e7f8');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Ambient orbital halos
      const halos = [
        { x: width * 0.28 + px * 0.3, y: height * 0.14 + py * 0.2, r: Math.max(width, height) * 0.42, rgb: rgbFor('cyan', curActivity, curTheme), a: isDark ? 0.16 : 0.08 },
        { x: width * 0.68 - px * 0.35, y: height * 0.52 - py * 0.25, r: Math.max(width, height) * 0.44, rgb: rgbFor('violet', curActivity, curTheme), a: isDark ? 0.18 : 0.08 },
        { x: width * 0.32 + px * 0.2, y: height * 0.42 + py * 0.3, r: Math.max(width, height) * 0.28, rgb: rgbFor('amber', curActivity, curTheme), a: isDark ? 0.08 : 0.04 },
      ];
      for (const h of halos) {
        const g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, h.r);
        g.addColorStop(0, `rgba(${h.rgb}, ${h.a * factor})`);
        g.addColorStop(0.55, `rgba(${h.rgb}, ${h.a * 0.25 * factor})`);
        g.addColorStop(1, `rgba(${h.rgb}, 0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      }

      // Curved orbital canopy architecture horizon rings
      ctx.save();
      ctx.strokeStyle = isDark ? `rgba(56, 232, 255, ${0.12 * factor})` : `rgba(14, 116, 144, ${0.12 * factor})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(width * 0.5 + px * 0.08, height * -0.45, width * 0.78, height * 0.62, 0, 0.22 * Math.PI, 0.78 * Math.PI);
      ctx.stroke();

      ctx.strokeStyle = isDark ? `rgba(56, 232, 255, ${0.09 * factor})` : `rgba(14, 116, 144, ${0.09 * factor})`;
      ctx.beginPath();
      ctx.ellipse(width * 0.5 + px * 0.08, height * 1.42, width * 0.85, height * 0.66, 0, 1.2 * Math.PI, 1.8 * Math.PI);
      ctx.stroke();

      // Subtle vertical cockpit perspective grid arcs
      ctx.lineWidth = 1;
      for (let i = -3; i <= 3; i++) {
        const bx = width * 0.5 + i * (width * 0.145);
        ctx.strokeStyle = isDark ? `rgba(56, 232, 255, ${0.032 * factor})` : `rgba(14, 116, 144, ${0.04 * factor})`;
        ctx.beginPath();
        ctx.moveTo(bx + px * 0.06, 0);
        ctx.quadraticCurveTo(width * 0.5 + i * (width * 0.195), height * 0.5, bx + px * 0.06, height);
        ctx.stroke();
      }
      ctx.restore();

      // Sweeping glowing twin-helix ribbons (left-center & upper diagonal echoing reference!)
      ctx.save();
      if (isDark) ctx.globalCompositeOperation = 'lighter';

      const drawHelix = (centerXRatio: number, sway: number, strands: number, palette: 'cyan' | 'violet' | 'amber', phaseShift: number) => {
        const rgb = rgbFor(palette, curActivity, curTheme);
        const steps = 48;
        for (let s = 0; s < strands; s++) {
          const offset = (s - (strands - 1) / 2) * 14;
          const baseAlpha = (isDark ? 0.28 : 0.14) * factor * (1 - Math.abs(s - (strands - 1) / 2) / strands);
          const boost = curActivity === 'decoding' ? 1.38 : curActivity === 'prefill' ? 1.22 : 1;
          const grad = ctx.createLinearGradient(width * centerXRatio, 0, width * centerXRatio, height);
          grad.addColorStop(0, `rgba(${rgb}, 0)`);
          grad.addColorStop(0.28, `rgba(${rgb}, ${baseAlpha * boost})`);
          grad.addColorStop(0.58, `rgba(${rgb}, ${baseAlpha * 1.25 * boost})`);
          grad.addColorStop(0.88, `rgba(${rgb}, ${baseAlpha * 0.5 * boost})`);
          grad.addColorStop(1, `rgba(${rgb}, 0)`);

          ctx.beginPath();
          ctx.strokeStyle = grad;
          ctx.lineWidth = s === Math.floor(strands / 2) ? 1.8 : 0.9;
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const y = u * height;
            const x =
              width * centerXRatio +
              Math.sin(u * Math.PI * 2.2 + time * 0.55 + phaseShift + s * 0.24) * sway +
              Math.cos(u * Math.PI * 4.1 - time * 0.35 + phaseShift) * (sway * 0.22) +
              offset +
              px * (0.35 - Math.abs(u - 0.5) * 0.3);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();

          // Traveling plasma spark along central strand
          if (s === Math.floor(strands / 2) && factor > 0.15) {
            const u = ((time * 0.14 + phaseShift * 0.3) % 1 + 1) % 1;
            const y = u * height;
            const x =
              width * centerXRatio +
              Math.sin(u * Math.PI * 2.2 + time * 0.55 + phaseShift + s * 0.24) * sway +
              Math.cos(u * Math.PI * 4.1 - time * 0.35 + phaseShift) * (sway * 0.22) +
              offset +
              px * (0.35 - Math.abs(u - 0.5) * 0.3);
            const sp = ctx.createRadialGradient(x, y, 0, x, y, 16);
            sp.addColorStop(0, `rgba(${rgb}, ${0.85 * factor})`);
            sp.addColorStop(1, `rgba(${rgb}, 0)`);
            ctx.fillStyle = sp;
            ctx.beginPath();
            ctx.arc(x, y, 16, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      };

      drawHelix(0.32, 95, 7, 'cyan', 0.4);
      drawHelix(0.35, 110, 6, 'violet', 2.4);
      drawHelix(0.76, 80, 5, 'amber', 4.1);

      // Floating orbital stars + constellation links
      const mx = p.x * width;
      const my = p.y * height;
      for (let i = 0; i < stars.length; i++) {
        const st = stars[i];
        if (animate) {
          st.x += st.vx * speedMult;
          st.y += st.vy * speedMult;
          if (st.x < -12) st.x = width + 12;
          if (st.x > width + 12) st.x = -12;
          if (st.y < -12) st.y = height + 12;
          if (st.y > height + 12) st.y = -12;
        }
        const rgb = rgbFor(st.hue, curActivity, curTheme);
        const tw = 0.55 + 0.45 * Math.sin(time * 1.6 + st.phase);
        ctx.fillStyle = `rgba(${rgb}, ${tw * 0.72 * factor * (isDark ? 1 : 0.42)})`;
        ctx.beginPath();
        ctx.arc(st.x + px * 0.14, st.y + py * 0.14, st.r, 0, Math.PI * 2);
        ctx.fill();

        if (p.active && factor > 0.15) {
          const sx = st.x + px * 0.14;
          const sy = st.y + py * 0.14;
          const d = Math.hypot(sx - mx, sy - my);
          if (d < 150) {
            ctx.strokeStyle = `rgba(${rgbFor('cyan', curActivity, curTheme)}, ${(1 - d / 150) * (isDark ? 0.28 : 0.12) * factor})`;
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.lineTo(mx, my);
            ctx.stroke();
          }
        }
      }

      // Shockwaves on empty canvas click
      const nextWaves: Shockwave[] = [];
      for (const w of wavesRef.current) {
        if (animate) {
          w.r += dt * 0.28;
          w.alpha *= 0.962;
        }
        if (w.r < w.maxR && w.alpha > 0.015) {
          ctx.strokeStyle = `rgba(${rgbFor('cyan', curActivity, curTheme)}, ${w.alpha * factor})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2);
          ctx.stroke();
          nextWaves.push(w);
        }
      }
      wavesRef.current = nextWaves;

      ctx.restore();
    };

    const shouldAnimate = !reducedMotion && !systemReduced;
    drawFrame(16, false);

    if (shouldAnimate) {
      const loop = (ts: number) => {
        const dt = Math.min(48, Math.max(8, ts - lastTs));
        lastTs = ts;
        if (!document.hidden) drawFrame(dt, true);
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
    return <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 bg-[var(--bg)]" />;
  }

  return <canvas ref={canvasRef} aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 block h-full w-full" />;
}
