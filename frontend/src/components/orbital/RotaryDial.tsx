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
 * Rock-solid interactive cockpit rotary knob dial.
 * - Click or drag radially around the ring to point the stick directly at your cursor
 * - Or drag vertically up/down from the knob center for fine adjustments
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
  size = 54,
}: RotaryDialProps) {
  const dialRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ mode: 'radial' | 'vertical'; startY: number; startVal: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const clamped = Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
  const ratio = max === min ? 0 : (clamped - min) / (max - min);

  // Arc sweeps 270 deg clockwise from bottom-left (-135 deg from 12 o'clock) to bottom-right (+135 deg)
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
    const snapped = Math.round((raw - min) / step) * step + min;
    const bounded = Math.max(min, Math.min(max, snapped));
    const decimals = step >= 1 ? 0 : Math.min(4, (String(step).split('.')[1] ?? '').length);
    return Number(bounded.toFixed(decimals));
  };

  // Convert pointer position to a 0..1 ratio around the 270 deg knob arc
  const ratioFromPointer = (clientX: number, clientY: number): number | null => {
    const el = dialRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    if (Math.hypot(dx, dy) < 6) return null;
    // Angle relative to 12 o'clock clockwise: -180..+180
    let deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    if (deg > 180) deg -= 360;
    // Bottom deadzone sits between +135 and -135 (via +-180)
    if (deg > 135) return 1;
    if (deg < -135) return 0;
    return (deg - startDeg) / sweepDeg;
  };

  // Non-passive wheel listener so spinning a dial never scrolls the chat panel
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
        'flex flex-col items-center gap-0.5 select-none',
        disabled && 'opacity-50'
      )}
    >
      <span className="font-mono text-[8.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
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
            : `${label}: ${displayValue} — Click arc, drag, scroll wheel, or double-click to reset`
        }
        onPointerDown={(e) => {
          if (disabled) return;
          e.preventDefault();
          const rect = e.currentTarget.getBoundingClientRect();
          const dist = Math.hypot(
            e.clientX - (rect.left + rect.width / 2),
            e.clientY - (rect.top + rect.height / 2)
          );
          if (dist >= 12) {
            const nextRatio = ratioFromPointer(e.clientX, e.clientY);
            if (nextRatio !== null) onChange(snap(min + nextRatio * (max - min)));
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
            const nextRatio = ratioFromPointer(e.clientX, e.clientY);
            if (nextRatio !== null) onChange(snap(min + nextRatio * (max - min)));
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
            // ignore if already released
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
          {/* Outer tick dots aligned cleanly to exact dial positions */}
          {[0, 0.25, 0.5, 0.75, 1].map((p) => {
            const a = ((startDeg + p * sweepDeg - 90) * Math.PI) / 180;
            return (
              <circle
                key={p}
                cx={cx + Math.cos(a) * 28.5}
                cy={cy + Math.sin(a) * 28.5}
                r={p === 0 || p === 0.5 || p === 1 ? 1.4 : 0.95}
                fill={p <= ratio && !disabled ? strokeColor : 'var(--text-muted)'}
                opacity={p <= ratio && !disabled ? 0.95 : 0.5}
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
            strokeWidth="3.4"
            strokeLinecap="round"
            strokeDasharray={`${trackLen} ${circum}`}
            transform={`rotate(${startDeg - 90} ${cx} ${cy})`}
          />
          {/* Glowing active arc — omitted at 0 to prevent stray roundcap dot */}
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
          {/* Physical brushed knob cap */}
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
          {/* Crisp centered indicator needle aligned exactly with activeLen tip */}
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
