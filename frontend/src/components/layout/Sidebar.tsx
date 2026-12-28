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
  { id: 'chat', label: 'Chat', icon: <MessageSquare className="h-[18px] w-[18px]" /> },
  { id: 'playground', label: 'Playground', icon: <FlaskConical className="h-[18px] w-[18px]" /> },
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="h-[18px] w-[18px]" /> },
  { id: 'engine', label: 'Engine Visualization', icon: <Cpu className="h-[18px] w-[18px]" />, badge: 'LIVE' },
  { id: 'benchmarks', label: 'Benchmarks', icon: <ChartNoAxesCombined className="h-[18px] w-[18px]" /> },
  { id: 'tokens', label: 'Token Inspector', icon: <Braces className="h-[18px] w-[18px]" /> },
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
      ? 'Connected'
      : connectionStatus === 'checking'
      ? 'Checking…'
      : spaceMode ? 'Space unavailable' : 'Offline · Replay';

  const content = (isMobileDrawer: boolean) => {
    const collapsed = !isMobileDrawer && sidebarCollapsed;
    return (
      <aside
        aria-label="Primary navigation"
        className={cn(
          'infera-sidebar-surface relative z-20 flex h-full flex-col transition-all duration-[var(--dur-panel)] select-none shrink-0',
          isMobileDrawer ? 'w-[280px]' : collapsed ? 'w-[64px]' : 'w-[248px]'
        )}
      >
        {/* Brand header */}
        <div className={cn('flex items-center px-3.5 pt-4 pb-3', collapsed ? 'justify-center flex-col gap-2' : 'justify-between')}>
          <button
            type="button"
            onClick={() => {
              setActiveSection('chat');
              setMobileNavOpen(false);
            }}
            className="flex items-center gap-2.5 text-left cursor-pointer group"
          >
            <InferaLogo size={collapsed ? 28 : 34} glow />
            {!collapsed && (
              <div className="min-w-0">
                <span className="block text-[19px] font-semibold tracking-tight leading-none text-[var(--text-primary)]">
                  Infera
                </span>
                <span className="block mt-1 text-[9.5px] font-medium uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  {spaceMode ? 'Hugging Face ZeroGPU' : 'Local LLM Platform'}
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
              className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
            </button>
          )}
        </div>

        {/* Local server badge matching reference image */}
        {!collapsed && (
          <div className="px-3 pb-3">
            <button
              type="button"
              onClick={() => {
                setActiveSection('settings');
                setMobileNavOpen(false);
              }}
              className="flex w-full items-center gap-2 rounded-[10px] border border-[var(--border)] bg-[var(--surface)]/80 px-2.5 py-2 text-left hover:border-[var(--border-accent)] transition-colors cursor-pointer"
            >
              <span className={cn('h-2 w-2 rounded-full shrink-0', statusColor, connectionStatus === 'connected' && 'animate-infera-live-dot')} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-mono text-[11px] font-medium text-[var(--text-primary)]">
                  {apiBase === '/api' ? window.location.host + apiBase : apiBase.replace(/^https?:\/\//, '')}
                </p>
                <p className="text-[10.5px] text-[var(--text-muted)]">{statusLabel}</p>
              </div>
            </button>
          </div>
        )}

        {/* Primary CTA: New Chat */}
        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={() => {
              createConversation();
              setMobileNavOpen(false);
            }}
            title="New Chat"
            className={cn(
              'flex w-full items-center rounded-[10px] border border-indigo-400/35 [background:var(--cta-gradient)] hover:[background:var(--cta-gradient-hover)] text-white font-medium text-sm shadow-[0_0_22px_rgba(99,102,241,0.30)] transition-all cursor-pointer active:scale-[0.98]',
              collapsed ? 'h-9 justify-center' : 'h-9 justify-between px-3'
            )}
          >
            <span className="inline-flex items-center gap-2">
              <Plus className="h-4 w-4 shrink-0" />
              {!collapsed && <span>New Chat</span>}
            </span>
            {!collapsed && (
              <kbd className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] text-white/90">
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
                  'flex w-full items-center rounded-[9px] text-[13.5px] font-medium transition-all duration-[var(--dur-hover)] cursor-pointer border',
                  collapsed ? 'h-9 justify-center px-0' : 'h-9 justify-between px-2.5',
                  active
                    ? 'bg-[var(--surface-selected)]/90 text-[var(--text-primary)] border-[var(--border-accent)] shadow-[inset_2px_0_0_var(--accent)]'
                    : 'text-[var(--text-secondary)] border-transparent hover:bg-[var(--surface-hover)]/75 hover:text-[var(--text-primary)]'
                )}
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <span className={cn(active ? 'text-[var(--accent-hover)]' : 'text-[var(--text-muted)]')}>
                    {item.icon}
                  </span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </span>
                {!collapsed && item.badge && (
                  <span className="rounded-full border border-[var(--border-glow)] bg-[var(--chart-secondary-soft)] px-1.5 py-0.5 text-[9.5px] font-semibold tracking-wider text-[var(--chart-secondary)]">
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
              'flex w-full items-center rounded-[9px] text-[13.5px] font-medium transition-all duration-[var(--dur-hover)] cursor-pointer border',
              collapsed ? 'h-9 justify-center px-0' : 'h-9 gap-2.5 px-2.5',
              activeSection === 'settings'
                ? 'bg-[var(--surface-selected)]/90 text-[var(--text-primary)] border-[var(--border-accent)] shadow-[inset_2px_0_0_var(--accent)]'
                : 'text-[var(--text-secondary)] border-transparent hover:bg-[var(--surface-hover)]/75 hover:text-[var(--text-primary)]'
            )}
          >
            <span className={cn(activeSection === 'settings' ? 'text-[var(--accent-hover)]' : 'text-[var(--text-muted)]')}>
              <Settings className="h-[18px] w-[18px]" />
            </span>
            {!collapsed && <span>Settings</span>}
          </button>
        </nav>

        {/* Conversation history */}
        {!collapsed && (
          <div className="mt-4 flex min-h-0 flex-1 flex-col border-t border-[var(--border)]/80 pt-3">
            <div className="px-3 pb-2">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  Conversation History
                </span>
                <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                  {conversations.length}
                </span>
              </div>
              <SearchInput value={search} onChange={setSearch} placeholder="Search chats…" />
            </div>

            <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-3">
              {grouped.length === 0 ? (
                <div className="px-2 py-6 text-center text-xs text-[var(--text-muted)]">
                  No matching conversations.
                </div>
              ) : (
                grouped.map((group) => (
                  <div key={group.label}>
                    <p className="px-2 pb-1 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1">
                      {group.label === 'Pinned' && <Pin className="h-2.5 w-2.5" />}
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
                                'flex w-full items-center justify-between rounded-[8px] px-2 py-1.5 text-left text-[12.5px] transition-colors cursor-pointer',
                                isActive
                                  ? 'bg-[var(--surface-selected)] text-[var(--text-primary)] font-medium'
                                  : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]/75 hover:text-[var(--text-primary)]'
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
                                    downloadTextFile(
                                      `infera-${conv.id}.json`,
                                      JSON.stringify(conv, null, 2),
                                      'application/json'
                                    );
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
        <div className={cn('mt-auto border-t border-[var(--border)]/80 px-3 py-2.5 text-[11px] text-[var(--text-muted)]', collapsed && 'flex flex-col items-center gap-2 px-1')}>
          {!collapsed ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-mono text-[10.5px] text-[var(--text-secondary)]">
                  Qwen2-0.5B-Instruct
                </span>
                <span className="font-mono text-[10px]">v0.1.0</span>
              </div>
              <div className="mt-1.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShortcutsOpen(true)}
                  className="inline-flex items-center gap-1 text-[11px] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <HelpCircle className="h-3.5 w-3.5" /> Shortcuts
                </button>
                <a
                  href="https://github.com/ahilchatterjee-beep/LLM"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] hover:text-[var(--text-primary)]"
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
              className="rounded p-1.5 hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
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
          className="fixed inset-0 z-50 flex md:hidden bg-black/60 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          {content(true)}
        </div>
      )}

      {/* Rename Modal */}
      <Modal
        open={!!renameTarget}
        onClose={() => setRenameTarget(null)}
        title="Rename conversation"
        maxWidth="max-w-sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRenameTarget(null)}
              className="rounded-lg px-3 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (renameTarget) renameConversation(renameTarget.id, renameTarget.title);
                setRenameTarget(null);
              }}
              className="rounded-lg bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-white hover:bg-[var(--accent-strong)] cursor-pointer"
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

      {/* Delete Confirm */}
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
