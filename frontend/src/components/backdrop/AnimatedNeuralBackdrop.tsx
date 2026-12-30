import { useEffect, useRef } from 'react';
import type { BackdropActivity } from '../../types/infera';

interface AnimatedNeuralBackdropProps {
  theme: 'dark' | 'light';
  enabled?: boolean;
  intensity?: number; // 0..100
  speedMultiplier?: number; // 0.2..3
  reducedMotion?: boolean;
  activity?: BackdropActivity;
}

interface WarpStar {
  x: number;
  y: number;
  z: number;
  hue: 'cyan' | 'violet' | 'amber' | 'white';
}

interface EnergyOrb {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  hue: 'cyan' | 'violet' | 'amber';
  phase: number;
}

interface Shockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  alpha: number;
  hue: 'cyan' | 'violet';
}

function rgbFor(hue: 'cyan' | 'violet' | 'amber' | 'white', activity: BackdropActivity, theme: 'dark' | 'light'): string {
  if (hue === 'white') return theme === 'dark' ? '224, 246, 255' : '15, 23, 42';
  if (activity === 'error' && hue === 'violet') {
    return theme === 'dark' ? '251, 113, 133' : '190, 18, 60';
  }
  if (theme === 'light') {
    if (hue === 'cyan') return '8, 145, 178';
    if (hue === 'violet') return '109, 40, 217';
    return '180, 83, 9';
  }
  if (hue === 'cyan') return '0, 240, 255';
  if (hue === 'violet') return '179, 102, 255';
  return '255, 191, 71';
}

/**
 * Hyper-futuristic animated orbital bridge Canvas 2D backdrop:
 * - Deep cosmic nebula + warp-depth starfield rushing gently forward
 * - High-luminance braided twin-helix plasma ribbons (cyan, violet, amber)
 * - Curved metallic horizon rings & glowing holographic floor grid
 * - Magnetic cursor energy reticle + constellation beams + click shockwaves
 * - Live phase reactivity (idle / prefill / decoding / error) + user speed dial
 */
export function AnimatedNeuralBackdrop({
  theme,
  enabled = true,
  intensity = 88,
  speedMultiplier = 1,
  reducedMotion = false,
  activity = 'idle',
}: AnimatedNeuralBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerRef = useRef({ x: 0.5, y: 0.46, tx: 0.5, ty: 0.46, active: false });
  const wavesRef = useRef<Shockwave[]>([]);
  const activityRef = useRef(activity);
  const themeRef = useRef(theme);
  const intensityRef = useRef(intensity);
  const speedRef = useRef(speedMultiplier);

  activityRef.current = activity;
  themeRef.current = theme;
  intensityRef.current = intensity;
  speedRef.current = speedMultiplier;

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

    const starCount = 135;
    const starHues: Array<'cyan' | 'violet' | 'amber' | 'white'> = ['cyan', 'white', 'violet', 'white', 'amber', 'cyan'];
    const warpStars: WarpStar[] = Array.from({ length: starCount }, (_, i) => ({
      x: (Math.random() - 0.5) * 2.2,
      y: (Math.random() - 0.5) * 1.8,
      z: Math.random() * 1.6 + 0.1,
      hue: starHues[i % starHues.length],
    }));

    const orbCount = Math.min(62, Math.max(34, Math.floor((width * height) / 24000)));
    const orbHues: Array<'cyan' | 'violet' | 'amber'> = ['cyan', 'violet', 'cyan', 'amber', 'violet'];
    const orbs: EnergyOrb[] = Array.from({ length: orbCount }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.42,
      vy: (Math.random() - 0.5) * 0.30,
      r: 1.2 + Math.random() * 2.2,
      hue: orbHues[i % orbHues.length],
      phase: Math.random() * Math.PI * 2,
    }));

    const onPointerMove = (e: PointerEvent) => {
      pointerRef.current.tx = e.clientX / Math.max(1, width);
      pointerRef.current.ty = e.clientY / Math.max(1, height);
      pointerRef.current.active = true;
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest('button, input, textarea, select, a, [role="dialog"], [role="slider"]')) return;
      wavesRef.current.push(
        { x: e.clientX, y: e.clientY, r: 8, maxR: Math.min(width, height) * 0.38, alpha: 0.62, hue: 'cyan' },
        { x: e.clientX, y: e.clientY, r: 2, maxR: Math.min(width, height) * 0.24, alpha: 0.48, hue: 'violet' }
      );
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    let time = 0;
    let rafId = 0;
    let lastTs = performance.now();

    const draw = (dt: number, animate: boolean) => {
      const curTheme = themeRef.current;
      const curAct = activityRef.current;
      const factor = Math.max(0.05, Math.min(1.2, intensityRef.current / 100));
      const isDark = curTheme === 'dark';
      const phaseBoost = curAct === 'retrieving' ? 1.45 : curAct === 'decoding' ? 2.4 : curAct === 'prefill' ? 1.8 : curAct === 'error' ? 0.85 : 1;
      const spd = Math.max(0.15, speedRef.current) * phaseBoost;

      if (animate) time += dt * 0.001 * spd;

      const p = pointerRef.current;
      p.x += (p.tx - p.x) * (animate ? 0.07 : 1);
      p.y += (p.ty - p.y) * (animate ? 0.07 : 1);
      const px = (p.x - 0.5) * 68 * Math.min(1, factor);
      const py = (p.y - 0.5) * 42 * Math.min(1, factor);
      const mx = p.x * width;
      const my = p.y * height;

      // Rich deep-space orbital backdrop gradient
      const sky = ctx.createRadialGradient(width * 0.58 + px * 0.2, height * 0.46 + py * 0.15, 30, width * 0.5, height * 0.5, Math.max(width, height) * 0.85);
      if (isDark) {
        sky.addColorStop(0, '#0f2347');
        sky.addColorStop(0.32, '#08152e');
        sky.addColorStop(0.68, '#040a18');
        sky.addColorStop(1, '#01030a');
      } else {
        sky.addColorStop(0, '#f5fbff');
        sky.addColorStop(0.5, '#e2eefc');
        sky.addColorStop(1, '#cfe1f7');
      }
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Vivid cosmic nebula bloom pockets
      const nebulas = [
        { x: width * 0.26 + px * 0.35, y: height * 0.2 + py * 0.25, r: Math.max(width, height) * 0.44, rgb: rgbFor('cyan', curAct, curTheme), a: isDark ? 0.28 : 0.11 },
        { x: width * 0.66 - px * 0.38, y: height * 0.46 - py * 0.3, r: Math.max(width, height) * 0.46, rgb: rgbFor('violet', curAct, curTheme), a: isDark ? 0.32 : 0.12 },
        { x: width * 0.34 + px * 0.24, y: height * 0.42 + py * 0.22, r: Math.max(width, height) * 0.3, rgb: rgbFor('amber', curAct, curTheme), a: isDark ? 0.14 : 0.06 },
        { x: width * 0.54, y: height * 0.88, r: Math.max(width, height) * 0.38, rgb: rgbFor('cyan', curAct, curTheme), a: isDark ? 0.24 : 0.09 },
      ];
      for (const n of nebulas) {
        const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
        g.addColorStop(0, `rgba(${n.rgb}, ${Math.min(0.55, n.a * factor)})`);
        g.addColorStop(0.5, `rgba(${n.rgb}, ${n.a * 0.34 * factor})`);
        g.addColorStop(1, `rgba(${n.rgb}, 0)`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      }

      // Holographic perspective floor grid receding toward the center-right horizon
      ctx.save();
      const horizonY = height * 0.72;
      ctx.strokeStyle = isDark ? `rgba(0, 240, 255, ${0.14 * Math.min(1, factor)})` : `rgba(8, 145, 178, ${0.14 * Math.min(1, factor)})`;
      ctx.lineWidth = 1;
      for (let row = 0; row < 9; row++) {
        const pRow = ((row / 9) + (time * 0.16) % (1 / 9));
        const y = horizonY + Math.pow(pRow, 1.9) * (height - horizonY + 40);
        const alphaFade = Math.sin(pRow * Math.PI);
        ctx.strokeStyle = isDark ? `rgba(0, 240, 255, ${0.17 * alphaFade * Math.min(1, factor)})` : `rgba(8, 145, 178, ${0.14 * alphaFade * Math.min(1, factor)})`;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      const vanishX = width * 0.56 + px * 0.32;
      for (let i = -8; i <= 8; i++) {
        ctx.strokeStyle = isDark ? `rgba(0, 240, 255, ${0.11 * Math.min(1, factor)})` : `rgba(8, 145, 178, ${0.10 * Math.min(1, factor)})`;
        ctx.beginPath();
        ctx.moveTo(vanishX + i * 26, horizonY);
        ctx.lineTo(vanishX + i * (width * 0.19), height + 10);
        ctx.stroke();
      }
      ctx.restore();

      // Deep-space 3D warp starfield drifting past camera
      ctx.save();
      if (isDark) ctx.globalCompositeOperation = 'lighter';
      for (const s of warpStars) {
        if (animate) {
          s.z -= dt * 0.00018 * spd;
          if (s.z <= 0.08) {
            s.x = (Math.random() - 0.5) * 2.2;
            s.y = (Math.random() - 0.5) * 1.8;
            s.z = 1.65;
          }
        }
        const sx = width * 0.54 + (s.x / s.z) * width * 0.42 + px * (0.25 / s.z);
        const sy = height * 0.46 + (s.y / s.z) * height * 0.42 + py * (0.25 / s.z);
        const prevZ = s.z + 0.045 * Math.min(2.2, spd);
        const px0 = width * 0.54 + (s.x / prevZ) * width * 0.42 + px * (0.25 / prevZ);
        const py0 = height * 0.46 + (s.y / prevZ) * height * 0.42 + py * (0.25 / prevZ);
        if (sx < -40 || sx > width + 40 || sy < -40 || sy > height + 40) continue;
        const depth = Math.max(0, Math.min(1, 1 - s.z / 1.7));
        const rgb = rgbFor(s.hue, curAct, curTheme);
        ctx.strokeStyle = `rgba(${rgb}, ${depth * (isDark ? 0.65 : 0.35) * Math.min(1, factor)})`;
        ctx.lineWidth = Math.max(0.7, depth * 2.2);
        ctx.beginPath();
        ctx.moveTo(px0, py0);
        ctx.lineTo(sx, sy);
        ctx.stroke();
      }

      // Vivid braided twin-helix plasma ribbons sweeping diagonally across the cockpit
      const drawPlasmaRibbon = (
        startX: number,
        startY: number,
        ctrlX: number,
        ctrlY: number,
        endX: number,
        endY: number,
        palette: 'cyan' | 'violet' | 'amber',
        strands: number,
        twistFreq: number,
        twistAmp: number,
        phaseShift: number
      ) => {
        const rgb = rgbFor(palette, curAct, curTheme);
        const steps = 60;
        for (let s = 0; s < strands; s++) {
          const sr = s / Math.max(1, strands - 1) - 0.5;
          const isCore = Math.abs(sr) < 0.09;
          const alpha = (isDark ? (isCore ? 0.85 : 0.42) : (isCore ? 0.42 : 0.2)) * Math.min(1.15, factor);
          ctx.beginPath();
          ctx.strokeStyle = `rgba(${rgb}, ${alpha})`;
          ctx.lineWidth = isCore ? 2.6 : 1.15;
          for (let i = 0; i <= steps; i++) {
            const u = i / steps;
            const omt = 1 - u;
            const bx = omt * omt * startX + 2 * omt * u * ctrlX + u * u * endX;
            const by = omt * omt * startY + 2 * omt * u * ctrlY + u * u * endY;
            const twist = Math.sin(u * Math.PI * twistFreq - time * 1.35 + phaseShift + sr * 2.6) * twistAmp;
            const spread = sr * (48 + Math.cos(u * Math.PI * 2 + time * 0.7) * 18);
            const x = bx + twist + spread * 0.65 + px * (0.45 * u);
            const y = by + spread * 0.35 + py * (0.25 * u);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();

          // Racing glowing plasma photon packets along key strands
          if (s % 2 === 0 && factor > 0.15) {
            for (let pk = 0; pk < 2; pk++) {
              const u = ((time * 0.22 + pk * 0.5 + s * 0.13 + phaseShift * 0.1) % 1 + 1) % 1;
              const omt = 1 - u;
              const bx = omt * omt * startX + 2 * omt * u * ctrlX + u * u * endX;
              const by = omt * omt * startY + 2 * omt * u * ctrlY + u * u * endY;
              const twist = Math.sin(u * Math.PI * twistFreq - time * 1.35 + phaseShift + sr * 2.6) * twistAmp;
              const spread = sr * (48 + Math.cos(u * Math.PI * 2 + time * 0.7) * 18);
              const x = bx + twist + spread * 0.65 + px * (0.45 * u);
              const y = by + spread * 0.35 + py * (0.25 * u);
              const g = ctx.createRadialGradient(x, y, 0, x, y, 16);
              g.addColorStop(0, `rgba(255,255,255,${isDark ? 0.96 : 0.75})`);
              g.addColorStop(0.32, `rgba(${rgb}, 0.85)`);
              g.addColorStop(1, `rgba(${rgb}, 0)`);
              ctx.fillStyle = g;
              ctx.beginPath();
              ctx.arc(x, y, 16, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      };

      // Primary diagonal Temporal Helix wrapping left-of-chat up into the bridge
      drawPlasmaRibbon(width * 0.44, -30, width * 0.16, height * 0.38, width * 0.42, height + 30, 'cyan', 9, 3.2, 68, 0.2);
      drawPlasmaRibbon(width * 0.48, -30, width * 0.22, height * 0.44, width * 0.34, height + 30, 'violet', 8, 2.8, 76, 2.1);
      // Warm amber counter-strand wrapping from user prompt toward core
      drawPlasmaRibbon(width * 0.26, height * 0.18, width * 0.48, height * 0.34, width * 0.68, height * 0.48, 'amber', 5, 2.4, 34, 4.0);
      // Right energy stream sweeping behind right HUD
      drawPlasmaRibbon(width * 0.62, -20, width * 0.86, height * 0.36, width * 0.56, height * 0.88, 'violet', 6, 2.6, 52, 1.3);

      // Interactive neural constellation orbs + magnetic cursor filaments
      for (let i = 0; i < orbs.length; i++) {
        const o = orbs[i];
        if (animate) {
          o.x += o.vx * spd;
          o.y += o.vy * spd;
          if (o.x < -16) o.x = width + 16;
          if (o.x > width + 16) o.x = -16;
          if (o.y < -16) o.y = height + 16;
          if (o.y > height + 16) o.y = -16;
        }
        const rgb = rgbFor(o.hue, curAct, curTheme);
        const pulse = 0.6 + 0.4 * Math.sin(time * 2.2 + o.phase);
        const ox = o.x + px * 0.16;
        const oy = o.y + py * 0.16;

        ctx.fillStyle = `rgba(${rgb}, ${pulse * 0.85 * Math.min(1, factor) * (isDark ? 1 : 0.5)})`;
        ctx.beginPath();
        ctx.arc(ox, oy, o.r, 0, Math.PI * 2);
        ctx.fill();

        if (p.active && factor > 0.15) {
          const d = Math.hypot(ox - mx, oy - my);
          if (d < 190) {
            ctx.strokeStyle = `rgba(${rgbFor('cyan', curAct, curTheme)}, ${(1 - d / 190) * (isDark ? 0.48 : 0.22) * Math.min(1, factor)})`;
            ctx.lineWidth = 1.05;
            ctx.beginPath();
            ctx.moveTo(ox, oy);
            ctx.lineTo(mx, my);
            ctx.stroke();
          }
        }
      }

      // Subtle interactive cursor plasma aura
      if (p.active && isDark && factor > 0.15) {
        const cg = ctx.createRadialGradient(mx, my, 2, mx, my, 120);
        cg.addColorStop(0, `rgba(0, 240, 255, ${0.14 * Math.min(1, factor)})`);
        cg.addColorStop(0.5, `rgba(179, 102, 255, ${0.07 * Math.min(1, factor)})`);
        cg.addColorStop(1, 'rgba(0, 240, 255, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath();
        ctx.arc(mx, my, 120, 0, Math.PI * 2);
        ctx.fill();
      }

      // Double-ring shockwaves on click
      const nextWaves: Shockwave[] = [];
      for (const w of wavesRef.current) {
        if (animate) {
          w.r += dt * 0.34;
          w.alpha *= 0.955;
        }
        if (w.r < w.maxR && w.alpha > 0.015) {
          ctx.strokeStyle = `rgba(${rgbFor(w.hue, curAct, curTheme)}, ${w.alpha})`;
          ctx.lineWidth = 2;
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
    draw(16, false);

    if (shouldAnimate) {
      const loop = (ts: number) => {
        const dt = Math.min(48, Math.max(8, ts - lastTs));
        lastTs = ts;
        if (!document.hidden) draw(dt, true);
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
