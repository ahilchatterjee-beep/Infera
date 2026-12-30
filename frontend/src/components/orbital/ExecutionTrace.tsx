import { labels, type Stage, type Trace } from '../../api/execution';
import { spaceMode } from '../../api/space';
import type { ChatMessage, TokenEvent } from '../../types/infera';

const explain: Record<Stage, string> = {
  routing: 'Choose whether this question needs a lookup.',
  vision: 'The browser looks for objects in the image.',
  classify: 'A second classifier checks the animal label.',
  ocr: 'OCR reads visible English text in the browser.',
  visual: 'Rank OCR lines by question words and include detected labels.',
  wikipedia: 'Look up articles using the text query.',
  web: 'Search the web and read relevant pages.',
  evidence: 'Add the retrieved passages to the question.',
  sending: 'Send the question and selected text to Qwen2.',
  waiting: 'The server turns text into token IDs and processes the context. Waiting includes queue time.',
  decoding: 'Qwen2 predicts one token at a time. Each ID decodes to a piece of the reply.',
  done: 'The stream ended. Inspect the generated tokens below.',
  replay: 'Playing a saved example. No live inference.',
  stopped: 'Generation stopped. Only received tokens are shown.',
  error: 'The request failed. Check the message in Chat.',
};

function piece(text: string) {
  return text === '' ? '…' : text.replace(/ /g, '·').replace(/\n/g, '↵').replace(/\t/g, '⇥');
}

export function Waterfall({tokens, status, onInspect}: {
  tokens: TokenEvent[]; status: string; onInspect: () => void;
}) {
  return <section aria-label="Token waterfall" className="infera-glass shrink-0 min-w-0 rounded-xl p-2.5 text-xs">
    <div className="flex items-center justify-between gap-1">
      <strong className="font-mono uppercase tracking-wider">Waterfall</strong>
      <span className="text-[var(--accent)]">{status}</span>
    </div>
    {tokens.length ? <>
      <div className="mt-2 flex justify-between text-[10px] text-[var(--text-muted)]">
        <span>Token ID → text</span><span>{tokens.length} received</span>
      </div>
      <ol className="my-1 space-y-1 font-mono">
        {tokens.slice(-6).map(t => <li key={t.index} className="flex items-center gap-2 rounded bg-[var(--accent-soft)] px-1.5 py-1 last:border-l-2 last:border-[var(--accent)]">
          <span className="text-[var(--accent)]">{t.token_id}</span>
          <span className="min-w-0 flex-1 truncate" title={t.text}>{piece(t.text)}</span>
          <span className="text-[10px] text-[var(--text-muted)]">+{t.deltaMs} ms</span>
        </li>)}
      </ol>
      <p className="text-[10px] text-[var(--text-secondary)]">Browser arrival gaps · dots mark spaces</p>
      <button type="button" className="mt-2 w-full rounded-lg border border-[var(--border)] py-1.5 text-[var(--accent)]" onClick={onInspect}>Open Token Inspector →</button>
    </> : <p className="mt-2 text-[var(--text-secondary)]">
      {status === 'Waiting' ? 'Waiting for the first output token…' : 'Send a message to see token IDs turn into text.'}
    </p>}
  </section>;
}

export function ExecutionTrace({ trace, message, question, compact = false }: {
  trace: Trace; message: ChatMessage; question?: ChatMessage; compact?: boolean;
}) {
  const latest = trace.events.at(-1);
  if (!latest) return null;
  const finished = ['done','stopped','error'].includes(latest.stage);
  const tokens = message.tokens ?? [];
  const visual = question?.imageContext;
  const summary = <span className="inline-flex flex-wrap items-center gap-x-2">
    <span className="font-mono uppercase">{trace.replay ? 'Replay' : 'Execution'}</span>
    <strong className={latest.stage === 'error' ? 'text-[var(--error)]' : 'text-[var(--accent)]'}>{labels[latest.stage]}</strong>
    <span className="font-mono">+{latest.ms.toLocaleString()} ms</span>
  </span>;
  const track = <ol className="mt-2 space-y-1 border-l border-[var(--border-accent)] pl-3">
    {trace.events.map(event => <li key={event.stage} className="relative">
      <span className="absolute -left-[15px] top-1.5 size-1.5 rounded-full bg-[var(--accent)]" />
      <div className="flex flex-wrap justify-between gap-x-1">
        <span>{labels[event.stage]}{event.detail && ' · ' + event.detail}</span>
        <span className="font-mono text-[var(--text-muted)]">+{event.ms.toLocaleString()} ms</span>
      </div>
      {!compact && <p className="text-[var(--text-muted)]">{explain[event.stage]}</p>}
    </li>)}
  </ol>;
  if (compact) return <section aria-label="Chat execution" className="infera-glass shrink-0 rounded-xl p-2.5 text-[11px] text-[var(--text-secondary)]">
    {summary}{track}
    <p className="mt-2">Browser timing · Core motion is simulated</p>
  </section>;
  return <section aria-label="How this reply works" className="mb-2 min-w-0 rounded-xl border border-[var(--border)] bg-[var(--code-bg)] px-3 py-2 text-xs text-[var(--text-secondary)]">
    <details>
      <summary className="cursor-pointer">{summary} · Show steps</summary>
      {track}
      {visual && <div className="mt-2 break-words">
        <strong>Selected image evidence</strong>
        <p>{visual.objects.join(', ') || 'No object labels'}</p>
        {visual.lines.map((line,i) => <p key={i}>{line}</p>)}
      </div>}
      {message.sources?.map((s,i) => <p key={i}>[{i+1}] {s.title}</p>)}
      <p className="mt-2">Timings are measured in the browser. Model steps are explanations, not internal telemetry.
        {spaceMode && ' ZeroGPU can deliver several tokens together.'}</p>
    </details>
    {!finished && <p role="status" className="mt-1">{explain[latest.stage]}</p>}
    {finished && !trace.replay && <p className="mt-1">
      {trace.events.map(e => labels[e.stage]).join(' → ')}
    </p>}
    {!!tokens.length && <div className="mt-2 flex flex-wrap items-center gap-1 font-mono">
      <span>{tokens.length} tokens · ID → text</span>
      {tokens.slice(-5).map(t => <span key={t.index} className="max-w-full truncate rounded bg-[var(--accent-soft)] px-1.5 py-1 last:text-[var(--accent)]" title={t.text}>{t.token_id} {piece(t.text)}</span>)}
    </div>}
  </section>;
}
