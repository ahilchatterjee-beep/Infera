import { readPages } from '../lib/reader.js';

const stop = new Set('a an the what where when who which why how is are was were do does did can you tell me about please explain give of in on and for to tall old'.split(' '));

function keywords(question) {
  const topic = question.replace(/\s+(built|founded|born|discovered|invented|located|created)[?.!\s]*$/i, '');
  const words = topic.match(/[\p{L}\p{N}]+/gu) ?? [];
  return words.filter(word => !stop.has(word.toLowerCase())).slice(0, 12).join(' ');
}

function clean(text, limit) {
  if (typeof text !== 'string') return '';
  return text.replace(/<\|[\s\S]*?\|>/g, '').replace(/[\s\u0000-\u001f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, limit);
}

async function searchWeb(question, res, fullPages) {
  const params = new URLSearchParams({ q: question.trim(), num: '6' });
  const response = await fetch('https://s.hydrafetch.com/?' + params, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(10000), redirect: 'error',
  });
  if (response.status === 429) return res.status(429).json({ error: 'Free web search limit reached.' });
  if (!response.ok) throw new Error();
  const results = (await response.json())?.data?.results;
  if (!Array.isArray(results)) throw new Error();
  const sources = [];
  const seen = new Set();
  for (const result of results.slice(0, 6)) {
    const title = clean(result?.title, 180);
    const excerpt = clean(result?.description, 850);
    if (!title || (!excerpt && !fullPages) || typeof result.url !== 'string' || result.url.length > 2048) continue;
    let url;
    try { url = new URL(result.url); } catch { continue; }
    if (url.protocol !== 'https:' || url.username || url.password || url.port ||
        !url.hostname.includes('.') || /(?:\.\d+|\.local|\.localhost|\.internal)\.?$/i.test(url.hostname)) continue;
    url.hash = '';
    if (seen.has(url.href) || url.href.length > 2048) continue;
    seen.add(url.href);
    sources.push({ id: sources.length + 1, title, excerpt, url: url.href });
    if (sources.length === 3) break;
  }
  return res.status(200).json({ sources: fullPages ? await readPages(sources, question) : sources });
}

export default async function retrieve(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Use POST.' });
  }
  if (req.headers['content-type']?.split(';')[0] !== 'application/json') {
    return res.status(415).json({ error: 'Expected JSON.' });
  }
  const question = req.body?.question;
  const { mode = 'wikipedia' } = req.body ?? {};
  if (!['web', 'wikipedia'].includes(mode) || typeof question !== 'string' || question.length > 500 ||
      !(mode === 'web' ? /[\p{L}\p{N}]/u.test(question) : keywords(question))) {
    return res.status(400).json({ error: 'Enter a specific topic in 500 characters or fewer.' });
  }
  if (mode === 'web') {
    try {
      return await searchWeb(question, res, req.body.readPages === true);
    } catch {
      return res.status(503).json({ error: 'Web search unavailable. Try again later.' });
    }
  }
  const params = new URLSearchParams({
    action: 'query', generator: 'search', gsrsearch: keywords(question), gsrlimit: '3',
    prop: 'extracts', exintro: '1', explaintext: '1', exchars: '850', exlimit: '3',
    format: 'json', formatversion: '2',
  });
  try {
    const response = await fetch('https://en.wikipedia.org/w/api.php?' + params, {
      headers: { 'User-Agent': 'Infera/1.0 (https://github.com/ahilchatterjee-beep/Infera)' },
      signal: AbortSignal.timeout(6000), redirect: 'error',
    });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (data.error || !data.query) throw new Error();
    const sources = (data.query.pages ?? [])
      .sort((a, b) => a.index - b.index)
      .map(page => ({
        id: page.pageid, title: clean(page.title, 180), excerpt: clean(page.extract, 850),
      }))
      .filter(s => Number.isSafeInteger(s.id) && s.id > 0 && s.title && s.excerpt)
      .slice(0, 3);
    return res.status(200).json({ sources });
  } catch {
    return res.status(503).json({ error: 'Wikipedia search unavailable. Try again later.' });
  }
}
