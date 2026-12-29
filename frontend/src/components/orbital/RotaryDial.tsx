import { useEffect, useRef, useState } from 'react';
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
  disabledText?: string;
  tone?: 'cyan' | 'violet' | 'amber';
  size?: number;
}

/**
 * Pure clamp + deadzone-safe ratio calculator exported for direct verification.
 * Prevents wrapping from 0 -> 1 or 1 -> 0 when dragging across the 6 o'clock deadzone.
 */
export function computeSafeDialRatio(
  dx: number,
  dy: number,
  prevRatio: number,
  isInitialClick: boolean
): number | null {
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return null;

  const startDeg = -135;
  const sweepDeg = 270;
  // Angle clockwise from 12 o'clock: -180..+180
  let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
  if (deg > 180) deg -= 360;

  // Inside the 6 o'clock bottom deadzone (between +135 and -135):
  if (deg > 135 || deg < -135) {
    if (isInitialClick) return deg < 0 ? 0 : 1;
    // Stay pinned at whichever stop the knob is already closer to — NEVER wrap!
    return prevRatio <= 0.5 ? 0 : 1;
  }

  const candidate = Math.max(0, Math.min(1, (deg - startDeg) / sweepDeg));
  // Guard against fast drags crossing straight from one stop across the deadzone in one frame
  if (!isInitialClick && Math.abs(candidate - prevRatio) > 0.55) {
    return prevRatio <= 0.5 ? 0 : 1;
  }
  return candidate;
}

/**
 * Interactive cockpit rotary knob dial.
 * - Drag vertically or radially without ever wrapping 0 <-> max across the deadzone
 * - Click directly on the outer arc to jump to a position
 * - Mouse wheel rotates smoothly (non-passive listener, prevents page scroll)
 * - Arrow keys / Home / End adjust precisely; double-click resets to default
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
  disabledText,
  tone = 'cyan',
  size = 50,
}: RotaryDialProps) {
  const dialRef = useRef<HTMLDivElement | null>(null);
  const lastRatioRef = useRef(0);
  const dragRef = useRef<{ mode: 'radial' | 'vertical'; startY: number; startVal: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const clamped = Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
  const ratio = max === min ? 0 : (clamped - min) / (max - min);
  lastRatioRef.current = ratio;

  // Arc sweeps 270 deg clockwise from bottom-left (-135 deg) to bottom-right (+135 deg)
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

  // Snap cleanly to multiples of step (keeping min/max exact, avoiding 1025 instead of 1024 when min=1, step=16)
  const snap = (raw: number) => {
    const bounded = Math.max(min, Math.min(max, raw));
    if (bounded <= min) return min;
    if (bounded >= max) return max;
    const base = step >= 1 ? 0 : min;
    const snapped = Math.round((bounded - base) / step) * step + base;
    const decimals = step >= 1 ? 0 : Math.min(4, (String(step).split('.')[1] ?? '').length);
    return Number(Math.max(min, Math.min(max, snapped)).toFixed(decimals));
  };

  // Non-passive wheel listener so spinning a dial never scrolls the page
  useEffect(() => {
    const el = dialRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (disabled) return;
      e.preventDefault();
      e.stopPropagation();
      const dir = e.deltaY < 0 ? 1 : -1;
      onChange(snap(clamped + dir * step));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });

  return (
    <div
      className={cn(
        'flex flex-col items-center gap-0.5 select-none shrink-0',
        disabled && 'opacity-50'
      )}
    >
      <span className="font-mono text-[8.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)] leading-none">
        {label}
      </span>
      <div
        ref={dialRef}
        role="slider"
        tabIndex={disabled ? -1 : 0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={clamped}
        aria-valuetext={disabled && disabledText ? disabledText : displayValue}
        aria-disabled={disabled}
        title={
          disabled
            ? `${label} locked (${disabledText ?? 'disabled'}) — raise Temp above 0.0 to unlock`
            : `${label}: ${displayValue} — Drag vertically/radially, click arc, scroll wheel, or double-click to reset`
        }
        onPointerDown={(e) => {
          if (disabled) return;
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          const dx = e.clientX - (rect.left + rect.width / 2);
          const dy = e.clientY - (rect.top + rect.height / 2);
          const dist = Math.hypot(dx, dy);

          if (dist >= 13) {
            const nextRatio = computeSafeDialRatio(dx, dy, lastRatioRef.current, true);
            if (nextRatio !== null) {
              lastRatioRef.current = nextRatio;
              onChange(snap(min + nextRatio * (max - min)));
            }
            dragRef.current = { mode: 'radial', startY: e.clientY, startVal: clamped };
          } else {
            dragRef.current = { mode: 'vertical', startY: e.clientY, startVal: clamped };
          }
          setDragging(true);
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!dragRef.current || disabled) return;
          if (dragRef.current.mode === 'radial') {
            const rect = e.currentTarget.getBoundingClientRect();
            const dx = e.clientX - (rect.left + rect.width / 2);
            const dy = e.clientY - (rect.top + rect.height / 2);
            const nextRatio = computeSafeDialRatio(dx, dy, lastRatioRef.current, false);
            if (nextRatio !== null) {
              lastRatioRef.current = nextRatio;
              onChange(snap(min + nextRatio * (max - min)));
            }
          } else {
            const deltaY = dragRef.current.startY - e.clientY;
            onChange(snap(dragRef.current.startVal + (deltaY / 100) * (max - min)));
          }
        }}
        onPointerUp={(e) => {
          dragRef.current = null;
          setDragging(false);
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // already released
          }
        }}
        onPointerCancel={() => {
          dragRef.current = null;
          setDragging(false);
        }}
        onDoubleClick={() => {
          if (!disabled) onReset?.();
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
        style={{ width: size, height: size, touchAction: 'none' }}
        className={cn(
          'infera-dial relative rounded-full',
          disabled ? 'cursor-not-allowed' : dragging ? 'cursor-grabbing' : 'cursor-pointer'
        )}
      >
        <svg viewBox="0 0 64 64" className="h-full w-full overflow-visible pointer-events-none">
          {[0, 0.25, 0.5, 0.75, 1].map((p) => {
            const a = ((startDeg + p * sweepDeg - 90) * Math.PI) / 180;
            return (
              <circle
                key={p}
                cx={cx + Math.cos(a) * 28.5}
                cy={cy + Math.sin(a) * 28.5}
                r={p === 0 || p === 0.5 || p === 1 ? 1.4 : 0.95}
                fill={p <= ratio && !disabled ? strokeColor : 'var(--text-muted)'}
                opacity={p <= ratio && !disabled ? 0.95 : 0.48}
              />
            );
          })}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke="var(--surface-selected)"
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeDasharray={`${trackLen} ${circum}`}
            transform={`rotate(${startDeg - 90} ${cx} ${cy})`}
          />
          {activeLen > 0.6 && (
            <circle
              cx={cx}
              cy={cy}
              r={r}
              fill="none"
              stroke={strokeColor}
              strokeWidth="3.4"
              strokeLinecap="round"
              strokeDasharray={`${activeLen} ${circum}`}
              transform={`rotate(${startDeg - 90} ${cx} ${cy})`}
              style={disabled ? undefined : { filter: `drop-shadow(0 0 4px ${strokeColor})` }}
            />
          )}
          <circle
            cx={cx}
            cy={cy}
            r={16.2}
            fill="var(--code-bg)"
            stroke={dragging ? strokeColor : 'var(--border-strong)'}
            strokeWidth={dragging ? '1.8' : '1.2'}
          />
          <circle
            cx={cx}
            cy={cy}
            r={12.8}
            fill="var(--surface-elevated)"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="1"
          />
          <g transform={`rotate(${angleDeg} ${cx} ${cy})`}>
            <line
              x1={cx}
              y1={cy - 3.5}
              x2={cx}
              y2={cy - 14.5}
              stroke={strokeColor}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <circle cx={cx} cy={cy} r="2.1" fill={strokeColor} opacity="0.85" />
          </g>
        </svg>
      </div>
      <span className="font-mono text-[10px] font-semibold tabular-nums text-[var(--text-primary)] leading-none">
        {disabled && disabledText ? disabledText : displayValue}
      </span>
    </div>
  );
}
