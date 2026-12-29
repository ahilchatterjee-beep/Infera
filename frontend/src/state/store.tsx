import { spaceMode } from '../api/space';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { checkHealth, fetchMetrics, resolveApiBase } from '../api/inferaClient';
import { DEFAULT_OUTPUT_TOKENS, savedOutputLimit } from '../api/contextLimits';
import { createSeedConversations, RECORDED_RUNS, recordedRunToTokenEvents } from '../data/demoTraces';
import type {
  AppSettings,
  BackdropActivity,
  ChatMessage,
  ConnectionStatus,
  Conversation,
  CustomPreset,
  GenerationParams,
  GenerationPresetId,
  NavSection,
  PlaygroundExperiment,
  ServerMetrics,
  TelemetrySample,
  TokenEvent,
} from '../types/infera';
import { makeId } from '../utils/format';

export const GENERATION_PRESETS: Record<Exclude<GenerationPresetId, 'custom'>, { label: string; temperature: number; top_p: number; desc: string }> = {
  default: { label: 'Server Default', temperature: 0.0, top_p: 1.0, desc: 'Backend defaults (greedy, temp 0, top_p 1).' },
  precise: { label: 'Precise', temperature: 0.2, top_p: 0.9, desc: 'Low variance, factual & code-oriented.' },
  balanced: { label: 'Balanced', temperature: 0.7, top_p: 0.95, desc: 'Natural phrasing with controlled diversity.' },
  creative: { label: 'Creative', temperature: 1.0, top_p: 0.95, desc: 'Higher entropy for brainstorming and prose.' },
  deterministic: { label: 'Deterministic', temperature: 0.0, top_p: 1.0, desc: 'Greedy argmax decoding (ignores top_p).' },
};

export const DEFAULT_SETTINGS: AppSettings = {
  searchPreference: 'auto',
  theme: 'dark',
  fontScale: 1,
  chatMaxWidth: 'standard',
  density: 'comfortable',
  reducedMotion: false,
  backdropEnabled: true,
  backdropIntensity: 74,
  showTimestamps: false,
  showResponseStats: true,
  showStatusBar: true,
  autoNameConversations: true,
  confirmDelete: true,
  defaultLanding: 'chat',
  backendUrl: 'http://127.0.0.1:8000',
  useDevProxy: true,
  requestTimeoutMs: 5000,
  autoReconnect: true,
  retryIntervalMs: 6000,
  saveHistoryLocally: true,
  defaultParams: {
    max_new_tokens: DEFAULT_OUTPUT_TOKENS,
    temperature: 0,
    top_p: 1,
    seed: null,
    lockSeed: false,
    preset: 'default',
  },
};

const STORAGE_KEY = 'infera.state.v1';

interface PersistedState {
  outputDefaultMigrated?: boolean;
  activeConversationId?: string;
  conversations: Conversation[];
  settings: AppSettings;
  customPresets: CustomPreset[];
  experiments: PlaygroundExperiment[];
}

function loadPersisted(): Partial<PersistedState> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedState>;
  } catch {
    return {};
  }
}

interface InferaContextValue {
  activeSection: NavSection;
  setActiveSection: (s: NavSection) => void;
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (v: boolean) => void;
  mobileNavOpen: boolean;
  setMobileNavOpen: (v: boolean) => void;
  configDrawerOpen: boolean;
  setConfigDrawerOpen: (v: boolean) => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (v: boolean) => void;
  shortcutsOpen: boolean;
  setShortcutsOpen: (v: boolean) => void;
  modelInfoOpen: boolean;
  setModelInfoOpen: (v: boolean) => void;
  resolvedTheme: 'dark' | 'light';

  settings: AppSettings;
  updateSettings: (patch: Partial<AppSettings>) => void;
  resetSettings: () => void;

  params: GenerationParams;
  previousParams: GenerationParams;
  setParams: (next: GenerationParams | ((prev: GenerationParams) => GenerationParams)) => void;
  restorePreviousParams: () => void;
  applyPreset: (presetId: Exclude<GenerationPresetId, 'custom'>) => void;
  customPresets: CustomPreset[];
  saveCustomPreset: (name: string) => void;
  deleteCustomPreset: (id: string) => void;

  conversations: Conversation[];
  activeConversationId: string;
  activeConversation: Conversation | undefined;
  selectConversation: (id: string) => void;
  createConversation: (initialTitle?: string) => string;
  renameConversation: (id: string, title: string) => void;
  togglePinConversation: (id: string) => void;
  duplicateConversation: (id: string) => void;
  deleteConversation: (id: string) => void;
  clearAllConversations: () => void;
  importConversations: (items: Conversation[]) => void;
  setConversationDraft: (id: string, draft: string) => void;
  appendMessage: (convId: string, msg: ChatMessage) => void;
  updateMessage: (convId: string, msgId: string, patch: Partial<ChatMessage>) => void;
  truncateFromMessage: (convId: string, msgId: string) => void;

  experiments: PlaygroundExperiment[];
  saveExperiment: (exp: PlaygroundExperiment) => void;
  deleteExperiment: (id: string) => void;
  clearAllExperiments: () => void;
  clearAllLocalData: () => void;

  inspectedTokens: { label: string; source: 'live' | 'replay'; tokens: TokenEvent[] };
  setInspectedTokens: (data: { label: string; source: 'live' | 'replay'; tokens: TokenEvent[] }) => void;

  connectionStatus: ConnectionStatus;
  connectionDetail: string;
  lastConnectedAt: string | null;
  demoModeForced: boolean;
  setDemoModeForced: (v: boolean) => void;
  recheckConnection: () => Promise<boolean>;
  apiBase: string;
  serverMetrics: ServerMetrics | null;
  telemetryHistory: TelemetrySample[];
  metricsPaused: boolean;
  setMetricsPaused: (v: boolean) => void;
  refreshMetrics: () => Promise<void>;

  backdropActivity: BackdropActivity;
  setBackdropActivity: (a: BackdropActivity) => void;
}

const InferaContext = createContext<InferaContextValue | null>(null);

export function InferaProvider({ children }: { children: React.ReactNode }) {
  const persisted = useMemo(() => loadPersisted(), []);

  const [settings, setSettings] = useState<AppSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...(persisted.settings ?? {}),
    defaultParams: {
      ...DEFAULT_SETTINGS.defaultParams,
      ...persisted.settings?.defaultParams,
      max_new_tokens: savedOutputLimit(
        persisted.settings?.defaultParams?.max_new_tokens, persisted.outputDefaultMigrated
      ),
    },
  }));
  const [conversations, setConversations] = useState<Conversation[]>(() =>
    persisted.conversations?.length ? persisted.conversations : createSeedConversations()
  );
  const [activeConversationId, setActiveConversationId] = useState<string>(() => {
    return conversations.find(c => c.id === persisted.activeConversationId)?.id
      ?? conversations.find(c => c.messages.length === 0)?.id ?? conversations[0]?.id ?? '';
  });
  const [customPresets, setCustomPresets] = useState<CustomPreset[]>(() => persisted.customPresets ?? []);
  const [experiments, setExperiments] = useState<PlaygroundExperiment[]>(() => persisted.experiments ?? []);

  const [activeSection, setActiveSection] = useState<NavSection>(settings.defaultLanding);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [configDrawerOpen, setConfigDrawerOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [modelInfoOpen, setModelInfoOpen] = useState(false);

  const [params, setParamsState] = useState<GenerationParams>(settings.defaultParams);
  const [previousParams, setPreviousParams] = useState<GenerationParams>(settings.defaultParams);

  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('checking');
  const [connectionDetail, setConnectionDetail] = useState('Checking server health…');
  const [lastConnectedAt, setLastConnectedAt] = useState<string | null>(null);
  const [demoModeForced, setDemoModeForced] = useState(false);
  const [serverMetrics, setServerMetrics] = useState<ServerMetrics | null>(null);
  const [telemetryHistory, setTelemetryHistory] = useState<TelemetrySample[]>([]);
  const [metricsPaused, setMetricsPaused] = useState(false);
  const [backdropActivity, setBackdropActivity] = useState<BackdropActivity>('idle');

  const [inspectedTokens, setInspectedTokens] = useState<{ label: string; source: 'live' | 'replay'; tokens: TokenEvent[] }>({
    label: RECORDED_RUNS[0].prompt,
    source: 'replay',
    tokens: recordedRunToTokenEvents(RECORDED_RUNS[0]),
  });

  const lastSampleRef = useRef<{ tokens: number; ts: number } | null>(null);

  const apiBase = useMemo(
    () => resolveApiBase(settings.backendUrl, settings.useDevProxy),
    [settings.backendUrl, settings.useDevProxy]
  );

  // Resolve system theme
  const [systemTheme, setSystemTheme] = useState<'dark' | 'light'>(() =>
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: light)');
    if (!mq) return;
    const handler = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'light' : 'dark');
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: 'dark' | 'light' = settings.theme === 'system' ? systemTheme : settings.theme;

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', resolvedTheme);
    document.documentElement.setAttribute('data-density', settings.density);
    document.documentElement.setAttribute('data-reduced-motion', String(settings.reducedMotion));
    document.documentElement.style.setProperty('--ui-font-scale', String(settings.fontScale));
  }, [resolvedTheme, settings.density, settings.reducedMotion, settings.fontScale]);

  // Persist locally
  useEffect(() => {
    if (!settings.saveHistoryLocally) return;
    try {
      const payload: PersistedState = {
        outputDefaultMigrated: true, activeConversationId, conversations, settings, customPresets, experiments,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors cleanly.
    }
  }, [activeConversationId, conversations, settings, customPresets, experiments]);

  const recheckConnection = useCallback(async () => {
    setConnectionStatus('checking');
    const result = await checkHealth(apiBase, settings.requestTimeoutMs);
    if (result.ok) {
      setConnectionStatus('connected');
      setConnectionDetail(`Connected (${result.latencyMs} ms)`);
      setLastConnectedAt(new Date().toISOString());
      return true;
    }
    setConnectionStatus(demoModeForced ? 'demo' : 'disconnected');
    setConnectionDetail(spaceMode ? 'Waiting for ZeroGPU' : `${result.statusText} — Replay mode available`);
    return false;
  }, [apiBase, settings.requestTimeoutMs, demoModeForced]);

  const refreshMetrics = useCallback(async () => {
    if (connectionStatus !== 'connected') return;
    const m = await fetchMetrics(apiBase, settings.requestTimeoutMs);
    if (!m) {
      setServerMetrics(null);
      lastSampleRef.current = null;
      const health = await checkHealth(apiBase, settings.requestTimeoutMs);
      if (!health.ok) {
        setConnectionStatus('disconnected');
        setConnectionDetail(health.statusText);
      }
      return;
    }
    const now = Date.now();
    let rolling = 0;
    if (lastSampleRef.current) {
      const dtSec = Math.max(0.25, (now - lastSampleRef.current.ts) / 1000);
      rolling = Math.max(0, (m.generated_tokens - lastSampleRef.current.tokens) / dtSec);
    }
    lastSampleRef.current = { tokens: m.generated_tokens, ts: now };
    setServerMetrics(m);
    setTelemetryHistory((prev) => [
      ...prev.slice(-119),
      {
        timestamp: now,
        label: new Date(now).toLocaleTimeString([], { hour12: false, minute: '2-digit', second: '2-digit' }),
        lifetimeTokS: m.tokens_per_second,
        rollingTokS: rolling,
        activeRequests: m.active_requests,
        queueLength: m.queue_length,
        meanTtftMs: m.mean_ttft_seconds !== null ? m.mean_ttft_seconds * 1000 : null,
        completed: m.completed,
        failed: m.failed,
        cancelled: m.cancelled,
        generatedTokens: m.generated_tokens,
        source: 'live',
      },
    ]);
  }, [apiBase, connectionStatus, settings.requestTimeoutMs]);

  // Initial health probe & reconnect timer
  useEffect(() => {
    void recheckConnection();
  }, [recheckConnection]);

  useEffect(() => {
    if (connectionStatus === 'connected') {
      if (metricsPaused || spaceMode) return;
      void refreshMetrics();
      const id = window.setInterval(() => void refreshMetrics(), 2500);
      return () => window.clearInterval(id);
    }
    if (!settings.autoReconnect) return;
    const id = window.setInterval(() => void recheckConnection(), Math.max(4000, settings.retryIntervalMs));
    return () => window.clearInterval(id);
  }, [connectionStatus, metricsPaused, refreshMetrics, recheckConnection, settings.autoReconnect, settings.retryIntervalMs]);

  // Global keyboard shortcuts (Ctrl+K, Ctrl+N, Ctrl+/)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      } else if (mod && e.key === '/') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (mod && e.key.toLowerCase() === 'n' && !e.shiftKey) {
        // Note: browsers often reserve Ctrl+N, so we also provide Alt+N in UI hints.
        if (e.altKey) {
          e.preventDefault();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
    setParamsState(DEFAULT_SETTINGS.defaultParams);
  }, []);

  const setParams = useCallback((next: GenerationParams | ((prev: GenerationParams) => GenerationParams)) => {
    setParamsState((prev) => {
      setPreviousParams(prev);
      return typeof next === 'function' ? next(prev) : next;
    });
  }, []);

  const restorePreviousParams = useCallback(() => {
    setParamsState(previousParams);
  }, [previousParams]);

  const applyPreset = useCallback((presetId: Exclude<GenerationPresetId, 'custom'>) => {
    const p = GENERATION_PRESETS[presetId];
    setParams((prev) => ({ ...prev, temperature: p.temperature, top_p: p.top_p, preset: presetId }));
  }, [setParams]);

  const saveCustomPreset = useCallback((name: string) => {
    setCustomPresets((prev) => [
      ...prev,
      {
        id: makeId('preset'),
        name: name.trim() || 'Custom preset',
        temperature: params.temperature,
        top_p: params.top_p,
        max_new_tokens: params.max_new_tokens,
        seed: params.seed,
      },
    ]);
  }, [params]);

  const deleteCustomPreset = useCallback((id: string) => {
    setCustomPresets((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const createConversation = useCallback((initialTitle = 'New conversation') => {
    const id = makeId('conv');
    const now = new Date().toISOString();
    const conv: Conversation = { id, title: initialTitle, pinned: false, createdAt: now, updatedAt: now, messages: [], draft: '' };
    setConversations((prev) => [conv, ...prev]);
    setActiveConversationId(id);
    setActiveSection('chat');
    return id;
  }, []);

  const renameConversation = useCallback((id: string, title: string) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, title: title.trim() || c.title, updatedAt: new Date().toISOString() } : c)));
  }, []);

  const togglePinConversation = useCallback((id: string) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c)));
  }, []);

  const duplicateConversation = useCallback((id: string) => {
    setConversations((prev) => {
      const target = prev.find((c) => c.id === id);
      if (!target) return prev;
      const now = new Date().toISOString();
      const copy: Conversation = {
        ...target,
        id: makeId('conv'),
        title: `${target.title} (Copy)`,
        pinned: false,
        createdAt: now,
        updatedAt: now,
        messages: target.messages.map((m) => ({ ...m, id: makeId('msg') })),
      };
      return [copy, ...prev];
    });
  }, []);

  const deleteConversation = useCallback((id: string) => {
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (activeConversationId === id) {
        setActiveConversationId(next[0]?.id ?? '');
      }
      return next;
    });
  }, [activeConversationId]);

  const clearAllConversations = useCallback(() => {
    const fresh: Conversation = {
      id: makeId('conv'),
      title: 'New conversation',
      pinned: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      messages: [],
    };
    setConversations([fresh]);
    setActiveConversationId(fresh.id);
  }, []);

  const importConversations = useCallback((items: Conversation[]) => {
    setConversations((prev) => {
      const existing = new Set(prev.map((c) => c.id));
      const sanitized = items.map((c) => (existing.has(c.id) ? { ...c, id: makeId('conv') } : c));
      return [...sanitized, ...prev];
    });
  }, []);

  const setConversationDraft = useCallback((id: string, draft: string) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, draft } : c)));
  }, []);

  const appendMessage = useCallback((convId: string, msg: ChatMessage) => {
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== convId) return c;
        const shouldName = settings.autoNameConversations && c.messages.length === 0 && msg.role === 'user' && c.title === 'New conversation';
        const autoTitle = msg.content.trim().slice(0, 42) + (msg.content.trim().length > 42 ? '…' : '');
        return {
          ...c,
          title: shouldName ? autoTitle : c.title,
          updatedAt: new Date().toISOString(),
          messages: [...c.messages, msg],
        };
      })
    );
  }, [settings.autoNameConversations]);

  const updateMessage = useCallback((convId: string, msgId: string, patch: Partial<ChatMessage>) => {
    setConversations((prev) =>
      prev.map((c) =>
        c.id === convId
          ? { ...c, updatedAt: new Date().toISOString(), messages: c.messages.map((m) => (m.id === msgId ? { ...m, ...patch } : m)) }
          : c
      )
    );
  }, []);

  const truncateFromMessage = useCallback((convId: string, msgId: string) => {
    setConversations((prev) =>
      prev.map((c) => {
        if (c.id !== convId) return c;
        const idx = c.messages.findIndex((m) => m.id === msgId);
        return idx === -1 ? c : { ...c, messages: c.messages.slice(0, idx) };
      })
    );
  }, []);

  const saveExperiment = useCallback((exp: PlaygroundExperiment) => {
    setExperiments((prev) => [exp, ...prev.filter((e) => e.id !== exp.id)]);
  }, []);

  const deleteExperiment = useCallback((id: string) => {
    setExperiments((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const clearAllExperiments = useCallback(() => setExperiments([]), []);

  const clearAllLocalData = useCallback(() => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setSettings(DEFAULT_SETTINGS);
    setCustomPresets([]);
    setExperiments([]);
    const fresh = createSeedConversations();
    setConversations(fresh);
    setActiveConversationId(fresh.find((c) => c.messages.length === 0)?.id ?? fresh[0].id);
  }, []);

  const activeConversation = conversations.find((c) => c.id === activeConversationId);

  return (
    <InferaContext.Provider
      value={{
        activeSection,
        setActiveSection,
        sidebarCollapsed,
        setSidebarCollapsed,
        mobileNavOpen,
        setMobileNavOpen,
        configDrawerOpen,
        setConfigDrawerOpen,
        commandPaletteOpen,
        setCommandPaletteOpen,
        shortcutsOpen,
        setShortcutsOpen,
        modelInfoOpen,
        setModelInfoOpen,
        resolvedTheme,
        settings,
        updateSettings,
        resetSettings,
        params,
        previousParams,
        setParams,
        restorePreviousParams,
        applyPreset,
        customPresets,
        saveCustomPreset,
        deleteCustomPreset,
        conversations,
        activeConversationId,
        activeConversation,
        selectConversation: (id) => {
          setActiveConversationId(id);
          setActiveSection('chat');
        },
        createConversation,
        renameConversation,
        togglePinConversation,
        duplicateConversation,
        deleteConversation,
        clearAllConversations,
        importConversations,
        setConversationDraft,
        appendMessage,
        updateMessage,
        truncateFromMessage,
        experiments,
        saveExperiment,
        deleteExperiment,
        clearAllExperiments,
        clearAllLocalData,
        inspectedTokens,
        setInspectedTokens,
        connectionStatus,
        connectionDetail,
        lastConnectedAt,
        demoModeForced,
        setDemoModeForced,
        recheckConnection,
        apiBase,
        serverMetrics,
        telemetryHistory,
        metricsPaused,
        setMetricsPaused,
        refreshMetrics,
        backdropActivity,
        setBackdropActivity,
      }}
    >
      {children}
    </InferaContext.Provider>
  );
}

export function useInfera(): InferaContextValue {
  const ctx = useContext(InferaContext);
  if (!ctx) throw new Error('useInfera must be used inside InferaProvider');
  return ctx;
}
