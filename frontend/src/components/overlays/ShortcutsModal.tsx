import { useInfera } from '../../state/store';
import { Modal } from '../ui';

const SHORTCUTS = [
  ['Ctrl + K / Cmd + K', 'Toggle global Command Palette'],
  ['Enter (Chat)', 'Send prompt message'],
  ['Shift + Enter (Chat)', 'Insert newline in composer'],
  ['Escape', 'Stop active generation or close dialog'],
  ['Ctrl + Enter (Playground)', 'Run inference in Playground'],
  ['Ctrl + /', 'Open Keyboard Shortcuts reference'],
];

export function ShortcutsModal() {
  const { shortcutsOpen, setShortcutsOpen } = useInfera();
  return (
    <Modal
      open={shortcutsOpen}
      onClose={() => setShortcutsOpen(false)}
      title="Keyboard Shortcuts"
      description="Browser-safe shortcuts across Infera workspaces."
      maxWidth="max-w-md"
    >
      <div className="space-y-2">
        {SHORTCUTS.map(([keys, desc]) => (
          <div key={keys} className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-2 last:border-b-0 text-xs">
            <span className="text-[var(--text-secondary)]">{desc}</span>
            <kbd className="shrink-0 rounded-[6px] border border-[var(--border-strong)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[10.5px] text-[var(--text-primary)]">
              {keys}
            </kbd>
          </div>
        ))}
      </div>
    </Modal>
  );
}
