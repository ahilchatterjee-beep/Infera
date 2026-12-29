import { useEffect, useRef } from 'react';
import type { BackdropActivity } from '../../types/infera';
import { cn } from '../../utils/cn';

/**
 * High-amplitude holographic cyan -> blue -> violet spectrum waveform
 * matching the center dock console of the orbital cockpit reference.
 */
export function SynapseWaveform({
  activity = 'idle',
  speedMultiplier = 1,
  reducedMotion = false,
  className,
}: {
  activity?: BackdropActivity;
  speedMultiplier?: number;
  reducedMotion?: boolean;
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const actRef = useRef(activity);
  const spdRef = useRef(speedMultiplier);
  actRef.current = activity;
  spdRef.current = speedMultiplier;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const systemReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const animate = !reducedMotion && !systemReduced;

    const w = 440;
    const h = 38;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    let t = 0;
    let rafId = 0;
    const barCount = 72;

    const draw = () => {
      const a = actRef.current;
      const amp = a === 'retrieving' ? 0.87 : a === 'decoding' ? 1.0 : a === 'prefill' ? 0.78 : a === 'error' ? 0.62 : 0.56;
      const baseSpeed = a === 'decoding' ? 0.16 : a === 'prefill' ? 0.11 : 0.055;
      if (animate) t += baseSpeed * Math.max(0.2, spdRef.current);

      ctx.clearRect(0, 0, w, h);

      // Center baseline beam
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();

      const grad = ctx.createLinearGradient(0, 0, w, 0);
      if (a === 'error') {
        grad.addColorStop(0, 'rgba(251, 113, 133, 0.25)');
        grad.addColorStop(0.5, 'rgba(255, 191, 71, 0.98)');
        grad.addColorStop(1, 'rgba(251, 113, 133, 0.25)');
      } else {
        grad.addColorStop(0, 'rgba(0, 240, 255, 0.18)');
        grad.addColorStop(0.28, 'rgba(0, 240, 255, 0.98)');
        grad.addColorStop(0.52, 'rgba(96, 165, 250, 1)');
        grad.addColorStop(0.74, 'rgba(179, 102, 255, 0.98)');
        grad.addColorStop(1, 'rgba(179, 102, 255, 0.18)');
      }
      ctx.fillStyle = grad;

      const step = w / barCount;
      for (let i = 0; i < barCount; i++) {
        const u = i / (barCount - 1);
        const env = Math.pow(Math.sin(u * Math.PI), 0.78);
        const wave = Math.abs(Math.sin(t * 2.5 + i * 0.38) * Math.cos(t * 1.15 - i * 0.17)) + 0.14 * Math.abs(Math.sin(t * 4.2 + i * 0.7));
        const barH = Math.max(2, (3 + Math.min(1, wave) * (h - 6) * amp) * (0.28 + env * 0.92));
        const x = i * step + step * 0.2;
        const y = (h - barH) / 2;
        ctx.beginPath();
        ctx.roundRect(x, y, Math.max(2, step * 0.52), barH, 2);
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
      className={cn('block h-[34px] w-full max-w-[440px]', className)}
    />
  );
}
