import { labels, type Trace } from '../../api/execution';

export function ExecutionTrace({ trace, compact = false }: { trace: Trace; compact?: boolean }) {
  const latest = trace.events.at(-1);
  if (!latest) return null;
  const color = latest.stage === 'error' ? 'var(--error)' : latest.stage === 'done' ? 'var(--success)' : 'var(--accent)';
  const summary = (
    <span className="inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 align-middle">
      <span className="font-mono text-[10px] uppercase tracking-wider">{trace.replay ? 'Replay' : 'Execution'}</span>
      <span style={{ color }} className="font-medium">{labels[latest.stage]}</span>
      <span className="font-mono tabular-nums">+{latest.ms.toLocaleString()} ms</span>
    </span>
  );
  const track = (
    <ol className="mt-2 space-y-1 border-l border-[var(--border-accent)] pl-3">
      {trace.events.map(event => (
        <li key={event.stage} className="relative flex flex-wrap items-baseline justify-between gap-x-2">
          <span aria-hidden className="absolute -left-[15px] top-[6px] h-[5px] w-[5px] rounded-full bg-[var(--accent)]" />
          <span>{labels[event.stage]}{event.detail && ' · ' + event.detail}</span>
          <span className="font-mono tabular-nums text-[var(--text-muted)]">+{event.ms.toLocaleString()} ms</span>
        </li>
      ))}
    </ol>
  );
  if (compact) return (
    <section aria-label="Chat execution" className="infera-glass rounded-xl p-2.5 text-[11px] text-[var(--text-secondary)]">
      {summary}{track}
      <p className="mt-2 text-[10px] text-[var(--text-muted)]">Browser timing · Core motion is simulated</p>
    </section>
  );
  return (
    <details className="mb-2 rounded-xl border border-[var(--border)] bg-[var(--code-bg)] px-3 py-2 text-xs text-[var(--text-secondary)]">
      <summary className="cursor-pointer">{summary}</summary>
      {track}
      <p className="mt-2 text-[11px] text-[var(--text-muted)]">Elapsed from Send. Browser events include network and queue time. Model internals are simulated.</p>
    </details>
  );
}
