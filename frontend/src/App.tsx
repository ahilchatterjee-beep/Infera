import { useState } from 'react';
import { Moon, Sparkles, Sun } from 'lucide-react';
import { AnimatedNeuralBackdrop } from './components/backdrop/AnimatedNeuralBackdrop';
import type { BackdropActivity } from './types/infera';
import {
  Badge,
  Button,
  Card,
  DataSourceBadge,
  DeviceBadge,
  InferaLogo,
  SegmentedControl,
  Slider,
  Switch,
} from './components/ui';

/**
 * Phase 19 interactive backdrop demo before wiring the full Infera shell in Phase 20.
 */
export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [enabled, setEnabled] = useState(true);
  const [intensity, setIntensity] = useState(78);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [activity, setActivity] = useState<BackdropActivity>('idle');

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
  };

  return (
    <div className="relative h-full w-full overflow-hidden">
      <AnimatedNeuralBackdrop
        theme={theme}
        enabled={enabled}
        intensity={intensity}
        reducedMotion={reducedMotion}
        activity={activity}
      />
      <div className="relative z-10 h-full overflow-y-auto p-6 md:p-10">
        <div className="mx-auto max-w-4xl space-y-6">
          <Card glow className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <InferaLogo size={42} glow />
              <div>
                <h1 className="text-[24px] font-semibold tracking-tight">Infera Neural Backdrop</h1>
                <p className="text-xs text-[var(--text-secondary)]">
                  Move cursor or click empty canvas space to interact · Auto-adapts to inference phase
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <DeviceBadge device="Qwen2-0.5B-Instruct" precision="FP16" />
              <Button
                variant="secondary"
                size="sm"
                leftIcon={theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
                onClick={toggleTheme}
              >
                {theme === 'dark' ? 'Light' : 'Dark'}
              </Button>
            </div>
          </Card>

          <Card className="grid gap-5 md:grid-cols-2">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="text-sm font-semibold">Inference Activity State</h2>
              </div>
              <SegmentedControl
                value={activity}
                onChange={setActivity}
                options={[
                  { value: 'idle', label: 'Idle' },
                  { value: 'prefill', label: 'Prefill' },
                  { value: 'decoding', label: 'Decoding' },
                  { value: 'error', label: 'Error' },
                ]}
              />
              <div className="flex gap-2">
                <DataSourceBadge mode="simulated" />
                <Badge tone="neutral">Canvas 2D · 60fps</Badge>
              </div>
            </div>
            <div className="space-y-3">
              <Switch checked={enabled} onChange={setEnabled} label="Enable animated backdrop" />
              <Switch
                checked={reducedMotion}
                onChange={setReducedMotion}
                label="Reduced motion (static frame)"
              />
              <div className="space-y-1">
                <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                  <span>Wave & glow intensity</span>
                  <span className="font-mono tabular-nums">{intensity}%</span>
                </div>
                <Slider value={intensity} min={0} max={100} step={1} onChange={setIntensity} ariaLabel="Backdrop intensity" />
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
