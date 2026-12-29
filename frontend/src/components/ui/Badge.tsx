import React from 'react';
import { Activity, Cpu, Database, FlaskConical, History, Radio, Sparkles, Unplug } from 'lucide-react';
import { cn } from '../../utils/cn';
import type { DataSourceMode } from '../../types/infera';

export type BadgeTone = 'neutral' | 'accent' | 'teal' | 'success' | 'warning' | 'error' | 'info';

const toneClasses: Record<BadgeTone, string> = {
  neutral: 'bg-[var(--surface-elevated)]/85 text-[var(--text-secondary)] border-[var(--border)]',
  accent: 'bg-[var(--accent-violet-soft)] text-[var(--accent-violet)] border-[var(--border-accent)]',
  teal: 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--border-glow)]',
  success: 'bg-[var(--success-soft)] text-[var(--success)] border-[rgba(52,211,153,0.36)]',
  warning: 'bg-[var(--warning-soft)] text-[var(--warning)] border-[rgba(251,191,36,0.36)]',
  error: 'bg-[var(--error-soft)] text-[var(--error)] border-[rgba(251,113,133,0.36)]',
  info: 'bg-[var(--info-soft)] text-[var(--info)] border-[rgba(96,165,250,0.36)]',
};

export interface BadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  pulse?: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  title?: string;
}

export function Badge({ tone = 'neutral', dot, pulse, icon, children, className, title }: BadgeProps) {
  return (
    <span
      title={title}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10.5px] font-mono font-medium tracking-wider leading-4 whitespace-nowrap',
        toneClasses[tone],
        className
      )}
    >
      {dot && (
        <span
          className={cn(
            'h-1.5 w-1.5 rounded-full bg-current shrink-0',
            pulse && 'animate-infera-live-dot'
          )}
        />
      )}
      {icon}
      {children}
    </span>
  );
}

const sourceMeta: Record<DataSourceMode, { label: string; tone: BadgeTone; icon: React.ReactNode; desc: string }> = {
  live: {
    label: 'Live Telemetry',
    tone: 'teal',
    icon: <Radio className="h-3 w-3" />,
    desc: 'Directly returned by the connected inference server.',
  },
  replay: {
    label: 'Historical Replay',
    tone: 'info',
    icon: <History className="h-3 w-3" />,
    desc: 'Replayed verbatim from recorded repository SSE traces (demo/trace.json).',
  },
  historical: {
    label: 'Verified Benchmark',
    tone: 'teal',
    icon: <Database className="h-3 w-3" />,
    desc: 'Verified CSV measurements committed under results/ and results/t4/.',
  },
  simulated: {
    label: 'Educational Simulation',
    tone: 'warning',
    icon: <FlaskConical className="h-3 w-3" />,
    desc: 'Client-side simulation illustrating internal engine behavior — not live server telemetry.',
  },
  future: {
    label: 'Future Capability',
    tone: 'accent',
    icon: <Sparkles className="h-3 w-3" />,
    desc: 'Preview of functionality requiring future backend extensions.',
  },
  unavailable: {
    label: 'Unavailable',
    tone: 'neutral',
    icon: <Unplug className="h-3 w-3" />,
    desc: 'Not exposed by the existing single-worker backend API.',
  },
};

export function DataSourceBadge({ mode, compact, className }: { mode: DataSourceMode; compact?: boolean; className?: string }) {
  const meta = sourceMeta[mode];
  return (
    <Badge
      tone={meta.tone}
      pulse={mode === 'live'}
      dot={mode === 'live'}
      icon={mode === 'live' ? undefined : meta.icon}
      title={meta.desc}
      className={className}
    >
      {compact ? meta.label.split(' ')[0] : meta.label}
    </Badge>
  );
}

export function DeviceBadge({ device, precision }: { device: string; precision?: string }) {
  const isCuda = device.toLowerCase().includes('cuda') || device.toLowerCase().includes('t4') || device.toLowerCase().includes('zerogpu');
  return (
    <Badge
      tone={isCuda ? 'teal' : 'neutral'}
      icon={isCuda ? <Activity className="h-3 w-3" /> : <Cpu className="h-3 w-3" />}
      className="font-mono"
    >
      {device}
      {precision ? ` · ${precision}` : ''}
    </Badge>
  );
}
