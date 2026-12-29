import { useRef } from 'react';
import { cn } from '../../utils/cn';

interface RotaryDialProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  displayValue: string;
  onChange: (next: number) => void;
  onReset?: () => void;
  disabled?: boolean;
  tone?: 'cyan' | 'violet' | 'amber';
  size?: number;
}

/**
 * Interactive cockpit rotary knob dial directly inspired by the curved bottom
 * control dock in the reference design.
 * Supports: vertical drag, mouse wheel, Arrow keys, Home/End, double-click reset.
 */
export function RotaryDial({
  label,
  value,
  min,
  max,
  step = 0.1,
  displayValue,
  onChange,
  onReset,
  disabled = false,
  tone = 'cyan',
  size = 56,
}: RotaryDialProps) {
  const dragRef = useRef<{ y: number; startVal: number } | null>(null);
  const clamped = Math.max(min, Math.min(max, value));
  const ratio = max === min ? 0 : (clamped - min) / (max - min);

  // Arc from -135 deg to +135 deg
  const startDeg = -135;
  const sweepDeg = 270;
  const angleDeg = startDeg + ratio * sweepDeg;
  const r = 22;
  const cx = 32;
  const cy = 32;
  const circum = 2 * Math.PI * r;
  const trackLen = (sweepDeg / 360) * circum;
  const activeLen = trackLen * ratio;

  const strokeColor =
    tone === 'violet'
      ? 'var(--accent-violet)'
      : tone === 'amber'
      ? 'var(--accent-amber)'
      : 'var(--accent)';

  const snap = (raw: number) => {
    const stepped = Math.round((raw - min) / step) * step + min;
    return Number(Math.max(min, Math.min(max, stepped)).toFixed(4));
  };

  return (
    <div
      className={cn(
        'flex flex-col items-center gap-0.5 select-none',
        disabled && 'opacity-40 pointer-events-none'
      )}
    >
      <span className="font-mono text-[8.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
        {label}
      </span>
      <div
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clamped}
        aria-valuetext={displayValue}
        aria-disabled={disabled}
        title={`${label}: ${displayValue} — Drag vertically, scroll wheel, or double-click to reset`}
        onPointerDown={(e) => {
          if (disabled) return;
          dragRef.current = { y: e.clientY, startVal: clamped };
          (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current || disabled) return;
          const deltaY = dragRef.current.y - e.clientY;
          const deltaVal = (deltaY / 110) * (max - min);
          onChange(snap(dragRef.current.startVal + deltaVal));
        }}
        onPointerUp={() => {
          dragRef.current = null;
        }}
        onDoubleClick={() => onReset?.()}
        onWheel={(e) => {
          if (disabled) return;
          e.preventDefault();
          const dir = e.deltaY < 0 ? 1 : -1;
          onChange(snap(clamped + dir * step));
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
            e.preventDefault();
            onChange(snap(clamped + step));
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
            e.preventDefault();
            onChange(snap(clamped - step));
          } else if (e.key === 'Home') {
            e.preventDefault();
            onChange(min);
          } else if (e.key === 'End') {
            e.preventDefault();
            onChange(max);
          }
        }}
        style={{ width: size, height: size }}
        className="relative cursor-ns-resize rounded-full focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
      >
        <svg viewBox="0 0 64 64" className="h-full w-full overflow-visible">
          {/* Outer tick dots */}
          {[0, 0.25, 0.5, 0.75, 1].map((p) => {
            const a = ((startDeg + p * sweepDeg - 90) * Math.PI) / 180;
            return (
              <circle
                key={p}
                cx={cx + Math.cos(a) * 28}
                cy={cy + Math.sin(a) * 28}
                r={p === 0 || p === 0.5 || p === 1 ? 1.3 : 0.9}
                fill="var(--text-muted)"
                opacity="0.65"
              />
            );
          })}
          {/* Base arc track */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="var(--surface-selected)"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeDasharray={`${trackLen} ${circum}`}
            transform={`rotate(${startDeg - 90} ${cx} ${cy})`}
          />
          {/* Glowing active arc */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeDasharray={`${activeLen} ${circum}`}
            transform={`rotate(${startDeg - 90} ${cx} ${cy})`}
            style={{ filter: `drop-shadow(0 0 5px ${strokeColor})` }}
          />
          {/* Physical knob body */}
          <circle
            cx={cx}
            cy={cy}
            r={16.5}
            fill="var(--surface-elevated)"
            stroke="var(--border-strong)"
            strokeWidth="1.2"
          />
          <circle
            cx={cx}
            cy={cy}
            r={13}
            fill="var(--code-bg)"
            stroke="rgba(255,255,255,0.08)"
            strokeWidth="1"
          />
          {/* Indicator needle */}
          <g transform={`rotate(${angleDeg} ${cx} ${cy})`}>
            <line
              x1={cx}
              y1={cy - 5}
              x2={cx}
              y2={cy - 14.5}
              stroke={strokeColor}
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </g>
        </svg>
      </div>
      <span className="font-mono text-[10.5px] font-semibold tabular-nums text-[var(--text-primary)] leading-none">
        {displayValue}
      </span>
    </div>
  );
}
