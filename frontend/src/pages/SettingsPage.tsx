import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Database,
  ExternalLink,
  Info,
  Palette,
  RefreshCw,
  Settings,
  ShieldAlert,
  SlidersHorizontal,
  Wifi,
} from 'lucide-react';
import { checkHealth, publicOrigin, resolveApiBase } from '../api/inferaClient';
import { DEFAULT_OUTPUT_TOKENS, MAX_OUTPUT_TOKENS } from '../api/contextLimits';
import { GENERATION_PRESETS, useInfera } from '../state/store';
import type { Conversation, GenerationPresetId, NavSection, ThemeMode } from '../types/infera';
import { downloadTextFile, isLocalhostUrl } from '../utils/format';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  InferaLogo,
  Input,
  SegmentedControl,
  Select,
  Slider,
  Switch,
  useToast,
} from '../components/ui';

type SettingsTab = 'general' | 'appearance' | 'inference' | 'connection' | 'data' | 'about';

export function SettingsPage() {
  const {
    settings,
    updateSettings,
    resetSettings,
    conversations,
    experiments,
    customPresets,
    clearAllConversations,
    clearAllExperiments,
    clearAllLocalData,
    importConversations,
    recheckConnection,
    connectionStatus,
    lastConnectedAt,
    applyPreset,
  } = useInfera();
  const { pushToast } = useToast();

  const [tab, setTab] = useState<SettingsTab>('appearance');
  const [testing, setTesting] = useState(false);
  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState<'chats' | 'exps' | 'all' | 'reset' | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const nonLocal = !isLocalhostUrl(settings.backendUrl);

  const handleTestConnection = async () => {
    setTesting(true);
    setTestOutput(null);
    const base = resolveApiBase(settings.backendUrl, settings.useDevProxy);
    const res = await checkHealth(base, settings.requestTimeoutMs);
    setTesting(false);
    setTestOutput(JSON.stringify(res, null, 2));
    await recheckConnection();
    pushToast(res.ok ? `Healthy (${res.latencyMs} ms)` : `Connection failed: ${res.statusText}`, res.ok ? 'success' : 'error');
  };

  const handleImport = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const list: Conversation[] = Array.isArray(parsed) ? parsed : parsed.conversations ?? [parsed];
      importConversations(list);
      pushToast(`Imported ${list.length} conversation(s)`, 'success');
    } catch {
      pushToast('Invalid JSON import file', 'error');
    }
  };

  const storageBytes = (() => {
    try {
      return new Blob([window.localStorage.getItem('infera.state.v1') ?? '']).size;
    } catch {
      return 0;
    }
  })();

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6">
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex items-center gap-2.5">
          <Settings className="h-5 w-5 text-[var(--accent)]" />
          <div>
            <h1 className="text-[22px] font-semibold tracking-tight">Settings</h1>
            <p className="text-xs text-[var(--text-secondary)]">
              Configure appearance, animated neural backdrop, generation defaults, local server connection, and storage.
            </p>
          </div>
        </div>

        <SegmentedControl<SettingsTab>
          value={tab}
          onChange={setTab}
          options={[
            { value: 'general', label: 'General', icon: <Settings className="h-3.5 w-3.5" /> },
            { value: 'appearance', label: 'Appearance', icon: <Palette className="h-3.5 w-3.5" /> },
            { value: 'inference', label: 'Inference', icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
            { value: 'connection', label: 'Connection', icon: <Wifi className="h-3.5 w-3.5" /> },
            { value: 'data', label: 'Data', icon: <Database className="h-3.5 w-3.5" /> },
            { value: 'about', label: 'About', icon: <Info className="h-3.5 w-3.5" /> },
          ]}
        />

        {tab === 'general' && (
          <Card className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Default Landing Page</label>
                <Select
                  ariaLabel="Default landing page"
                  value={settings.defaultLanding}
                  onChange={(v) => updateSettings({ defaultLanding: v as NavSection })}
                  options={[
                    { value: 'chat', label: 'Chat' },
                    { value: 'playground', label: 'Playground' },
                    { value: 'dashboard', label: 'Dashboard' },
                    { value: 'engine', label: 'Engine Visualization' },
                    { value: 'benchmarks', label: 'Benchmarks' },
                    { value: 'tokens', label: 'Token Inspector' },
                  ]}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Application Language</label>
                <Select ariaLabel="Language" value="en" onChange={() => {}} options={[{ value: 'en', label: 'English (US)' }]} />
              </div>
            </div>
            <Switch
              checked={settings.autoNameConversations}
              onChange={(v) => updateSettings({ autoNameConversations: v })}
              label="Automatic conversation naming"
              description="Name new chats automatically from the first prompt."
            />
            <Switch
              checked={settings.confirmDelete}
              onChange={(v) => updateSettings({ confirmDelete: v })}
              label="Confirm before deleting conversations"
              description="Show a confirmation dialog before permanent removal."
            />
          </Card>
        )}

        {tab === 'appearance' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Card className="lg:col-span-7 space-y-5">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">Theme</label>
                <SegmentedControl<ThemeMode>
                  value={settings.theme}
                  onChange={(t) => updateSettings({ theme: t })}
                  options={[
                    { value: 'dark', label: 'Dark' },
                    { value: 'light', label: 'Light' },
                    { value: 'system', label: 'System' },
                  ]}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">Conversation Width</label>
                <SegmentedControl
                  value={settings.chatMaxWidth}
                  onChange={(v) => updateSettings({ chatMaxWidth: v })}
                  options={[
                    { value: 'narrow', label: 'Narrow (720px)' },
                    { value: 'standard', label: 'Standard (820px)' },
                    { value: 'wide', label: 'Wide (960px)' },
                  ]}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-2">Density</label>
                <SegmentedControl
                  value={settings.density}
                  onChange={(v) => updateSettings({ density: v })}
                  options={[
                    { value: 'comfortable', label: 'Comfortable' },
                    { value: 'compact', label: 'Compact' },
                  ]}
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">Font Scale</span>
                  <span className="font-mono tabular-nums">{Math.round(settings.fontScale * 100)}%</span>
                </div>
                <Slider value={settings.fontScale} min={0.9} max={1.2} step={0.05} ariaLabel="Font scale" onChange={(v) => updateSettings({ fontScale: v })} />
              </div>
              <div className="space-y-3 border-t border-[var(--border)] pt-4">
                <Switch
                  checked={settings.backdropEnabled}
                  onChange={(v) => updateSettings({ backdropEnabled: v })}
                  label="Animated neural backdrop"
                  description="Futuristic diagonal fiber-optic wave canvas reacting to inference phase."
                />
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">Backdrop Intensity</span>
                    <span className="font-mono tabular-nums">{settings.backdropIntensity}%</span>
                  </div>
                  <Slider
                    value={settings.backdropIntensity}
                    min={0}
                    max={100}
                    step={2}
                    disabled={!settings.backdropEnabled}
                    ariaLabel="Backdrop intensity"
                    onChange={(v) => updateSettings({ backdropIntensity: v })}
                  />
                </div>
                <Switch
                  checked={settings.reducedMotion}
                  onChange={(v) => updateSettings({ reducedMotion: v })}
                  label="Reduced motion"
                  description="Pause animations and render static backdrop frames."
                />
                <Switch
                  checked={settings.showTimestamps}
                  onChange={(v) => updateSettings({ showTimestamps: v })}
                  label="Show message timestamps"
                />
                <Switch
                  checked={settings.showResponseStats}
                  onChange={(v) => updateSettings({ showResponseStats: v })}
                  label="Show response performance stats"
                />
                <Switch
                  checked={settings.showStatusBar}
                  onChange={(v) => updateSettings({ showStatusBar: v })}
                  label="Show bottom technical status bar"
                />
              </div>
            </Card>
            <Card glow className="lg:col-span-5 space-y-3 self-start">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Live Theme Preview</p>
              <div className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-elevated)] p-3 space-y-2">
                <div className="flex items-center gap-2">
                  <InferaLogo size={24} glow />
                  <span className="text-sm font-semibold">Infera Preview</span>
                  <Badge tone="teal">Active</Badge>
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  Typography, glass surfaces, and wave intensity update live as you adjust controls on the left.
                </p>
                <p className="font-mono text-[11px] text-[var(--chart-secondary)] tabular-nums">
                  112.3 tok/s · 37.0 ms TTFT · 8/8 slots
                </p>
              </div>
            </Card>
          </div>
        )}

        {tab === 'inference' && (
          <Card className="space-y-4">
            <p className="text-xs text-[var(--text-secondary)]">
              New sessions use these settings. Server defaults are <code>temperature=0</code>, <code>top_p=1</code>, <code>max_new_tokens={DEFAULT_OUTPUT_TOKENS}</code>.
            </p>
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Default Preset</label>
              <Select
                ariaLabel="Default preset"
                value={settings.defaultParams.preset}
                onChange={(v) => {
                  if (v === 'custom') return;
                  const id = v as Exclude<GenerationPresetId, 'custom'>;
                  const p = GENERATION_PRESETS[id];
                  updateSettings({ defaultParams: { ...settings.defaultParams, preset: id, temperature: p.temperature, top_p: p.top_p } });
                  applyPreset(id);
                }}
                options={[
                  { value: 'default', label: 'Server Default (0.0, 1.0)' },
                  { value: 'precise', label: 'Precise (0.2, 0.90)' },
                  { value: 'balanced', label: 'Balanced (0.7, 0.95)' },
                  { value: 'creative', label: 'Creative (1.0, 0.95)' },
                  { value: 'deterministic', label: 'Deterministic (0.0, 1.0)' },
                ]}
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="text-[var(--text-secondary)]">Default Max New Tokens</span>
                <span className="font-mono tabular-nums">{settings.defaultParams.max_new_tokens}</span>
              </div>
              <Slider
                value={settings.defaultParams.max_new_tokens}
                min={1}
                max={MAX_OUTPUT_TOKENS}
                step={1}
                ariaLabel="Default max new tokens"
                onChange={(v) => updateSettings({ defaultParams: { ...settings.defaultParams, max_new_tokens: Math.round(v) } })}
              />
            </div>
          </Card>
        )}

        {tab === 'connection' && (
          <Card className="space-y-4">
            {publicOrigin && <p className="text-sm">Shared inference API · {publicOrigin}</p>}
            {!publicOrigin && nonLocal && (
              <div className="flex items-start gap-2.5 rounded-[10px] border border-[rgba(251,191,36,0.4)] bg-[var(--warning-soft)] p-3 text-xs text-[var(--warning)]">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  Warning: configuring a non-local backend URL. The existing FastAPI server has <strong>no authentication and no TLS</strong> — keep it on loopback unless behind a secured reverse proxy.
                </span>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {!publicOrigin && <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Backend Base URL</label>
                <Input
                  value={settings.backendUrl}
                  onChange={(e) => updateSettings({ backendUrl: e.target.value })}
                  className="font-mono"
                />
              </div>}
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Request Timeout (ms)</label>
                <Input
                  type="number"
                  min={1000}
                  max={60000}
                  value={settings.requestTimeoutMs}
                  onChange={(e) => updateSettings({ requestTimeoutMs: Number(e.target.value) || 5000 })}
                  className="font-mono tabular-nums"
                />
              </div>
            </div>
            {!publicOrigin && <Switch
              checked={settings.useDevProxy}
              onChange={(v) => updateSettings({ useDevProxy: v })}
              label="Use same-origin API (/api)"
              description="Uses the server hosting Infera or the local Vite proxy. Turn off to use the custom backend URL."
            />}
            <Switch
              checked={settings.autoReconnect}
              onChange={(v) => updateSettings({ autoReconnect: v })}
              label="Automatic reconnection polling"
            />
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button variant="primary" size="sm" loading={testing} leftIcon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => void handleTestConnection()}>
                Test Connection
              </Button>
              <Badge tone={connectionStatus === 'connected' ? 'success' : 'info'}>
                Status: {connectionStatus}
              </Badge>
              {lastConnectedAt && (
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  Last OK: {new Date(lastConnectedAt).toLocaleTimeString()}
                </span>
              )}
            </div>
            {testOutput && (
              <pre className="overflow-auto rounded-[10px] border border-[var(--border)] bg-[var(--code-bg)] p-3 font-mono text-xs text-[var(--chart-secondary)]">
                {testOutput}
              </pre>
            )}
          </Card>
        )}

        {tab === 'data' && (
          <div className="space-y-4">
            <Card className="space-y-4">
              <Switch
                checked={settings.saveHistoryLocally}
                onChange={(v) => updateSettings({ saveHistoryLocally: v })}
                label="Persist conversations & preferences in localStorage"
                description={`Current browser storage usage: ${(storageBytes / 1024).toFixed(1)} KiB · ${conversations.length} chats · ${experiments.length} experiments · ${customPresets.length} presets`}
              />
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => downloadTextFile('infera-conversations.json', JSON.stringify({ conversations }, null, 2), 'application/json')}
                >
                  Export Conversations
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => downloadTextFile('infera-settings.json', JSON.stringify(settings, null, 2), 'application/json')}
                >
                  Export Settings
                </Button>
                <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
                  Import Conversations
                </Button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImport(f);
                    e.target.value = '';
                  }}
                />
              </div>
            </Card>
            <Card className="border-[rgba(248,113,113,0.35)] space-y-3">
              <div className="flex items-center gap-2 text-[var(--error)]">
                <AlertTriangle className="h-4 w-4" />
                <h2 className="text-sm font-semibold">Danger Zone</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="destructive" size="sm" onClick={() => setConfirmClear('chats')}>Clear Conversations</Button>
                <Button variant="destructive" size="sm" onClick={() => setConfirmClear('exps')}>Clear Experiments</Button>
                <Button variant="destructive" size="sm" onClick={() => setConfirmClear('reset')}>Reset Preferences</Button>
                <Button variant="destructive" size="sm" onClick={() => setConfirmClear('all')}>Clear All Local Data</Button>
              </div>
            </Card>
          </div>
        )}

        {tab === 'about' && (
          <Card glow className="space-y-4">
            <div className="flex items-center gap-3.5">
              <InferaLogo size={48} glow />
              <div>
                <h2 className="text-xl font-semibold">Infera</h2>
                <p className="text-xs uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  Local LLM Inference Platform · v0.1.0
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              {[
                ['Language Model', 'Qwen/Qwen2-0.5B-Instruct (~500M params)'],
                ['Backend Stack', 'FastAPI · PyTorch · Hugging Face Tokenizer · SSE'],
                ['Frontend Stack', 'React 19 · TypeScript · Vite 6 · Tailwind v4 · Recharts'],
                ['Architecture', '24 Decoder Layers · GQA · RoPE · RMSNorm · Dynamic KV Cache'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-elevated)]/60 p-3">
                  <p className="text-[10.5px] uppercase tracking-wider text-[var(--text-muted)]">{k}</p>
                  <p className="mt-1 font-medium text-[var(--text-primary)]">{v}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <a
                href="https://github.com/ahilchatterjee-beep/LLM"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-medium text-[var(--accent-hover)]"
              >
                GitHub Repository <ExternalLink className="h-3.5 w-3.5" />
              </a>
              {!publicOrigin && <a
                href={settings.useDevProxy ? '/docs' : `${resolveApiBase(settings.backendUrl, false)}/docs`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--border)] bg-[var(--surface-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                Local FastAPI Docs <ExternalLink className="h-3.5 w-3.5" />
              </a>}
            </div>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={!!confirmClear}
        title="Confirm destructive action"
        message={
          confirmClear === 'chats'
            ? 'Clear all locally stored conversations?'
            : confirmClear === 'exps'
            ? 'Delete all saved Playground experiments?'
            : confirmClear === 'reset'
            ? 'Reset all application preferences back to defaults?'
            : 'Clear all conversations, experiments, custom presets, and preferences?'
        }
        confirmLabel="Confirm"
        destructive
        onCancel={() => setConfirmClear(null)}
        onConfirm={() => {
          if (confirmClear === 'chats') clearAllConversations();
          else if (confirmClear === 'exps') clearAllExperiments();
          else if (confirmClear === 'reset') resetSettings();
          else if (confirmClear === 'all') clearAllLocalData();
          pushToast('Done', 'info');
          setConfirmClear(null);
        }}
      />
    </div>
  );
}
