import { spaceMode } from '../../api/space';
import { Activity, Command, Eye, Menu, Moon, Orbit, SlidersHorizontal, Sun } from 'lucide-react';
import { useInfera } from '../../state/store';
import type { NavSection } from '../../types/infera';
import { formatNumber } from '../../utils/format';
import { inputLabel, outputLabel } from '../../api/contextLimits';
import { Badge, Button, DataSourceBadge, DeviceBadge, Modal } from '../ui';

const SECTION_LABELS: Record<NavSection, string> = {
  chat: 'Chat Workspace',
  playground: 'Inference Playground',
  dashboard: 'Monitoring Dashboard',
  engine: 'Engine Visualization',
  benchmarks: 'Benchmarks & Comparisons',
  tokens: 'Token Inspector',
  settings: 'Settings',
};

export function TopBar({
  showCore = true,
  onToggleCore,
  showWings = true,
  onToggleWings,
}: {
  showCore?: boolean;
  onToggleCore?: () => void;
  showWings?: boolean;
  onToggleWings?: () => void;
}) {
  const {
    activeSection,
    activeConversation,
    setMobileNavOpen,
    configDrawerOpen,
    setConfigDrawerOpen,
    setCommandPaletteOpen,
    modelInfoOpen,
    setModelInfoOpen,
    resolvedTheme,
    updateSettings,
    connectionStatus,
    serverMetrics,
  } = useInfera();

  const subtitle = activeSection === 'chat' ? activeConversation?.title ?? 'New conversation' : SECTION_LABELS[activeSection];
  const isLive = connectionStatus === 'connected';

  return (
    <>
      <header className="infera-topbar-surface relative z-20 flex h-[58px] shrink-0 items-center justify-between gap-3 px-3 md:px-5">
        {/* Left: mobile menu + orbital OS header */}
        <div className="flex min-w-0 items-center gap-2.5">
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[12.5px] min-w-0">
              <span className="hidden sm:inline font-display font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
                Infera OS
              </span>
              <span className="hidden sm:inline font-mono text-[var(--text-muted)]">//</span>
              {activeSection === 'chat' && (
                <>
                  <span className="hidden lg:inline font-mono text-[11px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                    {SECTION_LABELS[activeSection]}
                  </span>
                  <span className="hidden lg:inline font-mono text-[var(--text-muted)]">//</span>
                </>
              )}
              <span className="truncate font-display font-semibold text-[var(--text-primary)]">{subtitle}</span>
            </div>
            <div className="hidden sm:flex items-center gap-2 mt-0.5">
              <button
                type="button"
                onClick={() => setModelInfoOpen(true)}
                className="font-mono text-[10.5px] text-[var(--accent-hover)] hover:underline transition-colors cursor-pointer"
                title="View model details"
              >
                QWEN2-0.5B-INSTRUCT
              </button>
              <span className="text-[var(--text-muted)]">·</span>
              <span className="font-mono text-[10.5px] text-[var(--text-muted)]">~500M params</span>
              <span className="hidden xl:inline text-[var(--text-muted)]">·</span>
              <span className="hidden xl:inline font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
                {isLive && serverMetrics
                  ? `${formatNumber(serverMetrics.tokens_per_second, 1)} tok/s · Q ${serverMetrics.queue_length}/64 · Active ${serverMetrics.active_requests}/8`
                  : spaceMode
                  ? `Free ZeroGPU · ${outputLabel} output tokens`
                  : `${inputLabel} input tokens · 8 active / 64 queue cap`}
              </span>
            </div>
          </div>
        </div>

        {/* Right actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div className="hidden xl:flex items-center gap-1.5">
            <DeviceBadge
              device={isLive ? serverMetrics?.device?.toUpperCase() ?? (spaceMode ? 'ZeroGPU' : 'Local Server') : 'Offline'}
              precision={isLive ? serverMetrics?.precision?.toUpperCase() ?? (spaceMode ? 'FP16' : 'Active') : 'Replay'}
            />
            <DataSourceBadge mode={isLive ? 'live' : 'replay'} compact />
          </div>

          <Button
            variant="ghost"
            size="sm"
            onClick={() => setCommandPaletteOpen(true)}
            className="hidden sm:inline-flex text-[var(--text-muted)]"
            leftIcon={<Command className="h-3.5 w-3.5" />}
            title="Open Command Palette (Ctrl+K)"
          >
            <span className="hidden lg:inline">Search</span>
            <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1 py-0.5 font-mono text-[10px]">
              Ctrl K
            </kbd>
          </Button>

          {activeSection === 'chat' && onToggleCore && (
            <Button
              variant={showCore ? 'tertiary' : 'ghost'}
              size="xs"
              className="hidden lg:inline-flex"
              leftIcon={<Orbit className="h-3.5 w-3.5" />}
              onClick={onToggleCore}
              title="Toggle Living Core centerpiece"
            >
              Core
            </Button>
          )}
          {activeSection === 'chat' && onToggleWings && (
            <Button
              variant={showWings ? 'tertiary' : 'ghost'}
              size="xs"
              className="hidden xl:inline-flex"
              leftIcon={<Eye className="h-3.5 w-3.5" />}
              onClick={onToggleWings}
              title="Toggle Right Spatial HUD wing"
            >
              HUD
            </Button>
          )}

          <Button
            variant="ghost"
            size="icon"
            onClick={() => updateSettings({ theme: resolvedTheme === 'dark' ? 'light' : 'dark' })}
            aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
            title={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {resolvedTheme === 'dark' ? <Sun className="h-4 w-4 text-[var(--accent-amber)]" /> : <Moon className="h-4 w-4 text-[var(--accent-violet)]" />}
          </Button>

          <Button
            variant={configDrawerOpen ? 'tertiary' : 'secondary'}
            size="sm"
            onClick={() => setConfigDrawerOpen(!configDrawerOpen)}
            leftIcon={<SlidersHorizontal className="h-3.5 w-3.5" />}
            title="Toggle Generation Settings"
          >
            <span className="hidden sm:inline">Parameters</span>
          </Button>
        </div>
      </header>

      {/* Model Info Modal */}
      <Modal
        open={modelInfoOpen}
        onClose={() => setModelInfoOpen(false)}
        title="Active Model Specification"
        description="The current FastAPI server loads one pinned checkpoint at startup."
        maxWidth="max-w-md"
      >
        <div className="space-y-3 text-xs">
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
            <span className="text-[var(--text-muted)]">Model</span>
            <span className="font-mono font-medium text-[var(--text-primary)]">Qwen/Qwen2-0.5B-Instruct</span>
          </div>
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
            <span className="text-[var(--text-muted)]">Pinned Revision</span>
            <span className="font-mono text-[11px] text-[var(--text-secondary)]">c540970f9e29…77b6d</span>
          </div>
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
            <span className="text-[var(--text-muted)]">Architecture</span>
            <span className="text-[var(--text-primary)]">Custom PyTorch Qwen2 (24 layers, GQA, RoPE, RMSNorm)</span>
          </div>
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
            <span className="text-[var(--text-muted)]">Precision</span>
            <span className="font-mono text-[var(--text-primary)]">
              {isLive ? serverMetrics?.precision?.toUpperCase() ?? 'Unavailable' : 'Offline'}
            </span>
          </div>
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
            <span className="text-[var(--text-muted)]">Context & Limits</span>
            <span className="font-mono tabular-nums text-[var(--text-primary)]">{inputLabel} in / {outputLabel} out</span>
          </div>
          <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
            <span className="text-[var(--text-muted)]">Batch / Queue Capacity</span>
            <span className="font-mono tabular-nums text-[var(--text-primary)]">8 active / 64 waiting</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-[var(--text-muted)]">Multi-Model Selector</span>
            <Badge tone="accent" icon={<Activity className="h-3 w-3" />}>Future Backend Extension</Badge>
          </div>
        </div>
      </Modal>
    </>
  );
}
