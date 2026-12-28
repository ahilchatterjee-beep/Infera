import { useEffect, useMemo, useState } from 'react';
import {
  Braces,
  ChartNoAxesCombined,
  Command,
  Cpu,
  FlaskConical,
  Keyboard,
  LayoutDashboard,
  MessageSquare,
  Moon,
  PanelLeft,
  Plus,
  RefreshCw,
  Settings,
  SlidersHorizontal,
  Sun,
} from 'lucide-react';
import { useInfera } from '../../state/store';
import { cn } from '../../utils/cn';
import { useToast } from '../ui';

interface PaletteAction {
  id: string;
  group: 'Navigation' | 'Actions' | 'Workspace';
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette() {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    setActiveSection,
    createConversation,
    sidebarCollapsed,
    setSidebarCollapsed,
    configDrawerOpen,
    setConfigDrawerOpen,
    resolvedTheme,
    updateSettings,
    recheckConnection,
    setShortcutsOpen,
  } = useInfera();
  const { pushToast } = useToast();

  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  const actions = useMemo<PaletteAction[]>(
    () => [
      { id: 'new-chat', group: 'Actions', label: 'New Chat', hint: 'Alt+N', icon: <Plus className="h-4 w-4" />, run: () => createConversation() },
      { id: 'test-conn', group: 'Actions', label: 'Test Backend Connection', icon: <RefreshCw className="h-4 w-4" />, run: () => void recheckConnection().then((ok) => pushToast(ok ? 'Server reachable' : 'Server offline (Replay active)', ok ? 'success' : 'warning')) },
      { id: 'nav-chat', group: 'Navigation', label: 'Open Chat', icon: <MessageSquare className="h-4 w-4" />, run: () => setActiveSection('chat') },
      { id: 'nav-play', group: 'Navigation', label: 'Open Playground', icon: <FlaskConical className="h-4 w-4" />, run: () => setActiveSection('playground') },
      { id: 'nav-dash', group: 'Navigation', label: 'Open Dashboard', icon: <LayoutDashboard className="h-4 w-4" />, run: () => setActiveSection('dashboard') },
      { id: 'nav-engine', group: 'Navigation', label: 'Open Engine Visualization', icon: <Cpu className="h-4 w-4" />, run: () => setActiveSection('engine') },
      { id: 'nav-bench', group: 'Navigation', label: 'Open Benchmarks', icon: <ChartNoAxesCombined className="h-4 w-4" />, run: () => setActiveSection('benchmarks') },
      { id: 'nav-tok', group: 'Navigation', label: 'Open Token Inspector', icon: <Braces className="h-4 w-4" />, run: () => setActiveSection('tokens') },
      { id: 'nav-set', group: 'Navigation', label: 'Open Settings', icon: <Settings className="h-4 w-4" />, run: () => setActiveSection('settings') },
      { id: 'tog-side', group: 'Workspace', label: 'Toggle Sidebar', icon: <PanelLeft className="h-4 w-4" />, run: () => setSidebarCollapsed(!sidebarCollapsed) },
      { id: 'tog-cfg', group: 'Workspace', label: 'Toggle Generation Settings Drawer', icon: <SlidersHorizontal className="h-4 w-4" />, run: () => setConfigDrawerOpen(!configDrawerOpen) },
      { id: 'tog-theme', group: 'Workspace', label: `Switch to ${resolvedTheme === 'dark' ? 'Light' : 'Dark'} Theme`, icon: resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />, run: () => updateSettings({ theme: resolvedTheme === 'dark' ? 'light' : 'dark' }) },
      { id: 'shortcuts', group: 'Workspace', label: 'Keyboard Shortcuts', hint: 'Ctrl+/', icon: <Keyboard className="h-4 w-4" />, run: () => setShortcutsOpen(true) },
    ],
    [createConversation, recheckConnection, pushToast, setActiveSection, sidebarCollapsed, setSidebarCollapsed, configDrawerOpen, setConfigDrawerOpen, resolvedTheme, updateSettings, setShortcutsOpen]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter((a) => a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q));
  }, [actions, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query, commandPaletteOpen]);

  useEffect(() => {
    if (!commandPaletteOpen) {
      setQuery('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setCommandPaletteOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIdx((i) => Math.min(filtered.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIdx((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && filtered[activeIdx]) {
        e.preventDefault();
        filtered[activeIdx].run();
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commandPaletteOpen, filtered, activeIdx, setCommandPaletteOpen]);

  if (!commandPaletteOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-start justify-center pt-[14vh] p-4 bg-black/60 backdrop-blur-sm animate-infera-enter"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setCommandPaletteOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="w-full max-w-xl overflow-hidden rounded-[16px] border border-[var(--border-strong)] bg-[var(--surface-elevated-glass)] backdrop-blur-2xl shadow-[var(--shadow-popover)]"
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-4 py-3">
          <Command className="h-4 w-4 text-[var(--accent)] shrink-0" />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command or jump to a workspace…"
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:shadow-none"
          />
          <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
            Esc
          </kbd>
        </div>

        <div className="max-h-[340px] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <p className="py-6 text-center text-xs text-[var(--text-muted)]">No commands match “{query}”.</p>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => {
                  item.run();
                  setCommandPaletteOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-3 rounded-[9px] px-3 py-2 text-left text-sm cursor-pointer transition-colors',
                  idx === activeIdx
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)] border border-[var(--border-accent)]'
                    : 'text-[var(--text-secondary)] border border-transparent hover:bg-[var(--surface-hover)]'
                )}
              >
                <span className="inline-flex items-center gap-2.5">
                  <span className="text-[var(--accent-hover)]">{item.icon}</span>
                  <span>{item.label}</span>
                  <span className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{item.group}</span>
                </span>
                {item.hint && (
                  <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                    {item.hint}
                  </kbd>
                )}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
