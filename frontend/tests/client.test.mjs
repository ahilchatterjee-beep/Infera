import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
});
after(() => vite.close());
const { citeVisualAnswer, citationText } = await vite.ssrLoadModule('/src/api/visualCitations.ts');
const execution = await vite.ssrLoadModule('/src/api/execution.ts');
const client = await vite.ssrLoadModule('/src/api/inferaClient.ts');
const rag = await vite.ssrLoadModule('/src/api/retrieval.ts');
const { decideSearch } = await vite.ssrLoadModule('/src/api/searchDecision.ts');
const { decideTurn } = await vite.ssrLoadModule('/src/api/followUp.ts');
const limits = await vite.ssrLoadModule('/src/api/contextLimits.ts');
const params = { temperature: 0, top_p: 1, max_new_tokens: 12, seed: null };

async function generate(base, history, prompt = 'What is the capital of Italy?', options = params) {
  const tokens = [], errors = [], results = [];
  await client.streamGenerate(base, prompt, options,
    new AbortController().signal, {
      onToken: ev => tokens.push(ev),
      onError: msg => errors.push(msg),
      onDone: result => results.push(result),
    }, history);
  return { tokens, errors, results };
}

test('the legacy output default upgrades once and custom choices survive', () => {
  assert.equal(limits.savedOutputLimit(), 1024);
  assert.equal(limits.savedOutputLimit(32), 1024);
  assert.equal(limits.savedOutputLimit(32, true), 32);
  assert.equal(limits.savedOutputLimit(128), 128);
  assert.equal(limits.savedOutputLimit(4096, true), 4096);
});

test('the client requests and consumes a full 4096-token response', async t => {
  let requested;
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    requested = JSON.parse(init.body).max_new_tokens;
    const stream = 'event: token\ndata: {"token_id":7,"text":"a"}\n\n'.repeat(4096) +
      'event: done\ndata: {"text":"","finish_reason":"length"}\n\n';
    return new Response(stream, { headers: { 'Content-Type': 'text/event-stream' } });
  });
  const { results, tokens, errors } = await generate('/api', [], 'long reply',
    { ...params, max_new_tokens: limits.MAX_OUTPUT_TOKENS });
  assert.equal(requested, 4096);
  assert.deepEqual(errors, []);
  assert.equal(tokens.length, 4096);
  assert.equal(results[0].text.length, 4096);
  assert.equal(results[0].finishReason, 'length');
});

function pair(number, status = 'completed', source = 'live-browser') {
  return [
    { role: 'user', content: 'q' + number },
    { role: 'assistant', content: 'a' + number, status, stats: { source } },
  ];
}

test('only finished live pairs before the edited or regenerated prompt are included', () => {
  const messages = [...pair(1), ...pair(2, 'error'), ...pair(3, 'stopped'),
    ...pair(4, 'completed', 'replay'), ...pair(5, 'generating'), ...pair(6, 'length')];
  const first = { user: 'q1', assistant: 'a1' };
  assert.deepEqual(client.chatHistory(messages, 10), [first]);
  assert.deepEqual(client.chatHistory(messages, 0), []);
  assert.deepEqual(client.chatHistory(messages), [first, { user: 'q6', assistant: 'a6' }]);
  assert.deepEqual(client.chatHistory([]), []);
});

test('long messages and conversations reach the new limits', () => {
  const messages = pair(1);
  messages[0].content = 'a'.repeat(32768);
  assert.equal(client.chatHistory(messages)[0].user.length, 32768);
  messages[0].content += 'x';
  assert.deepEqual(client.chatHistory(messages), []);
});

test('only the newest 128 exchanges are sent and independent requests omit history', async t => {
  const turns = client.chatHistory(Array.from({ length: 130 }, (_, i) => pair(i)).flat());
  assert.equal(turns.length, 128);
  assert.equal(turns[0].user, 'q2');
  assert.equal(turns.at(-1).assistant, 'a129');
  const bodies = [];
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    bodies.push(JSON.parse(init.body));
    return new Response('event: done\ndata: {"text":"","finish_reason":"stop"}\n\n',
      { headers: { 'Content-Type': 'text/event-stream' } });
  });
  await generate('/api', turns);
  await generate('/api', []);
  await generate('/api');
  assert.deepEqual(bodies[0].history, turns);
  assert.ok(!('history' in bodies[1]) && !('history' in bodies[2]));
});

test('same origin and explicit API base', () => {
  for (const proxy of [true, false]) {
    assert.equal(client.resolveApiBase('http://localhost:8000', proxy, 'https://api.example.org'), 'https://api.example.org/api');
  }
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
test('live Qwen recalls a fact beyond the original context', { skip: !origin }, async () => {
  const messages = pair(0);
  messages[0].content = 'My dog is named Maple. Please remember her name.';
  messages[1].content = "Your dog's name is Maple.";
  for (let i = 1; i <= 20; i++) {
    const [user, assistant] = pair(i);
    user.content = `Read log entry ${i} and reply OK. ` +
      'The library has a quiet reading room with books and chairs. '.repeat(4);
    assistant.content = 'OK.';
    messages.push(user, assistant);
  }
  const { errors, results } = await generate(new URL('/api', origin).href,
    client.chatHistory(messages), "What is my dog's name? Reply with just her name.");
  assert.deepEqual(errors, []);
  assert.match(results[0].text, /Maple/i);
});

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

const space = 'https://ahilgotlost-infera.hf.space';
const base = client.resolveApiBase('', true, space);

test('ZeroGPU submits only explicit history and deduplicates grouped updates', async t => {
  const history = [{ user: 'Name?', assistant: 'Mira' }];
  const calls = [];
  const frame = (event, data) =>
    'event: ' + event + '\ndata: ' + JSON.stringify([JSON.stringify(data)]) + '\n\n';
  const tokens = [[1, 'Mi'], [2, 'ra']];
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push(url);
    assert.equal(init.credentials, 'omit');
    if (init.method === 'POST') {
      assert.deepEqual(JSON.parse(JSON.parse(init.body).data[0]), { prompt: 'Repeat', history, ...params });
      return Response.json({ event_id: 'abc' });
    }
    return new Response('event: heartbeat\ndata: null\n\n' +
      frame('generating', { tokens: tokens.slice(0, 1) }) +
      frame('generating', { tokens }) +
      frame('complete', { tokens, finish_reason: 'stop' }),
      { headers: { 'Content-Type': 'text/event-stream' } });
  });
  const reply = await generate(base, history, 'Repeat');
  const endpoint = space + '/gradio_api/call/generate';
  assert.deepEqual(calls, [endpoint, endpoint + '/abc']);
  assert.deepEqual(reply.errors, []);
  assert.deepEqual(reply.tokens.map(t => t.token_id), [1, 2]);
  assert.equal(reply.results[0].text, 'Mira');
});

test('ZeroGPU reports queue failure without replaying a trace', async t => {
  t.mock.method(globalThis, 'fetch', async (_, init) => init.method === 'POST'
    ? Response.json({event_id: 'abc'})
    : new Response('event: error\ndata: null\n\n', {headers:{'Content-Type':'text/event-stream'}}));
  const reply = await generate(base);
  assert.match(reply.errors[0], /ZeroGPU/);
  assert.deepEqual(reply.results, []);
});

test('live ZeroGPU returns token IDs and recalls history', { skip: !process.env.INFERA_TEST_SPACE }, async () => {
  const reply = await generate(base, [{user: 'My name is Mira.', assistant: 'OK'}],
    'What is my name? Answer with just the name.');
  assert.deepEqual(reply.errors, []);
  assert.match(reply.results[0].text, /Mira/i);
  assert.ok(reply.tokens.length && reply.tokens.every(t => t.token_id >= 0));
});

test('ZeroGPU quota guidance includes reset time without forwarding server details', async () => {
  const { unpackSpace } = await vite.ssrLoadModule('/src/api/space.ts');
  const [message] = unpackSpace('error', JSON.stringify({
    error: 'Exceeded quota. Try again in 14:45:09. Internal detail.'
  }), 0);
  assert.match(message, /Max Tokens/);
  assert.match(message, /14:45:09/);
  assert.doesNotMatch(message, /Internal detail/);
});

test('hosted replies reach 1024 tokens across overlapping snapshots', async t => {
  const { HOSTED_MAX_TOKENS, unpackSpace } = await vite.ssrLoadModule('/src/api/space.ts');
  assert.equal(HOSTED_MAX_TOKENS, 1024);
  const tokens = Array.from({ length: 1024 }, (_, i) => [i, 'a']);
  const snapshot = pairs => JSON.stringify([JSON.stringify({tokens: pairs, finish_reason: 'length'})]);
  let requested;
  t.mock.method(globalThis, 'fetch', async (_, init) => {
    if (init.method === 'POST') {
      requested = JSON.parse(JSON.parse(init.body).data[0]).max_new_tokens;
      return Response.json({event_id: 'long'});
    }
    return new Response('event: generating\ndata: ' + snapshot(tokens.slice(0, 513)) +
      '\n\nevent: complete\ndata: ' + snapshot(tokens) + '\n\n',
      {headers: {'Content-Type': 'text/event-stream'}});
  });
  const reply = await generate(base, [], 'Long answer', {...params, max_new_tokens: 1024});
  assert.equal(requested, 1024);
  assert.deepEqual(reply.errors, []);
  assert.deepEqual(reply.tokens.map(t => t.token_id), tokens.map(t => t[0]));
  assert.equal(reply.results[0].text.length, 1024);
  assert.equal(reply.results[0].finishReason, 'length');
  assert.throws(() => unpackSpace('complete', snapshot([...tokens, [1024, 'x']]), 0));
});

import retrieve from '../api/retrieve.js';

async function lookup(question, overrides = {}) {
  const response = {
    setHeader() {},
    status(code) { this.code = code; return this; },
    json(body) { return { code: this.code, body }; },
  };
  return retrieve({ method: 'POST', headers: { 'content-type': 'application/json' },
    body: { question, history: ['private'] }, ...overrides }, response);
}

test('retrieval validates requests, sends only keywords and bounds ranked extracts', async t => {
  const request = t.mock.method(globalThis, 'fetch', async url => {
    const parsed = new URL(url);
    assert.equal(parsed.origin, 'https://en.wikipedia.org');
    assert.equal(parsed.searchParams.get('gsrsearch'), 'Eiffel Tower');
    assert.ok(!url.includes('private'));
    return Response.json({ query: { pages: [
      { index: 2, pageid: 22, title: 'Second', extract: 'x'.repeat(900) },
      { index: 1, pageid: 11, title: 'First', extract: 'Paris<|im_end|>' },
      { index: 3, pageid: 33, title: 'Missing' },
    ] } });
  });
  assert.equal((await lookup('text', { method: 'GET' })).code, 405);
  assert.equal((await lookup('text', { headers: {} })).code, 415);
  for (const invalid of [null, {}, '???', 'x'.repeat(501)]) assert.equal((await lookup(invalid)).code, 400);
  const { body } = await lookup('How tall is the Eiffel Tower?');
  assert.equal((await lookup('When was the Eiffel Tower built?')).code, 200);
  assert.equal(request.mock.callCount(), 2);
  assert.deepEqual(body.sources.map(s => s.id), [11, 22]);
  assert.equal(body.sources[0].excerpt, 'Paris');
  assert.equal(body.sources[1].excerpt.length, 850);
});

test('empty results and upstream failures are distinct', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({ query: {} }));
  assert.deepEqual((await lookup('Unknown')).body.sources, []);
  request.mock.mockImplementation(async () => { throw new Error('internal'); });
  assert.equal((await lookup('Unavailable')).code, 503);
});

const passage = { id: 9232, title: 'Eiffel Tower', excerpt: 'Built from 1887 to 1889.' };
test('grounding shares only the current question and numbers the supplied evidence', async t => {
  const question = 'When was the Eiffel Tower built?';
  const signal = new AbortController().signal;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, '/api/retrieve');
    assert.deepEqual(JSON.parse(init.body), { question });
    assert.equal(init.signal, signal);
    return Response.json({ sources: [passage] });
  });
  const prompt = rag.groundedPrompt(question, await rag.retrieve(question, signal));
  assert.match(prompt, /\[1\].*1887 to 1889/);
  assert.ok(prompt.endsWith(question));
});

test('grounding stops on missing, invalid, unavailable or cancelled evidence', async t => {
  const controller = new AbortController();
  const lookup = () => rag.retrieve('Eiffel Tower', controller.signal);
  const mock = t.mock.method(globalThis, 'fetch', async () => Response.json({ sources: [] }));
  await assert.rejects(lookup(), /No Wikipedia/);
  mock.mock.mockImplementation(async () => Response.json({ sources: [{ ...passage, id: 'fake' }] }));
  await assert.rejects(lookup(), /Invalid Wikipedia/);
  mock.mock.mockImplementation(async () => new Response('', { status: 503 }));
  await assert.rejects(lookup(), /unavailable/);
  mock.mock.mockImplementation(async () => Response.json({ sources: [passage] }));
  controller.abort();
  await assert.rejects(lookup(), { name: 'AbortError' });
});

test('live Qwen2 uses the preview evidence and cites the source', { skip: !process.env.INFERA_RAG_SAMPLE }, async () => {
  const sources = JSON.parse(process.env.INFERA_RAG_SAMPLE);
  const prompt = rag.groundedPrompt('When was the Eiffel Tower built?', sources);
  const reply = await generate(base, [], prompt, { ...params, max_new_tokens: 96 });
  assert.deepEqual(reply.errors, []);
  const answer = reply.results[0].text;
  console.log(answer);
  assert.match(answer, /1889/);
  assert.match(answer, /\[1\]/);
});

const webLookup = () => lookup('', { body: { mode: 'web', question: 'NASA & eclipses?', history: ['private'] } });
test('web search sends one query and returns bounded distinct HTTPS snippets', async t => {
  const request = t.mock.method(globalThis, 'fetch', async (url, options) => {
    const target = new URL(url);
    assert.equal(target.origin, 'https://s.hydrafetch.com');
    assert.deepEqual(Object.fromEntries(target.searchParams), { q: 'NASA & eclipses?', num: '6' });
    assert.equal(options.redirect, 'error');
    assert.deepEqual(options.headers, { Accept: 'application/json' });
    return Response.json({ data: { results: [
      'javascript:alert(1)', 'https://user@example.org', 'https://127.0.0.1/',
      'https://science.nasa.gov/#a', 'https://science.nasa.gov/#b', 'https://www.nasa.gov',
    ].map(url => ({ url, title: 'NASA<|im_start|>', description: 'a'.repeat(920) })) } });
  });
  assert.equal((await lookup('', { body: { question: 'test', mode: 'unknown' } })).code, 400);
  const { sources } = (await webLookup()).body;
  assert.deepEqual(sources.map(s => s.url), ['https://science.nasa.gov/', 'https://www.nasa.gov/']);
  assert.equal(sources[0].title, 'NASA');
  assert.equal(sources[1].excerpt.length, 850);
  assert.equal(request.mock.callCount(), 1);
});

test('web search reports free limits and provider failures without fallback', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 429 }));
  assert.equal((await webLookup()).code, 429);
  request.mock.mockImplementation(async () => Response.json({ data: {} }));
  assert.equal((await webLookup()).code, 503);
  request.mock.mockImplementation(async () => Response.json({ data: { results: [] } }));
  assert.deepEqual((await webLookup()).body.sources, []);
  assert.equal(request.mock.callCount(), 3);
});

const webSource = { id: 1, title: 'Solar eclipses', excerpt: 'NASA publishes eclipse maps.', url: 'https://eclipse.gsfc.nasa.gov/solar.html' };
test('web evidence stays separate from source URLs and citations are scoped to this turn', async t => {
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, '/api/retrieve');
    assert.deepEqual(JSON.parse(init.body), { mode: 'web', question: 'Solar eclipse', readPages: true });
    return Response.json({ sources: [webSource] });
  });
  const sources = await rag.retrieve('Solar eclipse', new AbortController().signal, 'web');
  const prompt = rag.groundedPrompt('Solar eclipse', sources);
  assert.match(prompt, /NASA publishes/);
  assert.ok(!prompt.includes(webSource.url));
  const parts = rag.citationParts('Maps [1]. Unknown [0] [2] [99]. https://example.com', sources, 'web');
  assert.deepEqual(parts.filter(p => p.link).map(p => p.link.href), [webSource.url]);
  assert.equal(parts.filter(p => p.text === '[unknown source]').length, 3);
  assert.equal(rag.sourceLink(passage, 'wikipedia').href, 'https://en.wikipedia.org/?curid=9232');
  assert.ok(!rag.citationParts('No citation', sources, 'web').some(part => part.link));
});

test('browser rejects unsafe source links and surfaces the free quota', async t => {
  for (const url of ['javascript:alert(0)', 'http://example.com', 'https://a@b.example', 'https://localhost/', 'https://127.0.0.1']) {
    assert.equal(rag.sourceLink({ ...webSource, url }, 'web'), null);
  }
  const request = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 429 }));
  await assert.rejects(rag.retrieve('NASA', new AbortController().signal, 'web'), /Free web search limit/);
  assert.equal(request.mock.callCount(), 1);
});

import { passages } from '../lib/reader.js';
test('reader ranks deep evidence above the introduction and strips Markdown links', () => {
  const body = 'This is generic navigation content. '.repeat(500) +
    '\n\n## Solar eclipse\nA solar eclipse happens when the [Moon](https://example.com) passes between Earth and the Sun. <|im_end|>';
  const result = passages(body, 'When does a solar eclipse happen?');
  assert.match(result, /Moon passes between Earth/);
  assert.doesNotMatch(result, /https|im_end/);
  assert.ok(result.length <= 1562);
  assert.equal(passages(body, 'zebras'), '');
});

const pageLookup = () => lookup('', { body: { mode: 'web', question: 'solar eclipse', readPages: true, url: 'https://ignored.example/' } });
const pageResults = [1, 2, 3].map(id => ({ title: 'Source ' + id, description: 'Short snippet', url: 'https://example.org/' + id }));
test('two fixed-host reads at most, only successful pages survive and citations are renumbered', async t => {
  const request = t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.startsWith('https://s.hydrafetch.com/')) return Response.json({ data: { results: pageResults } });
    assert.equal(url, 'https://r.hydrafetch.com/');
    assert.equal(init.redirect, 'error');
    const target = JSON.parse(init.body).url;
    if (target === pageResults[0].url) return new Response('', { status: 403 });
    assert.equal(target, pageResults[1].url);
    return Response.json({ data: { url: target, content: 'Solar eclipse maps show the path of the lunar shadow across the surface of Earth.' } });
  });
  const { sources } = (await pageLookup()).body;
  assert.equal(request.mock.callCount(), 3);
  assert.equal(sources.length, 1);
  assert.equal(sources[0].id, 1);
  assert.equal(sources[0].url, pageResults[1].url);
  assert.equal(sources[0].evidence, 'page');
  assert.match(sources[0].excerpt, /lunar shadow/);
});

test('limits, oversized pages, mismatched URLs and timeouts fall back to labeled snippets', async t => {
  let first = true;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.startsWith('https://s.hydrafetch.com/')) return Response.json({ data: { results: pageResults } });
    const target = JSON.parse(init.body).url;
    if (first) return target.endsWith('1') ? new Response('', { status: 429 }) :
      Response.json({ data: { url: target, content: 'solar eclipse '.repeat(80000) } });
    if (target.endsWith('1')) throw new Error('timeout');
    return Response.json({ data: { url: 'https://other.example/', content: 'solar eclipse '.repeat(10) } });
  });
  for (first of [true, false]) {
    const { sources } = (await pageLookup()).body;
    assert.equal(sources.length, 3);
    assert.ok(sources.every(s => s.evidence === 'snippet' && s.excerpt === 'Short snippet'));
  }
});

test('cause questions prefer explanatory prose over menus and related headlines', () => {
  const nav = 'Suggested Searches NASA solar eclipse information and back to search page. '.repeat(5);
  const news = 'NASA solar eclipse coverage and regional viewing guides for the coming months. '.repeat(5);
  const explanation = 'Solar eclipses occur when the Moon moves between Earth and the Sun. '.repeat(5);
  const evidence = passages([nav, news, explanation].join('\n\n'), 'What causes a solar eclipse? NASA');
  assert.ok(evidence.startsWith('Solar eclipses occur when'));
  assert.doesNotMatch(evidence, /Suggested Searches/);
});

test('Chat carries long page evidence through to Qwen2 and keeps the correct citation', async t => {
  const page = { ...webSource, evidence: 'page', excerpt: 'a'.repeat(1200) + ' detailed page evidence' };
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json({ sources: [page] }));
  const load = () => rag.retrieve('Solar eclipse', new AbortController().signal, 'web');
  const sources = await load();
  const prompt = rag.groundedPrompt('Solar eclipse', sources);
  assert.match(prompt, /detailed page evidence/);
  assert.match(prompt, /"evidence":"page"/);
  assert.ok(!prompt.includes(page.url));
  assert.equal(rag.citationParts('Answer [1]', sources, 'web')[1].link.href, page.url);
  for (const invalid of [{ ...page, evidence: 'snippet' }, { ...page, excerpt: 'a'.repeat(1563) }]) {
    request.mock.mockImplementation(async () => Response.json({ sources: [invalid] }));
    await assert.rejects(load(), /Invalid Web/);
  }
  request.mock.mockImplementation(async () => Response.json({ sources: [{ ...webSource, evidence: 'snippet' }] }));
  assert.match(rag.groundedPrompt('Solar eclipse', await load()), /"evidence":"snippet"/);
});

test('Auto selects web for changing facts, dates, research and explicit requests', () => {
  for (const question of [
    'What’s the latest stable Python version?', 'Who is the CEO of Microsoft?',
    'Weather in Delhi', 'Who won the match yesterday?', 'USD to INR exchange rate',
    'Search the internet for solar eclipses', 'Explain eclipses with sources',
    'Look up the Andromeda galaxy', 'Find studies on sleep', 'What changed in 2026?',
    'Show me official documentation for FastAPI', 'Fact-check this claim',
  ]) assert.equal(decideSearch('auto', question).mode, 'web', question);
});

test('Auto avoids unnecessary searches, sensitive inputs and search opt-outs', () => {
  for (const question of [
    '', 'Hi!', 'What is 19 times 42?', 'Explain recursion', 'Tell me more',
    'Define electric current', 'Read the current file', 'Explain binary search',
    'Write a poem about today', 'Translate the latest news into French',
    'Rewrite this: search the web', 'No web search please, what is the latest news?',
    'Don’t browse the internet for current prices', 'Without searching, who won yesterday?',
    'Latest news for me@example.org', 'Check my order status today',
    'Search the web for https://example.org/private', 'Latest ' + 'x'.repeat(500),
  ]) assert.equal(decideSearch('auto', question).mode, undefined, question);
});

test('manual modes have priority and the routing decision needs no network', t => {
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected network'));
  assert.equal(decideSearch('off', 'Search online for news today').mode, undefined);
  assert.equal(decideSearch('web', 'Hello').mode, 'web');
  assert.equal(decideSearch('wikipedia', 'Latest news').mode, 'wikipedia');
  assert.equal(decideSearch('auto', 'Latest news').mode, 'web');
  assert.equal(decideSearch('auto', 'Thanks').mode, undefined);
  assert.equal(network.mock.callCount(), 0);
});

test('hosted Auto sends one question only for a web turn and preserves citations', async t => {
  const question = 'What is the latest NASA mission?';
  const request = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, '/api/retrieve');
    assert.deepEqual(JSON.parse(init.body), { question, mode: 'web', readPages: true });
    return Response.json({ sources: [{ ...webSource, evidence: 'page' }] });
  });
  const prepare = (text, preference = 'auto') => rag.prepareQuestion(
    text, new AbortController().signal, decideSearch(preference, text).mode);
  for (const text of ['Hi, how are you today?', 'Write a poem', 'Do not look it up, who won yesterday?']) {
    assert.deepEqual(await prepare(text), { prompt: text, sources: undefined });
  }
  assert.equal((await prepare(question, 'off')).prompt, question);
  assert.equal(request.mock.callCount(), 0);
  const result = await prepare(question);
  assert.match(result.prompt, /NASA publishes/);
  assert.ok(result.prompt.endsWith(question));
  assert.equal(rag.citationParts('[1]', result.sources, 'web')[1].link.href, webSource.url);
  assert.equal((await prepare('Explain that more simply')).sources, undefined);
  assert.equal(request.mock.callCount(), 1);
});

test('Auto stops on free limits and cancellation without a second search', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 429 }));
  const controller = new AbortController();
  const question = 'News headlines';
  const run = () => rag.prepareQuestion(question, controller.signal, decideSearch('auto', question).mode);
  await assert.rejects(run(), /Free web search limit/);
  controller.abort();
  await assert.rejects(run(), { name: 'AbortError' });
  assert.equal(request.mock.callCount(), 1);
});

function exchange(content, patch = {}) {
  return [{ role: 'user', content }, {
    role: 'assistant', status: 'completed', stats: { source: 'live-browser' },
    content: 'Never put this generated sentence in a search.', ...patch,
  }];
}

test('follow-ups reuse a short subject and update places across questions', () => {
  const paris = exchange('What is the weather in Paris today?', { searchMode: 'web' });
  assert.equal(decideTurn('auto', 'What about tomorrow?', paris).contextualQuery, 'weather in Paris tomorrow?');
  const london = [...paris, ...exchange('What about London?', { searchMode: 'web' })];
  assert.equal(decideTurn('auto', 'What about London?', paris).contextualQuery, 'weather in London');
  assert.equal(decideTurn('auto', 'And tomorrow?', london).contextualQuery, 'weather in London tomorrow?');
  assert.equal(decideTurn('auto', 'And tomorrow?', london, 2).contextualQuery, 'weather in Paris tomorrow?');
  assert.equal(decideTurn('auto', 'Explain it more simply', london).mode, undefined);
  assert.equal(decideTurn('auto', 'What is the latest Python release?', london).contextualQuery, undefined);
});

test('Auto can start a fresh lookup about a previously unsearched subject', () => {
  const founder = decideTurn('auto', 'Who founded it?', exchange('Tell me about Microsoft'));
  assert.equal(founder.contextualQuery, 'Who founded Microsoft?');
  const chat = exchange('Tell me about the Pixel 9');
  const answer = decideTurn('auto', 'How much does it cost?', chat);
  assert.equal(answer.mode, 'web');
  assert.match(answer.contextualQuery, /Pixel 9/);
  assert.doesNotMatch(answer.contextualQuery, /generated/);
  assert.equal(decideTurn('off', 'How much does it cost?', chat).mode, undefined);
  assert.equal(decideTurn('wikipedia', 'What is its history?', chat).mode, 'wikipedia');
  assert.equal(decideTurn('auto', 'Explain it more simply', chat).mode, undefined);
  assert.equal(decideTurn('auto', 'How much does it cost?', []).contextualQuery, undefined);
});

test('context boundaries exclude private, disabled, incomplete, old and unrelated turns', () => {
  const previous = exchange('Tell me about Saturn', { searchMode: 'web' });
  for (const barrier of [
    exchange('My email is a@b.test'), exchange('Do not search for this project'),
    exchange('Venus', { searchDisabled: true }), exchange('Mars', { status: 'error' }),
    exchange('Earth', { stats: { source: 'replay' } }), exchange('My account number is 123456789'),
    Array.from({ length: 4 }, () => exchange('Explain it again')).flat(),
  ]) assert.equal(decideTurn('auto', 'What is its latest news?', [...previous, ...barrier]).contextualQuery, undefined);
  assert.equal(decideTurn('auto', 'Without searching, explain its price', previous).mode, undefined);
  assert.equal(decideTurn('auto', 'What about my email a@b.test?', previous).mode, undefined);
  const switched = [...previous, ...exchange('Tell me about Jupiter')];
  assert.equal(decideTurn('auto', 'Sources?', switched).contextualQuery, 'Jupiter');
  assert.equal(decideTurn('auto', 'Can you give me sources for that?', switched).contextualQuery, 'Jupiter');
});

test('follow-up lookup sends only the preview query and keeps original history and citations', async t => {
  const chat = exchange('Tell me about the Pixel 9');
  const question = 'How much does it cost?';
  const { mode, contextualQuery } = decideTurn('auto', question, chat);
  assert.equal(contextualQuery, 'price of Pixel 9');
  const request = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, '/api/retrieve');
    assert.deepEqual(JSON.parse(init.body), { mode: 'web', question: contextualQuery, readPages: true });
    return Response.json({ sources: [{ ...webSource, evidence: 'page' }] });
  });
  const { prompt, sources } = await rag.prepareQuestion(question, new AbortController().signal, mode, contextualQuery);
  assert.equal(request.mock.callCount(), 1);
  assert.ok(prompt.includes(contextualQuery));
  assert.ok(prompt.endsWith(question));
  assert.deepEqual(client.chatHistory(chat), [{ user: chat[0].content, assistant: chat[1].content }]);
  assert.equal(rag.citationParts('Price [1]', sources, mode)[1].link.href, webSource.url);
});

test('follow-up explanations do not use retrieval and Wikipedia keeps its own endpoint mode', async t => {
  const chat = exchange('Explain solar eclipses', { searchMode: 'web' });
  const request = t.mock.method(globalThis, 'fetch', async (_, init) => {
    assert.equal(JSON.parse(init.body).question.includes('solar eclipses'), true);
    assert.equal(JSON.parse(init.body).mode, undefined);
    return Response.json({ sources: [passage] });
  });
  const prepare = async (text, preference) => {
    const route = decideTurn(preference, text, chat);
    return rag.prepareQuestion(text, new AbortController().signal, route.mode, route.contextualQuery);
  };
  assert.equal((await prepare('Explain it more simply', 'auto')).sources, undefined);
  assert.equal((await prepare('Sources?', 'off')).sources, undefined);
  assert.equal(request.mock.callCount(), 0);
  assert.equal((await prepare('Sources?', 'wikipedia')).sources[0].id, passage.id);
  assert.equal(request.mock.callCount(), 1);
});

test('local Chat uses its selected FastAPI origin for contextual RAG and skips search offline', async t => {
  const root = client.resolveApiBase('http://127.0.0.1:8001/', false, '');
  const history = exchange('Tell me about Microsoft');
  const question = 'Who founded it?';
  const request = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, root + '/retrieve');
    assert.deepEqual(JSON.parse(init.body), { question: 'Who founded Microsoft?', mode: 'web', readPages: true });
    return Response.json({ sources: [{ ...webSource, evidence: 'page' }] });
  });
  const prepare = preference => {
    const route = decideTurn(preference, question, history);
    return rag.prepareQuestion(question, new AbortController().signal, route.mode, route.contextualQuery, root);
  };
  assert.equal((await prepare('off')).prompt, question);
  assert.equal(request.mock.callCount(), 0);
  assert.ok((await prepare('auto')).prompt.endsWith(question));
  assert.equal(request.mock.callCount(), 1);
});

test('RotaryDial clamps across bottom deadzone without ever wrapping 0 <-> 1', async () => {
  const { computeSafeDialRatio } = await vite.ssrLoadModule('/src/components/orbital/RotaryDial.tsx');
  // Bottom-left near 0 (-135 deg) dragging past 6 o'clock (+179 deg / -179 deg) stays pinned at 0
  assert.equal(computeSafeDialRatio(-1, 20, 0.05, false), 0);
  assert.equal(computeSafeDialRatio(1, 20, 0.05, false), 0);
  // Bottom-right near 1 (+135 deg) dragging past 6 o'clock stays pinned at 1
  assert.equal(computeSafeDialRatio(-1, 20, 0.95, false), 1);
  assert.equal(computeSafeDialRatio(1, 20, 0.95, false), 1);
  // Fast jump directly from 0.04 to 0.96 in one frame clamps back to 0
  assert.equal(computeSafeDialRatio(16, 16, 0.04, false), 0);
  // Fast jump directly from 0.96 to 0.04 in one frame clamps back to 1
  assert.equal(computeSafeDialRatio(-16, 16, 0.96, false), 1);
  // Top center (12 o'clock) returns exact 0.5
  assert.equal(computeSafeDialRatio(0, -20, 0.3, false), 0.5);
  // Direct click inside center deadzone returns null (switches to vertical drag)
  assert.equal(computeSafeDialRatio(1, 1, 0.5, true), null);
});

test('execution trace separates retrieval from waiting and records only the first token transition', () => {
  let clock = 10;
  const changes = [];
  const step = execution.startExecution((trace, activity) => changes.push({ trace, activity }), () => clock++);
  for (const phase of ['web', 'evidence', 'sending', 'waiting', 'decoding', 'decoding', 'done', 'error']) step(phase);
  assert.deepEqual(changes.map(c => c.activity), ['waiting','retrieving','waiting','waiting','waiting','decoding','idle']);
  assert.equal(changes[0].trace.events.length, 1);
  assert.equal(changes.at(-1).trace.events.at(-1).ms, 7);
  assert.equal(execution.evidenceSummary([{ evidence: 'page' }], 'web'), '1 page');
  assert.equal(execution.evidenceSummary([{}, {}], 'web'), '2 snippets');
  assert.equal(execution.evidenceSummary([{}], 'wikipedia'), '1 article');
});

test('replay never claims inference and terminal events ignore late callbacks', () => {
  for (const terminal of ['stopped', 'error', 'done']) {
    let latest;
    const step = execution.startExecution(trace => { latest = trace; });
    for (const phase of ['replay','waiting','decoding',terminal,'done','web']) step(phase);
    assert.deepEqual(latest.events.map(e => e.stage), ['routing', 'replay', terminal]);
    assert.ok(latest.replay);
  }
});

const vision = await vite.ssrLoadModule('/src/api/vision.ts');

test('image picker, paste and drop use a bounded raster allowlist', () => {
  vision.validateImage({ type:'image/jpeg', size:1000 });
  for (const file of [{type:'image/svg+xml', size:1}, {type:'image/png', size:0},
    {type:'image/webp', size:8388609}]) assert.throws(() => vision.validateImage(file));
});

test('image retrieval selects a late match and keeps question and web citations', () => {
  const image = {objects:['bus 90%'], text:'noise\n'.repeat(50) + 'Destination Rome', warnings:[]};
  const selected = vision.selectVisual(image, 'Which destination?');
  assert.equal(selected.lines.length, 12);
  assert.equal(selected.lines.at(-1), 'Destination Rome');
  const prompt = vision.visualPrompt('[1] Rome\nUse only these sources.\nQuestion: Which destination?', selected);
  assert.match(prompt, /bus 90%/);
  assert.match(prompt, /\[1\] Rome/);
  assert.match(prompt, /Which destination\?$/);
  assert.doesNotMatch(prompt, /Use only these sources/);
});

test('stopping vision prevents false OCR and generation events', () => {
  const stages = [];
  const step = execution.startExecution((trace, activity) => stages.push([trace.events.at(-1).stage, activity]));
  step('vision'); step('stopped'); step('ocr'); step('decoding');
  assert.deepEqual(stages, [['routing','waiting'],['vision','retrieving'],['stopped','idle']]);
});

test('mixed search uses an explicit text topic and keeps both kinds of evidence', () => {
  assert.equal(vision.visualTopic('Ada Lovelace: describe this photo'), 'Ada Lovelace');
  assert.equal(vision.visualTopic('What is in this photo?'), undefined);
  const prompt = vision.visualPrompt('Who?', {objects:['person 88%'],lines:['sign']},
    [{title:'Sample', excerpt:'Article text',id:123}]);
  assert.match(prompt, /\[1\] Sample: Article text/);
  assert.match(prompt, /person 88%/);
  assert.match(prompt, /sign/);
  assert.match(prompt, /Question: Who\?/);
});

test('dark screenshot badges invert locally without changing a light page', () => {
  const pixels = new Uint8ClampedArray(100*50*4);
  for (let y=10;y<25;y++) pixels.fill(255, (100*y+10)*4, (100*y+42)*4);
  const ink = (100*14+23)*4;
  pixels.fill(0, ink, ink+3);
  vision.normalizeBadges(pixels,100,50);
  assert.equal(pixels[ink],255);
  assert.equal(pixels[ink-4],0);
  assert.equal(pixels[0],0);
  pixels.fill(255);
  vision.normalizeBadges(pixels,100,50);
  assert.ok(pixels.every(c => c===255));
});

test('unique OCR badge values are preserved and ambiguous ones stay available', () => {
  const q='Which plan is marked Basic?';
  const lines=['Basic plans','Team (Basic)'];
  assert.match(vision.visualPrompt(q,{objects:[],lines}), /"value":"Team"/);
  lines.push('Studio Basic');
  const prompt=vision.visualPrompt(q,{objects:[],lines});
  assert.match(prompt,/Team/);
  assert.match(prompt,/Studio/);
});

test('animal cross-check combines breed probabilities and abstains on weak evidence', () => {
  const scores = new Float32Array(1000);
  scores[151] = 0.42;
  assert.equal(vision.petVote(scores), undefined);
  scores[268] = 0.27;
  assert.equal(vision.petVote(scores), 'dog');
  scores.fill(0);
  scores[281] = 0.7;
  assert.equal(vision.petVote(scores), 'cat');
});


const portrait = {objects:['person 78%', 'tie 61%'], lines:[]};
const bio = {id:12590, title:'Grace Hopper', excerpt:'Grace Hopper was a computer scientist and Navy officer.'};
const other = {id:77, title:'Museum', excerpt:'The museum opens on Fridays.'};
const mixed = (text, sources=[other,bio], image=portrait) =>
  citeVisualAnswer(text, image, sources, 'wikipedia');

test('multimodal repairs missing, wrong, malformed, duplicate and stale numbers by exact text', () => {
  for (const marker of ['', '[1]', '[0]', '[123]', '[1, 2]', '[2][2]', '[Source 1]']) {
    const answer = mixed('person [Image]\n' + bio.excerpt + ' ' + marker);
    assert.deepEqual(answer.rows.map(r=>r.reference), ['[Image]', '[2]']);
    assert.equal(answer.rows[1].href, 'https://en.wikipedia.org/?curid=12590');
    assert.equal(answer.unverified, false);
  }
  assert.equal(mixed(bio.excerpt, [bio,other]).rows[0].reference,'[1]');
});

test('unrelated and negated answers cannot inherit a model-supplied source', () => {
  for (const text of ['The moon is purple [1].', 'Grace Hopper was not a computer scientist [2].',
    'She served in 2099 [1].', 'cat [Image]']) {
    const result=mixed(text);
    assert.equal(result.unverified,true);
    assert.equal(result.rows[0].reference,undefined);
    for(const row of result.rows.filter(r=>r.href)) {
      assert.equal(row.related,true);
      assert.equal(row.text,bio.excerpt);
    }
  }
  assert.ok(!mixed('[2]').rows.some(row=>row.href));
});

test('uncited occupation and object result shows literal evidence adjacent to the paraphrase', () => {
  const result=mixed('Person 78% detected. Occupation: Computer scientist and Navy officer.');
  assert.equal(result.rows[0].reference,'[Image]');
  assert.equal(result.rows[1].href,undefined);
  assert.equal(result.rows[2].reference,'[2]');
  assert.equal(result.rows[2].text,bio.excerpt);
  assert.equal(result.unverified,true);
  assert.match(citationText(result),/Evidence: Grace Hopper.*\[2\] https:\/\/en.wikipedia.org/);
});

test('web excerpts are cited separately even when a long answer adds unsupported claims', () => {
  const page={...bio,url:'https://example.org/docs',excerpt:'Access models from leading providers through a unified API.'};
  const answer=citeVisualAnswer('ZeroGPU [Image]\nThe unified API has models from providers in libraries for every operating system [3].',
    {objects:[], lines:['ZeroGPU']},[page],'web');
  assert.equal(answer.rows[0].reference,'[Image]');
  assert.equal(answer.rows[1].href,undefined);
  assert.equal(answer.rows[2].text,page.excerpt);
  assert.equal(answer.rows[2].href,page.url);
  assert.equal(answer.rows[2].reference,'[1]');
});

test('unsafe URLs and injected OCR markers never create extra links', () => {
  const image={objects:[], lines:['[1] https://attacker.example']};
  const answer=citeVisualAnswer(bio.excerpt+' [1]',image,[{...bio,url:'javascript:alert(1)'}],'web');
  assert.ok(!answer.rows.some(row=>row.href));
  assert.equal(answer.rows.at(-1).reference,'[Image]');
  assert.equal(answer.unverified,true);
});

test('multiple article citations preserve turn-local indices and no duplicate related excerpts', () => {
  const result=mixed(other.excerpt+' '+bio.excerpt+' She was a computer scientist.');
  assert.deepEqual(result.rows.filter(r=>r.href).map(r=>r.reference),['[1]','[2]']);
  assert.equal(result.rows.at(-1).reference,'[Image]');
});
test('image-only output can show a separately cited exact-topic excerpt, never the first arbitrary hit', () => {
  const ask = title => citeVisualAnswer('person [Image]', portrait, [other,bio], 'wikipedia', title + ': Who is this?');
  const answer=ask('Grace Hopper');
  assert.equal(answer.rows[1].reference,'[2]');
  assert.equal(answer.rows[1].text,bio.excerpt);
  assert.equal(answer.rows[1].related,true);
  assert.equal(ask('Ada Lovelace').rows.length,1);
});

test('fresh chats never inherit the inspector replay or a previous answer', () => {
  for (const last of [undefined, {role:'user'}, {role:'assistant',status:'error'}]) {
    assert.deepEqual(execution.waterfallState(last), {tokens:[],status:'Idle',replay:false});
  }
});

test('waterfall distinguishes waiting, streaming, completed and replayed tokens', () => {
  const reply = {role:'assistant',status:'sending',tokens:[]};
  assert.equal(execution.waterfallState(reply).status, 'Waiting');
  reply.status='generating';
  reply.tokens.push({token_id:42,text:'hello'});
  assert.equal(execution.waterfallState(reply).status,'Live');
  reply.status='completed';
  assert.equal(execution.waterfallState(reply).status,'Last reply');
  assert.equal(execution.waterfallState(reply).tokens[0].token_id,42);
  assert.equal(execution.waterfallState({...reply,trace:{replay:true}}).status,'Replay');
});
