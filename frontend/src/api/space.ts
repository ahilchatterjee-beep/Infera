// Gradio's simple API streams cumulative snapshots and may skip updates.
export const HOSTED_MAX_TOKENS = 1024;
export const SPACE = 'https://ahilgotlost-infera.hf.space';
export const spaceMode = import.meta.env.VITE_PUBLIC_API_ORIGIN === SPACE;
export const spaceBase = SPACE + '/gradio_api';

export async function requestSpace(body: object, signal: AbortSignal) {
  const url = spaceBase + '/call/generate';
  const submitted = await fetch(url, {
    method: 'POST', signal, credentials: 'omit',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ data: [JSON.stringify(body)] }),
  });
  if (!submitted.ok) return submitted;
  const { event_id } = await submitted.json();
  if (typeof event_id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(event_id)) {
    throw new Error('Missing ZeroGPU event ID');
  }
  return fetch(url + '/' + event_id, { signal, credentials: 'omit' });
}

export function unpackSpace(event: string, data: string, offset: number): string[] {
  const error = (message: string) => ['event: error\ndata: ' + JSON.stringify({ message })];
  if (event === 'error') {
    const failure = JSON.parse(data);
    const reason = String(failure?.error ?? failure?.message ?? failure);
    if (/quota/i.test(reason)) {
      const retry = reason.match(/try again in [0-9:]+/i)?.[0];
      return error('ZeroGPU quota is low. Reduce Max Tokens in Parameters or wait for the quota to reset.' +
        (retry ? ' ' + retry + '.' : ''));
    }
    return error('ZeroGPU could not serve this request. Please retry when a GPU is available.');
  }
  if (event !== 'generating' && event !== 'complete') return [];
  const [payload] = JSON.parse(data);
  const snapshot = JSON.parse(payload);
  if (snapshot.error) return error(String(snapshot.error));
  const tokens = snapshot.tokens;
  if (!Array.isArray(tokens) || tokens.length < offset || tokens.length > HOSTED_MAX_TOKENS) {
    throw new Error('Invalid ZeroGPU stream');
  }
  const events = tokens.slice(offset).map(([token_id, text]) => {
    if (!Number.isInteger(token_id) || typeof text !== 'string') throw new Error('Invalid token');
    return 'event: token\ndata: ' + JSON.stringify({ token_id, text });
  });
  if (event === 'complete') {
    if (!['stop', 'length'].includes(snapshot.finish_reason)) throw new Error('Incomplete response');
    events.push('event: done\ndata: ' + JSON.stringify({ finish_reason: snapshot.finish_reason }));
  }
  return events;
}
