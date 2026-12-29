import { useEffect, useRef } from 'react';
import type { BackdropActivity } from '../../types/infera';
import { cn } from '../../utils/cn';

/**
 * Live audio-style cyan-to-violet synapse frequency waveform inside the
 * curved bottom control dock. Calms down while idle, pulses energetically
 * during prefill and token decoding.
 */
export function SynapseWaveform({
  activity = 'idle',
  reducedMotion = false,
  className,
}: {
  activity?: BackdropActivity;
  reducedMotion?: boolean;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const actRef = useRef(activity);
  actRef.current = activity;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const systemReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const animate = !reducedMotion && !systemReduced;

    const w = 360;
    const h = 28;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let t = 0;
    let rafId = 0;
    const barCount = 56;

    const draw = () => {
      const a = actRef.current;
      const amp = a === 'decoding' ? 1.0 : a === 'prefill' ? 0.72 : a === 'error' ? 0.55 : 0.28;
      const speed = a === 'decoding' ? 0.14 : a === 'prefill' ? 0.09 : 0.035;
      if (animate) t += speed;

      ctx.clearRect(0, 0, w, h);
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      if (a === 'error') {
        grad.addColorStop(0, 'rgba(251, 113, 133, 0.25)');
        grad.addColorStop(0.5, 'rgba(251, 191, 36, 0.95)');
        grad.addColorStop(1, 'rgba(251, 113, 133, 0.25)');
      } else {
        grad.addColorStop(0, 'rgba(56, 232, 255, 0.25)');
        grad.addColorStop(0.32, 'rgba(56, 232, 255, 0.95)');
        grad.addColorStop(0.55, 'rgba(129, 140, 248, 0.98)');
        grad.addColorStop(0.75, 'rgba(167, 139, 250, 0.95)');
        grad.addColorStop(1, 'rgba(167, 139, 250, 0.22)');
      }
      ctx.fillStyle = grad;

      const step = w / barCount;
      for (let i = 0; i < barCount; i++) {
        const u = i / (barCount - 1);
        const env = Math.sin(u * Math.PI);
        const wave = Math.abs(Math.sin(t * 2.4 + i * 0.42) * Math.cos(t * 1.1 - i * 0.19));
        const barH = Math.max(2, (2 + wave * (h - 6) * amp) * (0.35 + env * 0.85));
        const x = i * step + step * 0.25;
        const y = (h - barH) / 2;
        ctx.beginPath();
        ctx.roundRect(x, y, Math.max(2, step * 0.46), barH, 2);
        ctx.fill();
      }

      if (animate) rafId = window.requestAnimationFrame(draw);
    };
    draw();
    return () => window.cancelAnimationFrame(rafId);
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn('block h-[26px] w-full max-w-[360px]', className)}
    />
  );
}
