import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const client = await vite.ssrLoadModule('/src/api/inferaClient.ts');
const params = { temperature: 0, top_p: 1, max_new_tokens: 12, seed: null };

async function generate(base) {
  const tokens = [], errors = [], results = [];
  await client.streamGenerate(base, 'What is the capital of Italy?', params,
    new AbortController().signal, {
      onToken: ev => tokens.push(ev),
      onError: msg => errors.push(msg),
      onDone: result => results.push(result),
    });
  return { tokens, errors, results };
}

test('same origin and explicit API base', () => {
  assert.equal(client.resolveApiBase('http://localhost:8000', true), '/api');
  assert.equal(client.resolveApiBase('http://localhost:8000/', false), 'http://localhost:8000');
});

for (const complete of [true, false]) {
  test(complete ? 'fragmented SSE and final text' : 'truncated SSE reports failure', async t => {
    const text = 'event: token\r\ndata: {"token_id":7,"text":"é"}\r\n\r\n' +
      (complete ? 'event: done\ndata: {"text":"!","finish_reason":"stop"}\n\n' : '');
    t.mock.method(globalThis, 'fetch', async () => new Response(new ReadableStream({
      start(controller) {
        for (const byte of new TextEncoder().encode(text)) controller.enqueue(Uint8Array.of(byte));
        controller.close();
      },
    }), { headers: { 'Content-Type': 'text/event-stream' } }));
    const { tokens, errors, results } = await generate('/api');
    assert.equal(tokens[0].token_id, 7);
    assert.equal(errors.length, complete ? 0 : 1);
    assert.equal(results.length, complete ? 1 : 0);
    if (complete) assert.equal(results[0].text, 'é!');
  });
}

const origin = process.env.INFERA_TEST_ORIGIN;
test('live server streams a real response and updates counters', { skip: !origin }, async () => {
  const base = new URL('/api', origin).href;
  const before = await (await fetch(base + '/metrics')).json();
  const { tokens, errors, results } = await generate(base);
  assert.deepEqual(errors, []);
  assert.ok(tokens.length && tokens.every(t => t.token_id >= 0));
  assert.ok(['stop', 'length'].includes(results[0].finishReason));
  const metrics = await (await fetch(base + '/metrics')).json();
  assert.ok(metrics.completed > before.completed);
  assert.ok(metrics.generated_tokens >= before.generated_tokens + tokens.length);
  console.log(results[0].text, tokens.length, results[0].finishReason);
});
