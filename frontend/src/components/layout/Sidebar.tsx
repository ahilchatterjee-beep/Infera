import { spaceMode } from '../../api/space';
import React, { useMemo, useState } from 'react';
import {
  Braces,
  ChartNoAxesCombined,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FlaskConical,
  HelpCircle,
  LayoutDashboard,
  MessageSquare,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Pin,
  Plus,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { useInfera } from '../../state/store';
import type { NavSection } from '../../types/infera';
import { cn } from '../../utils/cn';
import { downloadTextFile, getConversationGroup } from '../../utils/format';
import { ConfirmDialog, InferaLogo, Input, Modal, SearchInput, useToast } from '../ui';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ReactNode; badge?: string }> = [
  { id: 'chat', label: 'Chat', icon: <MessageSquare className="h-[17px] w-[17px]" /> },
  { id: 'playground', label: 'Playground', icon: <FlaskConical className="h-[17px] w-[17px]" /> },
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-[17px] w-[17px]" /> },
  { id: 'engine', label: 'Engine Visualization', icon: <Cpu className="h-[17px] w-[17px]" />, badge: 'LIVE' },
  { id: 'benchmarks', label: 'Benchmarks', icon: <ChartNoAxesCombined className="h-[17px] w-[17px]" /> },
  { id: 'tokens', label: 'Token Inspector', icon: <Braces className="h-[17px] w-[17px]" /> },
];

const GROUP_ORDER = ['Pinned', 'Today', 'Yesterday', 'Previous 7 days', 'Previous 30 days', 'Older'];

function highlightMatch(text: string, query: string): React.ReactNode {
  if (!query.trim()) return text;
  const idx = text.toLowerCase().indexOf(query.toLowerCase());
  if (idx === -1) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-[var(--accent-soft)] px-0.5 text-[var(--accent-hover)]">
        {text.slice(idx, idx + query.length)}
      </mark>
      {text.slice(idx + query.length)}
    </>
  );
}

/**
 * Compact Left Spatial HUD Pathway Topology mirroring the branching node
 * diagram in the orbital cockpit reference image, faithfully mapping Infera's real pipeline.
 */
function PathwayTopologyMini({ active }: { active: boolean }) {
  return (
    <div className="mx-3 mb-2 rounded-[10px] border border-[var(--border)] bg-[var(--code-bg)]/75 px-2.5 py-2">
      <div className="mb-1 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
        <span>Inference Pathway</span>
        <span className={active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}>
          {active ? 'ACTIVE' : 'STANDBY'}
        </span>
      </div>
      <svg viewBox="0 0 200 48" className="w-full h-[40px]" aria-hidden="true">
        <path
          d="M12 24 L46 12 L84 12 L116 24 L152 24 L188 12 M46 12 L84 36 L116 24 M152 24 L188 36"
          fill="none"
          stroke={active ? 'var(--accent)' : 'var(--border-strong)'}
          strokeWidth="1.2"
          strokeDasharray={active ? '4 4' : undefined}
          className={active ? 'animate-infera-flow' : ''}
        />
        {[
          [12, 24, '#FBBF24'],
          [46, 12, '#38E8FF'],
          [84, 12, '#38E8FF'],
          [84, 36, '#A78BFA'],
          [116, 24, '#38E8FF'],
          [152, 24, '#A78BFA'],
          [188, 12, '#34D399'],
          [188, 36, '#38E8FF'],
        ].map(([x, y, fill], i) => (
          <circle
            key={i}
            cx={x as number}
            cy={y as number}
            r={active ? 3.2 : 2.6}
            fill={fill as string}
            style={active ? { filter: `drop-shadow(0 0 4px ${fill})` } : undefined}
          />
        ))}
      </svg>
    </div>
  );
}

export function Sidebar() {
  const {
    activeSection,
    setActiveSection,
    sidebarCollapsed,
    setSidebarCollapsed,
    mobileNavOpen,
    setMobileNavOpen,
    conversations,
    activeConversationId,
    selectConversation,
    createConversation,
    renameConversation,
    togglePinConversation,
    duplicateConversation,
    deleteConversation,
    connectionStatus,
    settings,
    apiBase,
    setShortcutsOpen,
    backdropActivity,
  } = useInfera();
  const { pushToast } = useToast();

  const [search, setSearch] = useState('');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [renameTarget, setRenameTarget] = useState<{ id: string; title: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);

  const grouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = conversations.filter((c) => {
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
      );
    });
    const map = new Map<string, typeof filtered>();
    for (const c of filtered) {
      const grp = getConversationGroup(c.updatedAt, c.pinned);
      const arr = map.get(grp) ?? [];
      arr.push(c);
      map.set(grp, arr);
    }
    return GROUP_ORDER.filter((g) => map.has(g)).map((g) => ({ label: g, items: map.get(g)! }));
  }, [conversations, search]);

  const statusColor =
    connectionStatus === 'connected'
      ? 'bg-[var(--success)]'
      : connectionStatus === 'checking'
      ? 'bg-[var(--warning)]'
      : 'bg-[var(--info)]';

  const statusLabel =
    connectionStatus === 'connected'
      ? 'Neural Link Active'
      : connectionStatus === 'checking'
      ? 'Probing…'
      : spaceMode
      ? 'Space unavailable'
      : 'Offline · Replay';

  const content = (isMobileDrawer: boolean) => {
    const collapsed = !isMobileDrawer && sidebarCollapsed;
    return (
      <aside
        aria-label="Primary navigation"
        className={cn(
          'infera-sidebar-surface relative z-20 flex h-full flex-col transition-all duration-[var(--dur-panel)] select-none shrink-0',
          !isMobileDrawer && 'infera-wing-left',
          isMobileDrawer ? 'w-[280px]' : collapsed ? 'w-[68px]' : 'w-[248px]'
        )}
      >
        {/* Brand header */}
        <div className={cn('flex items-center px-3.5 pt-3.5 pb-2.5', collapsed ? 'justify-center flex-col gap-2' : 'justify-between')}>
          <button
            type="button"
            onClick={() => {
              setActiveSection('chat');
              setMobileNavOpen(false);
            }}
            className="flex items-center gap-2.5 text-left cursor-pointer group"
          >
            <InferaLogo size={collapsed ? 30 : 36} glow />
            {!collapsed && (
              <div className="min-w-0">
                <span className="block font-display text-[19px] font-bold tracking-[0.04em] leading-none text-[var(--text-primary)]">
                  INFERA
                </span>
                <span className="block mt-1 font-mono text-[8.5px] font-medium uppercase tracking-[0.18em] text-[var(--accent)]">
                  {spaceMode ? 'Hugging Face ZeroGPU' : 'Orbital LLM Platform'}
                </span>
              </div>
            )}
          </button>

          {isMobileDrawer ? (
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation"
              className="rounded-lg p-1.5 text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--accent)] cursor-pointer"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          )}
        </div>

        {/* Server link card */}
        {!collapsed && (
          <div className="px-3 pb-2.5">
            <button
              type="button"
              onClick={() => {
                setActiveSection('settings');
                setMobileNavOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--code-bg)]/80 px-2.5 py-1.5 text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              <span className={cn('h-2 w-2 rounded-full shrink-0', statusColor, connectionStatus === 'connected' && 'animate-infera-live-dot')} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-[10.5px] font-medium text-[var(--text-primary)]">
                  {apiBase === '/api' ? window.location.host + apiBase : apiBase.replace(/^https?:\/\//, '')}
                </p>
                <p className="text-[10px] text-[var(--text-muted)]">{statusLabel}</p>
              </div>
            </button>
          </div>
        )}

        {/* Primary CTA */}
        <div className="px-3 pb-2.5">
          <button
            type="button"
            onClick={() => {
              createConversation();
              setMobileNavOpen(false);
            }}
            title="New Chat"
            className={cn(
              'flex w-full items-center rounded-[10px] border border-cyan-300/45 [background:var(--cta-gradient)] hover:[background:var(--cta-gradient-hover)] text-white font-medium text-sm shadow-[0_0_24px_rgba(56,232,255,0.28)] transition-all cursor-pointer active:scale-[0.98]',
              collapsed ? 'h-9 justify-center' : 'h-9 justify-between px-3'
            )}
          >
            <span className="inline-flex items-center gap-2">
              <Plus className="h-4 w-4 shrink-0" />
              {!collapsed && <span>New Chat</span>}
            </span>
            {!collapsed && (
              <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[9.5px] text-white/90">
                Alt+N
              </kbd>
            )}
          </button>
        </div>

        {/* Navigation links */}
        <nav className="px-2.5 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={collapsed ? item.label : undefined}
                onClick={() => {
                  setActiveSection(item.id);
                  setMobileNavOpen(false);
                }}
                className={cn(
                  'flex w-full items-center rounded-[9px] text-[13px] font-medium transition-all duration-[var(--dur-hover)] cursor-pointer border',
                  collapsed ? 'h-9 justify-center px-0' : 'h-8.5 justify-between px-2.5',
                  active
                    ? 'bg-[var(--surface-selected)]/85 text-[var(--text-primary)] border-[var(--border-strong)] shadow-[inset_2px_0_0_var(--accent),var(--glow-cyan)]'
                    : 'text-[var(--text-secondary)] border-transparent hover:bg-[var(--surface-hover)]/70 hover:text-[var(--text-primary)]'
                )}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <span className={cn(active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]')}>
                    {item.icon}
                  </span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && item.badge && (
                  <span className="rounded-full border border-[var(--border-glow)] bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono text-[9px] font-semibold tracking-wider text-[var(--accent)]">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
          <button
            type="button"
            title={collapsed ? 'Settings' : undefined}
            onClick={() => {
              setActiveSection('settings');
              setMobileNavOpen(false);
            }}
            className={cn(
              'flex w-full items-center rounded-[9px] text-[13px] font-medium transition-all duration-[var(--dur-hover)] cursor-pointer border',
              collapsed ? 'h-9 justify-center px-0' : 'h-8.5 gap-2.5 px-2.5',
              activeSection === 'settings'
                ? 'bg-[var(--surface-selected)]/85 text-[var(--text-primary)] border-[var(--border-strong)] shadow-[inset_2px_0_0_var(--accent),var(--glow-cyan)]'
                : 'text-[var(--text-secondary)] border-transparent hover:bg-[var(--surface-hover)]/70 hover:text-[var(--text-primary)]'
            )}
          >
            <span className={cn(activeSection === 'settings' ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]')}>
              <Settings className="h-[17px] w-[17px]" />
            </span>
            {!collapsed && <span>Settings</span>}
          </button>
        </nav>

        {/* Mini Spatial HUD Pathway + 3-card live telemetry gauges */}
        {!collapsed && (
          <div className="mt-2.5 space-y-1.5">
            <PathwayTopologyMini active={backdropActivity === 'decoding' || backdropActivity === 'prefill'} />
          </div>
        )}

        {/* Conversation history */}
        {!collapsed && (
          <div className="flex min-h-0 flex-1 flex-col border-t border-[var(--border)]/80 pt-2.5">
            <div className="px-3 pb-2">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="font-display text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  Session Log
                </span>
                <span className="font-mono text-[10px] text-[var(--accent)] tabular-nums">
                  {conversations.length}
                </span>
              </div>
              <SearchInput value={search} onChange={setSearch} placeholder="Search chats…" />
            </div>

            <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-2.5">
              {grouped.length === 0 ? (
                <div className="px-2 py-6 text-center text-xs text-[var(--text-muted)]">
                  No matching conversations.
                </div>
              ) : (
                grouped.map((group) => (
                  <div key={group.label}>
                    <p className="px-2 pb-1 text-[9.5px] font-mono uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
                      {group.label === 'Pinned' && <Pin className="h-2.5 w-2.5 text-[var(--accent-amber)]" />}
                      {group.label}
                    </p>
                    <div className="space-y-0.5">
                      {group.items.map((conv) => {
                        const isActive = activeSection === 'chat' && conv.id === activeConversationId;
                        const menuOpen = menuOpenId === conv.id;
                        return (
                          <div key={conv.id} className="relative group">
                            <button
                              type="button"
                              onClick={() => {
                                selectConversation(conv.id);
                                setMobileNavOpen(false);
                              }}
                              className={cn(
                                'flex w-full items-center justify-between rounded-[8px] px-2 py-1.5 text-left text-[12px] transition-colors cursor-pointer border',
                                isActive
                                  ? 'bg-[var(--surface-selected)]/80 border-[var(--border)] text-[var(--text-primary)] font-medium'
                                  : 'border-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]/65 hover:text-[var(--text-primary)]'
                              )}
                            >
                              <span className="truncate pr-6">{highlightMatch(conv.title, search)}</span>
                            </button>

                            <button
                              type="button"
                              aria-label={`Actions for ${conv.title}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setMenuOpenId(menuOpen ? null : conv.id);
                              }}
                              className={cn(
                                'absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)] cursor-pointer',
                                menuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                              )}
                            >
                              <MoreHorizontal className="h-3.5 w-3.5" />
                            </button>

                            {menuOpen && (
                              <div
                                className="absolute right-0 top-full z-40 mt-1 w-40 rounded-[10px] border border-[var(--border-strong)] bg-[var(--surface-elevated-glass)] p-1 backdrop-blur-xl shadow-[var(--shadow-popover)]"
                                onMouseLeave={() => setMenuOpenId(null)}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRenameTarget({ id: conv.id, title: conv.title });
                                    setMenuOpenId(null);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                                >
                                  <Pencil className="h-3.5 w-3.5 text-[var(--text-muted)]" /> Rename
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    togglePinConversation(conv.id);
                                    setMenuOpenId(null);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                                >
                                  <Pin className="h-3.5 w-3.5 text-[var(--text-muted)]" /> {conv.pinned ? 'Unpin' : 'Pin'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    duplicateConversation(conv.id);
                                    pushToast('Conversation duplicated', 'success');
                                    setMenuOpenId(null);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                                >
                                  <Copy className="h-3.5 w-3.5 text-[var(--text-muted)]" /> Duplicate
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    downloadTextFile(`infera-${conv.id}.json`, JSON.stringify(conv, null, 2), 'application/json');
                                    pushToast('Conversation exported', 'success');
                                    setMenuOpenId(null);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--surface-hover)] cursor-pointer"
                                >
                                  <Download className="h-3.5 w-3.5 text-[var(--text-muted)]" /> Export JSON
                                </button>
                                <div className="my-1 border-t border-[var(--border)]" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (settings.confirmDelete) {
                                      setDeleteTarget({ id: conv.id, title: conv.title });
                                    } else {
                                      deleteConversation(conv.id);
                                      pushToast('Conversation deleted', 'info');
                                    }
                                    setMenuOpenId(null);
                                  }}
                                  className="flex w-full items-center gap-2 rounded-[6px] px-2 py-1.5 text-xs text-[var(--error)] hover:bg-[var(--error-soft)] cursor-pointer"
                                >
                                  <Trash2 className="h-3.5 w-3.5" /> Delete
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Footer metadata */}
        <div className={cn('mt-auto border-t border-[var(--border)]/80 px-3 py-2 text-[10.5px] text-[var(--text-muted)]', collapsed && 'flex flex-col items-center gap-2 px-1')}>
          {!collapsed ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-[10px] text-[var(--text-secondary)]">Qwen2-0.5B-Instruct</span>
                <span className="font-mono text-[10px]">v0.1.0</span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShortcutsOpen(true)}
                  className="inline-flex items-center gap-1 text-[10.5px] hover:text-[var(--accent)] cursor-pointer"
                >
                  <HelpCircle className="h-3.5 w-3.5" /> Shortcuts
                </button>
                <a
                  href="https://github.com/ahilchatterjee-beep/Infera"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[10.5px] hover:text-[var(--accent)]"
                >
                  GitHub <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              title="Keyboard shortcuts"
              aria-label="Keyboard shortcuts"
              className="rounded p-1.5 hover:bg-[var(--surface-hover)] hover:text-[var(--accent)] cursor-pointer"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          )}
        </div>
      </aside>
    );
  };

  return (
    <>
      <div className="hidden md:block h-full shrink-0">{content(false)}</div>

      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex md:hidden bg-black/65 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          {content(true)}
        </div>
      )}

      <Modal
        open={!!renameTarget}
        onClose={() => setRenameTarget(null)}
        title="Rename conversation"
        maxWidth="max-w-sm"
        footer={
          <>
            <button type="button" onClick={() => setRenameTarget(null)} className="rounded-lg px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] cursor-pointer">
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (renameTarget) renameConversation(renameTarget.id, renameTarget.title);
                setRenameTarget(null);
              }}
              className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[#040812] hover:bg-[var(--accent-hover)] cursor-pointer"
            >
              Save
            </button>
          </>
        }
      >
        <Input
          autoFocus
          value={renameTarget?.title ?? ''}
          onChange={(e) => setRenameTarget((prev) => (prev ? { ...prev, title: e.target.value } : null))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && renameTarget) {
              renameConversation(renameTarget.id, renameTarget.title);
              setRenameTarget(null);
            }
          }}
          placeholder="Conversation title"
        />
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete conversation?"
        message={`"${deleteTarget?.title ?? ''}" will be permanently removed from local browser storage.`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteConversation(deleteTarget.id);
            pushToast('Conversation deleted', 'info');
          }
          setDeleteTarget(null);
        }}
      />
    </>
  );
}
