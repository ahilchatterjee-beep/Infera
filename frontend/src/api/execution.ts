import type { Passage, SearchMode } from './retrieval';
import type { BackdropActivity } from '../types/infera';

export const labels = {
  classify: 'Cross-checking animal',
  vision: 'Detecting objects',
  ocr: 'Reading image text',
  visual: 'Selecting image evidence',
  routing: 'Checking route',
  web: 'Web search & reading',
  wikipedia: 'Wikipedia lookup',
  evidence: 'Evidence ready',
  sending: 'Sending prompt',
  waiting: 'Waiting for first token',
  decoding: 'Receiving tokens',
  replay: 'Recorded replay',
  done: 'Complete',
  stopped: 'Stopped',
  error: 'Failed',
};
export type Stage = keyof typeof labels;
export type TraceEvent = { stage: Stage; ms: number; detail?: string };
export type Trace = { events: TraceEvent[]; replay: boolean };

export function activityFor(stage: Stage): BackdropActivity {
  switch (stage) {
    case 'classify': case 'vision': case 'ocr': case 'visual': case 'web': case 'wikipedia': return 'retrieving';
    case 'routing': case 'sending': case 'evidence': case 'waiting': return 'waiting';
    case 'replay': return 'replay';
    case 'decoding': return 'decoding';
    case 'error': return 'error';
    default: return 'idle';
  }
}

export function evidenceSummary(sources: Passage[], mode: SearchMode) {
  const pages = sources.filter(s => s.evidence === 'page').length;
  const count = mode === 'wikipedia' ? sources.length : pages || sources.length;
  const unit = mode === 'wikipedia' ? 'article' : pages ? 'page' : 'snippet';
  return count + ' ' + unit + (count === 1 ? '' : 's');
}

// Only record transitions observed in this browser. No prompt, URL or token text.
export function startExecution(publish: (trace: Trace, activity: BackdropActivity) => void,
  now = () => performance.now()) {
  const start = now();
  const events: TraceEvent[] = [];
  let ended = false;
  let replay = false;
  function step(stage: Stage, detail?: string) {
    if (ended || events.some(e => e.stage === stage)) return;
    if (stage === 'replay') replay = true;
    ended = stage === 'done' || stage === 'stopped' || stage === 'error';
    if (replay && !ended && stage !== 'replay') return;
    const ms = Math.round(now() - start);
    events.push({ stage, ms, detail });
    publish({ events: [...events], replay }, activityFor(stage));
  }
  step('routing');
  return step;
}

// Chat owns its own stream. Never fall back to another conversation or a demo.
export function waterfallState(last: import('../types/infera').ChatMessage | undefined) {
  const reply = last?.role === 'assistant' ? last : undefined;
  const tokens = reply?.tokens ?? [];
  const replay = !!reply?.trace?.replay || reply?.stats?.source === 'replay';
  const active = ['sending','queued','prefill','generating'].includes(reply?.status ?? '');
  const status = replay ? 'Replay' : active ? (tokens.length ? 'Live' : 'Waiting')
    : tokens.length ? 'Last reply' : 'Idle';
  return {tokens, status, replay};
}
