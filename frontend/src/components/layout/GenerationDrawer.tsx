import { useState } from 'react';
import { ChevronDown, ChevronUp, Cpu, Dice5, Lock, RotateCcw, Save, SlidersHorizontal, Trash2, Unlock, X } from 'lucide-react';
import { GENERATION_PRESETS, useInfera } from '../../state/store';
import { DEFAULT_OUTPUT_TOKENS, MAX_OUTPUT_TOKENS } from '../../api/contextLimits';
import type { GenerationPresetId } from '../../types/infera';
import { cn } from '../../utils/cn';
import { Badge, Button, Input, Modal, SegmentedControl, Select, Slider, useToast } from '../ui';

const TOKEN_CHIPS = [32, 64, 128, 256, 512, 1024, 2048, 4096].filter(n => n <= MAX_OUTPUT_TOKENS);

export function GenerationDrawer() {
  const {
    configDrawerOpen,
    setConfigDrawerOpen,
    params,
    setParams,
    restorePreviousParams,
    applyPreset,
    customPresets,
    saveCustomPreset,
    deleteCustomPreset,
    settings,
    connectionStatus,
    serverMetrics,
  } = useInfera();
  const { pushToast } = useToast();

  const [advOpen, setAdvOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [presetName, setPresetName] = useState('');

  if (!configDrawerOpen) return null;

  const isGreedy = params.temperature === 0;
  const presetMismatch =
    params.preset !== 'custom' &&
    (Math.abs(params.temperature - GENERATION_PRESETS[params.preset].temperature) > 0.001 ||
      Math.abs(params.top_p - GENERATION_PRESETS[params.preset].top_p) > 0.001);

  const inner = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3.5">
        <div className="flex items-center gap-2 min-w-0">
          <SlidersHorizontal className="h-4 w-4 text-[var(--accent)] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-[13px] font-semibold tracking-wide uppercase text-[var(--text-primary)]">
              Generation Settings
            </h2>
            <p className="text-[11px] text-[var(--text-muted)]">Controls sampling sent to POST /generate</p>
          </div>
        </div>
        <Button variant="ghost" size="icon" onClick={() => setConfigDrawerOpen(false)} aria-label="Close settings panel">
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Preset Selector */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Preset</span>
            {presetMismatch && <Badge tone="warning">Modified</Badge>}
          </div>
          <Select
            ariaLabel="Generation preset"
            value={params.preset}
            onChange={(val) => {
              if (val === 'custom') {
                setParams((p) => ({ ...p, preset: 'custom' }));
              } else {
                applyPreset(val as Exclude<GenerationPresetId, 'custom'>);
              }
            }}
            options={[
              { value: 'default', label: 'Server Default (0.0, 1.0)' },
              { value: 'precise', label: 'Precise (0.2, 0.90)' },
              { value: 'balanced', label: 'Balanced (0.7, 0.95)' },
              { value: 'creative', label: 'Creative (1.0, 0.95)' },
              { value: 'deterministic', label: 'Deterministic Greedy (0.0, 1.0)' },
              { value: 'custom', label: 'Custom' },
            ]}
          />
          <SegmentedControl
            size="xs"
            className="w-full justify-between"
            value={(['precise', 'balanced', 'creative', 'deterministic'].includes(params.preset) ? params.preset : 'default') as Exclude<GenerationPresetId, 'custom'>}
            onChange={(v) => applyPreset(v)}
            options={[
              { value: 'precise', label: 'Precise' },
              { value: 'balanced', label: 'Balanced' },
              { value: 'creative', label: 'Creative' },
              { value: 'deterministic', label: 'Greedy' },
            ]}
          />
        </div>

        {/* Temperature */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Temperature</span>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={0}
                max={2}
                step={0.1}
                aria-label="Temperature value"
                value={params.temperature}
                onChange={(e) => {
                  const v = Math.max(0, Math.min(2, Number(e.target.value) || 0));
                  setParams((p) => ({ ...p, temperature: Number(v.toFixed(2)), preset: 'custom' }));
                }}
                className="w-16 rounded-[6px] border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-0.5 text-right font-mono text-xs tabular-nums text-[var(--text-primary)]"
              />
              <button
                type="button"
                title="Reset temperature"
                onClick={() => setParams((p) => ({ ...p, temperature: 0, preset: 'custom' }))}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            </div>
          </div>
          <Slider
            value={params.temperature}
            min={0}
            max={2}
            step={0.1}
            ariaLabel="Temperature slider"
            onChange={(v) => setParams((p) => ({ ...p, temperature: Number(v.toFixed(2)), preset: 'custom' }))}
          />
          <div className="flex justify-between text-[10.5px] text-[var(--text-muted)]">
            <span>{isGreedy ? 'Greedy argmax active' : 'Focused'}</span>
            <span>Creative</span>
          </div>
        </div>

        {/* Top-P */}
        <div className={cn('space-y-2 transition-opacity', isGreedy && 'opacity-50')}>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Top-P <span className="text-[10.5px] text-[var(--text-muted)]">(nucleus)</span>
            </span>
            <input
              type="number"
              min={0.01}
              max={1}
              step={0.01}
              disabled={isGreedy}
              aria-label="Top-P value"
              value={params.top_p}
              onChange={(e) => {
                const v = Math.max(0.01, Math.min(1, Number(e.target.value) || 1));
                setParams((p) => ({ ...p, top_p: Number(v.toFixed(2)), preset: 'custom' }));
              }}
              className="w-16 rounded-[6px] border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-0.5 text-right font-mono text-xs tabular-nums text-[var(--text-primary)] disabled:cursor-not-allowed"
            />
          </div>
          <Slider
            value={params.top_p}
            min={0.01}
            max={1}
            step={0.01}
            disabled={isGreedy}
            ariaLabel="Top-P slider"
            onChange={(v) => setParams((p) => ({ ...p, top_p: Number(v.toFixed(2)), preset: 'custom' }))}
          />
          <p className="text-[10.5px] text-[var(--text-muted)]">
            {isGreedy
              ? 'Disabled when Temperature is 0.0 (deterministic greedy decoding).'
              : 'Keeps the shortest descending token prefix reaching cumulative mass p.'}
          </p>
        </div>

        {/* Max New Tokens */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Max New Tokens</span>
            <input
              type="number"
              min={1}
              max={MAX_OUTPUT_TOKENS}
              step={1}
              aria-label="Max new tokens value"
              value={params.max_new_tokens}
              onChange={(e) => {
                const v = Math.max(1, Math.min(MAX_OUTPUT_TOKENS, Math.round(Number(e.target.value) || DEFAULT_OUTPUT_TOKENS)));
                setParams((p) => ({ ...p, max_new_tokens: v }));
              }}
              className="w-20 rounded-[6px] border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-0.5 text-right font-mono text-xs tabular-nums text-[var(--text-primary)]"
            />
          </div>
          <Slider
            value={params.max_new_tokens}
            min={1}
            max={MAX_OUTPUT_TOKENS}
            step={1}
            ariaLabel="Max new tokens slider"
            onChange={(v) => setParams((p) => ({ ...p, max_new_tokens: Math.round(v) }))}
          />
          <div className="flex flex-wrap gap-1.5">
            {TOKEN_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                onClick={() => setParams((p) => ({ ...p, max_new_tokens: chip }))}
                className={cn(
                  'rounded-[6px] border px-2.5 py-1 font-mono text-[11px] tabular-nums transition-colors cursor-pointer',
                  params.max_new_tokens === chip
                    ? 'border-[var(--border-accent)] bg-[var(--accent-soft)] text-[var(--accent-hover)] font-semibold'
                    : 'border-[var(--border)] bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                )}
              >
                {chip}
              </button>
            ))}
          </div>
          <p className="text-[10.5px] text-[var(--text-muted)]">
            The model may finish early. Long replies can take several minutes on CPU.
          </p>
        </div>

        {/* Random Seed */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--text-secondary)]">Random Seed</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  setParams((p) => ({ ...p, seed: Math.floor(Math.random() * 1_000_000) }))
                }
                title="Randomize seed"
                className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Dice5 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setParams((p) => ({ ...p, lockSeed: !p.lockSeed }))}
                title={params.lockSeed ? 'Unlock seed' : 'Lock seed'}
                className={cn(
                  'rounded p-1 cursor-pointer',
                  params.lockSeed
                    ? 'text-[var(--accent-hover)] bg-[var(--accent-soft)]'
                    : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)]'
                )}
              >
                {params.lockSeed ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
              </button>
              {params.seed !== null && (
                <button
                  type="button"
                  onClick={() => setParams((p) => ({ ...p, seed: null, lockSeed: false }))}
                  title="Clear seed"
                  className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--error)] cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
          <Input
            type="number"
            min={0}
            placeholder="Random (null)"
            value={params.seed ?? ''}
            onChange={(e) => {
              const raw = e.target.value;
              setParams((p) => ({ ...p, seed: raw === '' ? null : Math.max(0, Math.floor(Number(raw))) }));
            }}
            className="font-mono tabular-nums"
          />
        </div>

        {/* Custom saved presets */}
        {customPresets.length > 0 && (
          <div className="space-y-2 border-t border-[var(--border)] pt-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Saved Custom Presets
            </span>
            <div className="space-y-1.5">
              {customPresets.map((cp) => (
                <div
                  key={cp.id}
                  className="flex items-center justify-between rounded-[8px] border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1.5"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setParams({
                        temperature: cp.temperature,
                        top_p: cp.top_p,
                        max_new_tokens: cp.max_new_tokens,
                        seed: cp.seed,
                        preset: 'custom',
                      });
                      pushToast(`Applied "${cp.name}"`, 'success');
                    }}
                    className="min-w-0 text-left cursor-pointer"
                  >
                    <p className="truncate text-xs font-medium text-[var(--text-primary)]">{cp.name}</p>
                    <p className="font-mono text-[10px] text-[var(--text-muted)]">
                      T={cp.temperature} · P={cp.top_p} · max={cp.max_new_tokens}
                    </p>
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete preset ${cp.name}`}
                    onClick={() => deleteCustomPreset(cp.id)}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--error)] cursor-pointer"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Future Advanced Controls */}
        <div className="border-t border-[var(--border)] pt-3">
          <button
            type="button"
            onClick={() => setAdvOpen((v) => !v)}
            className="flex w-full items-center justify-between text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <span>Advanced Controls (Future)</span>
            {advOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          {advOpen && (
            <div className="mt-3 space-y-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--surface)]/60 p-3 opacity-70">
              <Badge tone="accent">Requires Backend Extension</Badge>
              {['System prompt', 'Top-K sampling', 'Repetition penalty', 'Stop sequences', 'Multi-turn context window'].map((label) => (
                <div key={label} className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-muted)]">{label}</span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">Unavailable</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Hardware Monitor card matching reference image */}
        <div className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)]/80 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Cpu className="h-3.5 w-3.5" /> Hardware Status
            </span>
            <Badge tone={connectionStatus === 'connected' ? 'success' : 'neutral'}>
              {connectionStatus === 'connected' ? 'Live' : 'No Telemetry'}
            </Badge>
          </div>
          <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
            {connectionStatus === 'connected' && serverMetrics
              ? `Worker healthy · ${serverMetrics.active_requests}/8 active slots · ${serverMetrics.queue_length}/64 queued. CPU/GPU % telemetry requires backend extension.`
              : 'Live CPU/VRAM utilization is not exposed by GET /metrics. Historical T4 benchmark peaks are available under Benchmarks.'}
          </p>
        </div>
      </div>

      {/* Footer actions */}
      <div className="border-t border-[var(--border)] p-3.5 space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setParams(settings.defaultParams);
              pushToast('Reset to server defaults', 'info');
            }}
          >
            Reset Defaults
          </Button>
          <Button variant="secondary" size="sm" onClick={restorePreviousParams}>
            Restore Prev
          </Button>
        </div>
        <Button
          variant="primary"
          size="sm"
          className="w-full justify-center"
          leftIcon={<Save className="h-3.5 w-3.5" />}
          onClick={() => setSaveModalOpen(true)}
        >
          Save Custom Preset
        </Button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop docked panel */}
      <aside className="hidden lg:block w-[320px] shrink-0 h-full border-l border-[var(--border)] bg-[var(--sidebar-glass)] backdrop-blur-xl relative z-20">
        {inner}
      </aside>

      {/* Tablet/Mobile overlay sheet */}
      <div
        className="fixed inset-0 z-50 flex lg:hidden bg-black/60 backdrop-blur-[2px]"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) setConfigDrawerOpen(false);
        }}
      >
        <div className="mt-auto sm:mt-0 sm:ml-auto h-[82vh] sm:h-full w-full sm:w-[340px] rounded-t-[20px] sm:rounded-none border-t sm:border-t-0 sm:border-l border-[var(--border-strong)] bg-[var(--surface-elevated-glass)] backdrop-blur-xl shadow-[var(--shadow-popover)]">
          {inner}
        </div>
      </div>

      <Modal
        open={saveModalOpen}
        onClose={() => setSaveModalOpen(false)}
        title="Save Custom Generation Preset"
        maxWidth="max-w-sm"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setSaveModalOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                saveCustomPreset(presetName);
                setPresetName('');
                setSaveModalOpen(false);
                pushToast('Custom preset saved', 'success');
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input
            autoFocus
            value={presetName}
            onChange={(e) => setPresetName(e.target.value)}
            placeholder="e.g., Deterministic Code Review"
          />
          <p className="font-mono text-[11px] text-[var(--text-muted)]">
            Temp {params.temperature} · Top-P {params.top_p} · Max {params.max_new_tokens} · Seed {params.seed ?? 'null'}
          </p>
        </div>
      </Modal>
    </>
  );
}
