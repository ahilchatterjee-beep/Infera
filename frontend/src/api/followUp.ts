import type { ChatMessage } from '../types/infera';
import { decideSearch, type SearchDecision, type SearchPreference } from './searchDecision';

const reference = /\b(?:it|its|they|them|their|he|him|his|she|her|that company|that person|that version|there|those|that one)\b/i;
const continuation = /^(?:(?:and|what about|how about|what if|compared? (?:it )?(?:to|with))\s+|(?:tomorrow|yesterday|today|now|sources?|citations?|when|where|why|how much|what changed|what's new|any updates|latest news|is that true|can you verify that|can you cite sources)\s*[?!.]*$)/i;
const transformation = /^(?:(?:can|could|would) you )?(?:please )?(?:explain (?:it|that|this|the above) (?:more|again|simply|in|like)|make (?:it|that)|summari[sz]e|simplify|reword|expand on|tell me more|go on|continue|thanks?\b|thank you)/i;
const time = /\b(?:today|tomorrow|yesterday|tonight|right now|this week|next week|last week|now)\b/i;
const sourceRequest = /^(?:(?:can|could|would) you )?(?:please )?(?:(?:give me|provide|show me|find|cite) )?(?:sources?|citations?|references?|links?)(?: for (?:this|that|it))?(?: please)?[?!.]*$|^(?:(?:can|could) you )?(?:verify|fact[- ]check|search (?:online )?for|look up) (?:that|this|it)[?!.]*$/i;
const privateWords = /\b(?:i|i'm|mine|my|our|private|confidential|personal|internal|address|phone|email|token|username|passport|account|credentials)\b|[\r\n=;{}]|\d[ -]?\d[ -]?\d[ -]?\d[ -]?\d[ -]?\d/i;

function terms(text: string) {
  return text.replace(/[’']/g, "'").replace(/\b(?:what|who|which|where|when|why|how|is|was|were|are|do|does|did|the|a|an|can|could|you|please|tell|me|explain|about|show|find|give|search|web|internet|online|look|up|cite|provide|with|sources?|references?|citations?|latest|current|currently|recent|as of|today|tomorrow|yesterday|now|and|also|any)\b('s)?/gi, ' ')
    .replace(/[^\p{L}\p{N}+#.-]+/gu, ' ').replace(/^[ .-]+|[ .-]+$/g, '').replace(/\s+/g, ' ');
}

function safeTopic(text: string) {
  if (/^(?:hi|hello|hey|ok|okay|yes|no|good morning)[.!? ]*$/i.test(text)) return '';
  const auto = decideSearch('auto', text);
  if ((!auto.mode && !auto.allowContext) || privateWords.test(text) || text.length > 200) return '';
  const topic = terms(text);
  return topic.length <= 90 && topic.split(' ').length <= 9 && /[\p{L}]/u.test(topic) ? topic : '';
}

function revisedTopic(topic: string, question: string) {
  if (/^(?:how much does it cost|what(?:'s| is) its price)(?: in [\p{L} ]+)?[?!.]*$/iu.test(question) && !/\b(?:cost|price)\b/i.test(topic)) {
    return 'price of ' + topic + (question.match(/\s+in\s+[\p{L} ]+/iu)?.[0] ?? '');
  }
  const other = question.match(/^(?:and|what about|how about)\s+(.+?)\s*[?!.]*$/i)?.[1];
  if (!other || time.test(other) || reference.test(other)) return '';
  const replacement = safeTopic(other);
  if (!replacement) return '';
  const relation = topic.match(/^(.+\s(?:of|in|for|at)\s).+$/i);
  if (/^in /i.test(replacement) && !/\bin\b/i.test(topic)) return topic + ' ' + replacement;
  if (relation && !/^(?:price|cost|battery|features?|performance|release|size|speed|population|age|history|updates?)\b/i.test(replacement)) {
    return relation[1] + replacement.replace(/^(?:in|for|at|of)\s+/i, '');
  }
  return '';
}

function recentTopic(messages: ChatMessage[], end: number) {
  let topic = '';
  let searched = false;
  // Rebuild from the active prefix only. Never inspect generated text for keywords.
  for (let i = Math.max(1, end - 7); i < end; i++) {
    const reply = messages[i], user = messages[i - 1];
    if (reply.role !== 'assistant' || user.role !== 'user') continue;
    if (reply.stats?.source !== 'live-browser' || !['completed', 'length'].includes(reply.status ?? '') ||
        !reply.content.trim() || reply.searchDisabled) {
      topic = ''; searched = false;
      continue;
    }
    const text = user.content.trim();
    if (transformation.test(text) && !/\babout\b/i.test(text)) continue;
    if (privateWords.test(text)) { topic = ''; searched = false; continue; }
    const route = decideSearch('auto', text);
    if (!route.mode && !route.allowContext) { topic = ''; searched = false; continue; }
    if (reference.test(text) || continuation.test(text) || sourceRequest.test(text)) {
      if (topic) topic = revisedTopic(topic, text) || topic;
      searched ||= !!reply.searchMode;
    } else {
      topic = safeTopic(text);
      searched = !!reply.searchMode;
    }
  }
  return { topic, searched };
}

export function decideTurn(preference: SearchPreference, input: string, messages: ChatMessage[], end = messages.length): SearchDecision {
  const question = input.trim().replaceAll('’', "'");
  const direct = decideSearch(preference, question);
  if (preference === 'off' || !question || question.length > 500) return direct;
  const auto = preference === 'auto' ? direct : decideSearch('auto', question);
  if ((!auto.mode && !auto.allowContext) || privateWords.test(question) || transformation.test(question)) return direct;
  const dependent = reference.test(question) || continuation.test(question) || sourceRequest.test(question) ||
    /^(?:what(?:'s| is) (?:the )?)?(?:latest (?:version|price|release|updates?)|price|release date|cost|sources? please|how much does it cost)\s*[?!.]*$/i.test(question);
  if (!dependent || /^(?:is|will|does) it (?:rain|snow|hot|cold|sunny|windy)\w* in /i.test(question)) return direct;
  const { topic, searched } = recentTopic(messages, end);
  if (!topic) return direct;
  const revised = sourceRequest.test(question) ? topic : revisedTopic(topic, question);
  const tail = question.replace(/^(?:and|what about|how about)\s+/i, '');
  const contextualQuery = revised || (reference.test(tail)
    ? tail.replace(reference, word => /^(?:its|their|his)$/i.test(word) ? topic + "'s" : topic)
    : topic + ' ' + tail);
  if (contextualQuery.length > 500) return direct;
  const needsSearch = direct.mode || searched || sourceRequest.test(question) || decideSearch('auto', contextualQuery).mode ||
    /\b(?:sources?|citations?|updates?|price|cost|worth|available|released?|verify|founded|launched|born|invented|population|ceo|president)\b/i.test(question);
  if (!needsSearch) return direct;
  return { mode: direct.mode ?? 'web', reason: 'Follow-up on a previous topic', contextualQuery };
}
