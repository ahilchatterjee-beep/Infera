import { requestSpace, SPACE, spaceBase, unpackSpace } from './space';
import type { ChatMessage, GenerationParams, ServerMetrics, TokenEvent } from '../types/infera';
import { RECORDED_RUNS } from '../data/demoTraces';
import { HISTORY_TURNS, MESSAGE_CHARS, charLabel, inputLabel } from './contextLimits';

type Turn = { user: string; assistant: string };

// Only send complete live pairs before the prompt being submitted or replaced.
export function chatHistory(messages: ChatMessage[], end = messages.length): Turn[] {
  const turns: Turn[] = [];
  for (let i = end - 1; i > 0 && turns.length < HISTORY_TURNS; i--) {
    const reply = messages[i];
    const question = messages[i - 1];
    if (reply.role !== 'assistant' || question.role !== 'user' ||
        reply.stats?.source !== 'live-browser' ||
        (reply.status !== 'completed' && reply.status !== 'length')) continue;
    const user = question.content.trim();
    const assistant = reply.content.trim();
    if (!user || !assistant) continue;
    if (user.length > MESSAGE_CHARS || assistant.length > MESSAGE_CHARS) break;
    turns.push({ user, assistant });
  }
  return turns.reverse();
}

export const publicOrigin = import.meta.env.VITE_PUBLIC_API_ORIGIN;

export function resolveApiBase(backendUrl: string, useDevProxy: boolean, origin = publicOrigin): string {
  if (origin === SPACE) return spaceBase;
  if (origin) return origin + '/api';
  // Vite proxies this path. FastAPI serves it directly for the built UI.
  if (useDevProxy) {
    return '/api';
  }
  return backendUrl.replace(/\/+$/, '');
}

export async function checkHealth(baseUrl: string, timeoutMs = 4000): Promise<{ ok: boolean; statusText: string; latencyMs: number; raw?: unknown }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  const start = performance.now();
  try {
    const space = baseUrl === spaceBase;
    const res = await fetch(space ? baseUrl + '/info' : `${baseUrl}/health`, { signal: controller.signal });
    const latencyMs = Math.round(performance.now() - start);
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      return { ok: false, statusText: `HTTP ${res.status}`, latencyMs, raw: data };
    }
    if (space) {
      const ok = Boolean(data?.named_endpoints?.['/generate']);
      return { ok, statusText: ok ? 'ZeroGPU' : 'Space starting', latencyMs };
    }
    return { ok: data?.status === 'ok', statusText: data?.status ?? 'Invalid health response', latencyMs, raw: data };
  } catch (err) {
    return {
      ok: false,
      statusText: err instanceof Error && err.name === 'AbortError' ? 'Timeout' : 'Unreachable',
      latencyMs: Math.round(performance.now() - start),
      raw: err instanceof Error ? err.message : String(err),
    };
  } finally {
    window.clearTimeout(timer);
  }
}

export async function fetchMetrics(baseUrl: string, timeoutMs = 4000): Promise<ServerMetrics | null> {
  if (baseUrl === spaceBase) return null;
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${baseUrl}/metrics`, { signal: controller.signal });
    if (!res.ok) return null;
    const data = await res.json();
    if (typeof data?.generated_tokens !== 'number') return null;
    return data as ServerMetrics;
  } catch {
    return null;
  } finally {
    window.clearTimeout(timer);
  }
}

export interface StreamCallbacks {
  onPhase?: (phase: 'sending' | 'prefill' | 'generating') => void;
  onToken: (event: TokenEvent, accumulatedText: string, rawLine: string) => void;
  onDone: (result: {
    text: string;
    finishReason: 'stop' | 'length' | null;
    ttftMs: number | null;
    generationMs: number;
    totalLatencyMs: number;
    rawEvent: string;
  }) => void;
  onError: (message: string, technical?: string) => void;
}

/**
 * Streams real tokens from POST /generate (Server-Sent Events).
 * Handles empty text fragments during partial Unicode decoding, terminal done
 * events with optional finish_reason (older revisions may omit it), and error events.
 */
export async function streamGenerate(
  baseUrl: string,
  prompt: string,
  params: GenerationParams,
  signal: AbortSignal,
  callbacks: StreamCallbacks,
  history: Turn[] = []
): Promise<void> {
  const t0 = performance.now();
  let firstTokenAt: number | null = null;
  let lastTokenAt = t0;
  let tokenIndex = 0;
  let fullText = '';

  callbacks.onPhase?.('sending');

  const body: Record<string, unknown> = {
    prompt,
    ...(history.length ? { history } : {}),
    max_new_tokens: params.max_new_tokens,
    temperature: params.temperature,
    top_p: params.top_p,
    seed: params.seed,
  };

  const space = baseUrl === spaceBase;
  let res: Response;
  try {
    res = space ? await requestSpace(body, signal) : await fetch(`${baseUrl}/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
  } catch (err) {
    if (signal.aborted) return;
    callbacks.onError(
      space ? 'Could not reach Hugging Face. Retry when the Space is ready.' : 'Unable to reach the local inference server.',
      err instanceof Error ? err.message : String(err)
    );
    return;
  }

  if (!res.ok) {
    const payload = await res.json().catch(() => null);
    const detail = payload?.detail ? String(payload.detail) : `HTTP ${res.status} ${res.statusText}`;
    if (space) {
      callbacks.onError('ZeroGPU is busy or unavailable. Please retry shortly.', detail);
    } else if (res.status === 413) {
      callbacks.onError(`Shorten this prompt to fit ${charLabel} characters and ${inputLabel} tokens including formatting.`, detail);
    } else if (res.status === 429) {
      callbacks.onError('Waiting queue is full (default capacity: 64 requests). Retry shortly.', detail);
    } else if (res.status === 422) {
      callbacks.onError('Invalid generation parameters rejected by server validation.', detail);
    } else {
      callbacks.onError(`Server returned HTTP ${res.status}.`, detail);
    }
    return;
  }

  if (!res.body || !res.headers.get('content-type')?.includes('text/event-stream')) {
    callbacks.onError('Response stream unavailable from server.');
    return;
  }

  callbacks.onPhase?.('prefill');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const dispatchBlock = (block: string, native = !space): boolean => {
    const lines = block.split(/\r?\n/);
    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith('event:')) eventName = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
    }
    if (!dataLines.length) return false;
    const rawData = dataLines.join('\n');
    if (!native) {
      return unpackSpace(eventName, rawData, tokenIndex).some(line => dispatchBlock(line, true));
    }
    const rawBlock = `event: ${eventName}\ndata: ${rawData}`;

    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawData);
    } catch {
      throw new Error('Invalid JSON in the inference stream');
    }

    const now = performance.now();
    if (eventName === 'token') {
      if (firstTokenAt === null) {
        firstTokenAt = now;
        callbacks.onPhase?.('generating');
      }
      const text = typeof parsed.text === 'string' ? parsed.text : '';
      const tokenId = typeof parsed.token_id === 'number' ? parsed.token_id : -1;
      fullText += text;
      const ev: TokenEvent = {
        index: tokenIndex++,
        token_id: tokenId,
        text,
        timestampMs: Math.round(now - t0),
        deltaMs: Math.round(now - lastTokenAt),
        cumulativeMs: Math.round(now - t0),
      };
      lastTokenAt = now;
      callbacks.onToken(ev, fullText, rawBlock);
      return false;
    }

    if (eventName === 'done') {
      const tail = typeof parsed.text === 'string' ? parsed.text : '';
      fullText += tail;
      const reason =
        parsed.finish_reason === 'stop' || parsed.finish_reason === 'length' ? parsed.finish_reason : null;
      const total = Math.round(now - t0);
      const ttft = firstTokenAt !== null ? Math.round(firstTokenAt - t0) : null;
      callbacks.onDone({
        text: fullText,
        finishReason: reason,
        ttftMs: ttft,
        generationMs: ttft !== null ? Math.max(0, total - ttft) : total,
        totalLatencyMs: total,
        rawEvent: rawBlock,
      });
      return true;
    }

    if (eventName === 'error') {
      callbacks.onError(typeof parsed.message === 'string' ? parsed.message : 'Generation failed.', rawBlock);
      return true;
    }
    return false;
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? '';
      for (const blk of blocks) {
        if (blk.trim() && dispatchBlock(blk)) {
          return;
        }
      }
    }
    buffer += decoder.decode();
    if (buffer.trim() && dispatchBlock(buffer)) return;
    if (!signal.aborted) callbacks.onError('The stream ended before generation completed.');
  } catch (err) {
    if (!signal.aborted) {
      callbacks.onError(space ? 'ZeroGPU stream interrupted. Please retry.' : 'Connection lost while streaming tokens.', err instanceof Error ? err.message : String(err));
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

/**
 * Offline / Demo Replay generator using exact recorded events from demo/trace.json
 * (or a clearly labeled replay preview for custom prompts when the server is offline).
 */
export async function streamRecordedReplay(
  prompt: string,
  signal: AbortSignal,
  callbacks: StreamCallbacks
): Promise<void> {
  const lower = prompt.toLowerCase();
  const matched =
    RECORDED_RUNS.find((r) => lower.includes(r.prompt.toLowerCase().slice(0, 14))) ??
    (lower.includes('france') || lower.includes('paris')
      ? RECORDED_RUNS[0]
      : lower.includes('planet')
      ? RECORDED_RUNS[1]
      : lower.includes('ocean')
      ? RECORDED_RUNS[2]
      : null);

  callbacks.onPhase?.('prefill');
  const t0 = performance.now();

  if (matched) {
    let fullText = '';
    let idx = 0;
    let prevTime = 0;
    let firstTokenMs: number | null = null;

    for (const ev of matched.events) {
      const waitMs = Math.max(45, Math.min(240, Math.round((ev.timeSec - prevTime) * 650)));
      prevTime = ev.timeSec;
      await new Promise((r) => window.setTimeout(r, waitMs));
      if (signal.aborted) return;

      if (typeof ev.token_id === 'number') {
        if (firstTokenMs === null) {
          firstTokenMs = Math.round(ev.timeSec * 1000);
          callbacks.onPhase?.('generating');
        }
        fullText += ev.text;
        const payload = JSON.stringify({ token_id: ev.token_id, text: ev.text });
        const tokenEvent: TokenEvent = {
          index: idx,
          token_id: ev.token_id,
          text: ev.text,
          timestampMs: Math.round(ev.timeSec * 1000),
          deltaMs: idx === 0 ? Math.round(ev.timeSec * 1000) : Math.round(ev.timeSec * 1000 - matched.events[idx - 1].timeSec * 1000),
          cumulativeMs: Math.round(ev.timeSec * 1000),
        };
        idx++;
        callbacks.onToken(tokenEvent, fullText, `event: token\ndata: ${payload}`);
      } else {
        const totalMs = Math.round(ev.timeSec * 1000);
        callbacks.onDone({
          text: fullText,
          finishReason: 'stop',
          ttftMs: firstTokenMs,
          generationMs: firstTokenMs !== null ? Math.max(0, totalMs - firstTokenMs) : totalMs,
          totalLatencyMs: totalMs,
          rawEvent: `event: done\ndata: {"text":""}`,
        });
        return;
      }
    }
    return;
  }

  // Clearly labeled offline notice — never fabricates token IDs for unrecorded prompts.
  await new Promise((r) => window.setTimeout(r, 220));
  if (signal.aborted) return;
  callbacks.onPhase?.('generating');
  const note =
    `> **Local server offline — Replay mode active.**\n>\n` +
    `> Start the FastAPI server (\`python -m uvicorn server.app:app --host 127.0.0.1 --port 8000\`) to stream real **Qwen2-0.5B-Instruct** output for *"${prompt.slice(0, 80)}${prompt.length > 80 ? '…' : ''}"*.\n\n` +
    `You can replay verified recorded traces immediately with:\n` +
    `- *"What is the capital of France?"*\n` +
    `- *"List three planets."*\n` +
    `- *"What is the largest ocean on Earth?"*`;
  const nowTotal = Math.round(performance.now() - t0);
  callbacks.onDone({
    text: note,
    finishReason: 'stop',
    ttftMs: null,
    generationMs: nowTotal,
    totalLatencyMs: nowTotal,
    rawEvent: 'event: done\ndata: {"text":"","note":"offline-notice"}',
  });
}
