import { spaceMode } from '../../api/space';
import { useInfera } from '../../state/store';
import { formatNumber } from '../../utils/format';

export function StatusBar() {
  const { settings, connectionStatus, serverMetrics, params, apiBase } = useInfera();
  if (!settings.showStatusBar) return null;

  const isLive = connectionStatus === 'connected';
  return (
    <footer className="hidden sm:flex h-[28px] shrink-0 items-center justify-between gap-4 border-t border-[var(--border)] bg-[var(--sidebar-glass)] backdrop-blur-md px-4 text-[10.5px] font-mono text-[var(--text-muted)] tabular-nums relative z-20">
      <div className="flex items-center gap-3 min-w-0 truncate">
        <span className="inline-flex items-center gap-1.5 text-[var(--accent-hover)]">
          <span
            className={
              isLive
                ? 'h-1.5 w-1.5 rounded-full bg-[var(--success)] shadow-[0_0_6px_var(--success)]'
                : 'h-1.5 w-1.5 rounded-full bg-[var(--info)]'
            }
          />
          {isLive
            ? `LINK // ${apiBase === '/api' ? window.location.origin + apiBase : apiBase}`
            : spaceMode
            ? 'WAITING FOR ZEROGPU'
            : 'OFFLINE // REPLAY TRACE READY'}
        </span>
        <span className="text-[var(--border-strong)]">|</span>
        <span>preset:{params.preset}</span>
        <span>temp:{params.temperature.toFixed(1)}</span>
        <span>top_p:{params.top_p.toFixed(2)}</span>
        <span>max:{params.max_new_tokens}</span>
        {params.seed !== null && <span>seed:{params.seed}</span>}
      </div>
      <div className="flex items-center gap-3 shrink-0">
        {isLive && serverMetrics ? (
          <>
            <span>active:{serverMetrics.active_requests}/8</span>
            <span>queue:{serverMetrics.queue_length}/64</span>
            <span>gen:{formatNumber(serverMetrics.generated_tokens)}</span>
            <span className="text-[var(--accent)]">{formatNumber(serverMetrics.tokens_per_second, 1)} tok/s avg</span>
          </>
        ) : (
          <span>{spaceMode ? 'ZeroGPU · 8 waiting slots · 60s GPU limit' : 'GET /health · GET /metrics · POST /generate (SSE)'}</span>
        )}
      </div>
    </footer>
  );
}
