import { sourceLink, type Passage, type SearchMode } from './retrieval';
import { visualTopic, type selectVisual } from './vision';

type Image = ReturnType<typeof selectVisual>;
export type CitationLine = { text: string; reference?: string; href?: string; related?: boolean };

const normalize = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
const tokens = (s: string) => new Set(normalize(s).match(/[\p{L}\p{N}]+/gu)?.filter(
  word => (word.length >= 3 || /^\d+$/.test(word)) &&
    !/^(the|and|that|was|has|are|for|with|from|this|which|what|who|when|image|photo|detected|objects|source|article|answer)$/.test(word)));
const sentences = (s: string) => s.split(/\n+|(?<=[.!?])\s+/u).map(t => t.trim()).filter(Boolean);
const clean = (s: string) => s.replace(/\[\s*(?:image|(?:source\s*)?\d+(?:\s*[,-]\s*\d+)*)\s*\]/gi, ' ').replace(/ +([.!?,])/g, '$1').trim();
const literal = (s: string) => normalize(s).replace(/[.!?]$/, '');

// Link exact sentences only. Lexical similarity ranks quotations, never certifies a claim.
// Keep markers separate from text so OCR, model and source strings cannot create links.
export function citeVisualAnswer(raw: string, image: Image, sources: Passage[], mode: SearchMode, question = '') {
  const passages = sources.slice(0, 3).flatMap((source, i) => {
    const href = sourceLink(source, mode)?.href;
    return href ? sentences(source.excerpt).map(text => ({text, reference: '[' + (i+1) + ']', href})) : [];
  });
  const rows: CitationLine[] = [];
  const used = new Set<string>();
  const labels = image.objects.map(o => o.replace(/ \d+%$/, ''));
  const observations = [...labels, ...image.objects, ...image.lines].filter(s => s.trim());
  let unverified = false;
  const claims = sentences(clean(raw)).filter(Boolean);
  if (!claims.length) unverified = true;
  for (const text of claims) {
    const key = literal(text);
    if (!key) continue;
    const matches = passages.filter(p => literal(p.text) === key);
    if (matches.length && tokens(text).size >= 2) {
      rows.push({...matches[0], text});
      used.add(matches[0].text);
      continue;
    }
    const observationKey = key.replace(/^(?:detected objects?|image|ocr):\s*/i, '').replace(/\s+detected$/, '');
    const combined = image.objects.length && normalize(image.objects.join(' ')) === observationKey;
    if (combined || observations.some(o => literal(o) === observationKey)) {
      rows.push({text, reference: '[Image]'});
      continue;
    }
    rows.push({text});
    unverified = true;
    const words = tokens(text);
    if (words.size < 2 || used.size >= 3) continue;
    const best = passages.filter(p => p.text.length <= 360).map(p => {
      const terms = tokens(p.text);
      const score = [...words].filter(word => terms.has(word)).length;
      return {p, score};
    }).sort((a,b) => b.score-a.score)[0];
    if (best && best.score >= Math.min(3, Math.max(2, words.size / 2)) && !used.has(best.p.text)) {
      rows.push({...best.p, related: true});
      used.add(best.p.text);
    }
  }
  if (observations.length && !rows.some(row => row.reference === '[Image]')) {
    const words = tokens(raw);
    const line = image.lines.map(text => ({text, score: [...tokens(text)].filter(w => words.has(w)).length}))
      .sort((a,b) => b.score-a.score)[0];
    const matched = line?.score ? line.text : undefined;
    const observation = [image.objects.join(', '), matched ?? (!labels.length ? image.lines[0] : '')]
      .filter(Boolean).join(' · ');
    if (observation) rows.push({text: observation, reference: '[Image]', related: true});
  }
  if (!rows.some(row => row.href)) {
    unverified = true;
    // A small model can answer only the image half. In that case quote a
    // named topic's own source, never assign a citation to the model's answer.
    const topic = visualTopic(question);
    if (topic && tokens(topic).size) {
      const index = sources.findIndex(source => normalize(source.title) === normalize(topic));
      const context = passages.find(p => p.reference === '[' + (index+1) + ']' &&
        p.text.length <= 360 && tokens(p.text).size >= 3);
      if (context) rows.push({...context, related: true});
    }
  }
  return {rows, unverified};
}

export function citationText(answer: ReturnType<typeof citeVisualAnswer>) {
  return answer.rows.map(row => (row.related ? 'Evidence: ' : '') + row.text +
    (row.reference ? ' ' + row.reference : '') + (row.href ? ' ' + row.href : '')).join('\n')
    + (answer.unverified ? '\nCheck uncited claims against the sources.' : '');
}
