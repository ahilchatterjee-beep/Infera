// Only the fixed reader service receives result URLs. Never fetch a result directly.
const common = new Set('what when where who why how the are does did this that and for from with have can about tell please which was were'.split(' '));
const terms = text => new Set((text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
  .filter(word => word.length > 1 && !common.has(word))
  .map(word => word.length > 4 ? word.replace(/([^s])s$/, '$1') : word));

async function readContent(url) {
  const response = await fetch('https://r.hydrafetch.com/', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(9000),
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  if (!response.ok) {
    await response.body?.cancel();
    return null;
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '', bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 1024 * 1024) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  const data = JSON.parse(text + decoder.decode())?.data;
  if (data?.url !== url || typeof data.content !== 'string') return null;
  return data.content;
}

// Make compact passages before scoring so a match near the end can outrank the intro.
export function passages(markdown, question) {
  const query = terms(question);
  const causal = /\b(why|causes?|caused|happens?|occurs?)\b/i.test(question);
  const chunks = new Set();
  let current = '';
  for (const line of markdown.split('\n')) {
    const clean = line.replace(/!\[[^\]]{0,200}\]\([^)]{0,2048}\)/g, '')
      .replace(/\[([^\]]{1,300})\]\([^)]{0,2048}\)/g, '$1')
      .replace(/https?:\/\/\S+/g, '').replace(/<[^>]{0,250}>/g, '')
      .replace(/[<>]|^[#>*\-\s]+|[*~\x60]{2,}/g, '')
      .replace(/[\s\u0000-\u001f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim();
    if (!clean) {
      if (current.length >= 300) { chunks.add(current); current = ''; }
      continue;
    }
    if (clean.length > 250 && current.length > 100) {
      chunks.add(current);
      current = '';
    }
    for (const word of clean.split(' ')) {
      if (word.length > 160) continue;
      if (current.length + word.length >= 780) {
        chunks.add(current);
        current = '';
      }
      current += (current ? ' ' : '') + word;
    }
  }
  if (current) chunks.add(current);
  const ranked = [];
  for (const chunk of chunks) {
    if (chunk.length < 70 || /\b(suggested searches|back to search page|skip to (main )?content|accept all cookies|view all topics)\b/i.test(chunk)) continue;
    let score = 0;
    for (const word of terms(chunk)) if (query.has(word)) score++;
    if (!score || (query.size >= 3 && score < 2)) continue;
    if (chunk.length > 250 && !/[.!?。！？]/u.test(chunk)) continue;
    if (causal && /\b(because|due to|caused by|(?:occurs?|happens?) when)\b/i.test(chunk)) score += 2;
    ranked.push({ chunk, score });
  }
  return ranked.sort((a, b) => b.score - a.score).slice(0, 2).map(item => item.chunk).join('\n\n');
}

export async function readPages(sources, question) {
  const results = await Promise.allSettled(sources.slice(0, 2).map(async source => {
    const content = await readContent(source.url);
    const excerpt = content && passages(content, question);
    return excerpt ? { ...source, excerpt, evidence: 'page' } : null;
  }));
  const pages = results.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []);
  if (pages.length) return pages.map((page, index) => ({ ...page, id: index + 1 }));
  return sources.filter(source => source.excerpt).map((source, index) =>
    ({ ...source, id: index + 1, evidence: 'snippet' }));
}
