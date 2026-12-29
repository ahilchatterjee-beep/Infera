import type { SearchMode } from './retrieval';

export type SearchPreference = 'auto' | 'off' | SearchMode;
export interface SearchDecision {
  mode?: SearchMode;
  reason: string;
  contextualQuery?: string;
  allowContext?: boolean;
}

// Pure and per-turn. Draft previews must never transmit text or consume quota.
export function decideSearch(preference: SearchPreference, input: string): SearchDecision {
  if (preference === 'off') return { reason: 'Search off' };
  if (preference !== 'auto') return { mode: preference, reason: 'Manual selection' };

  const text = input.trim().toLowerCase().replaceAll('’', "'");
  if (!text) return { reason: 'No question yet' };
  if (text.length > 500) return { reason: 'Over the 500-character search limit' };
  if (/^(?:(?:hi|hello|hey)[,!\s]+)?how (?:are you|is it going)(?: doing)?(?: today| right now)?[?!. ]*$/.test(text)) {
    return { reason: 'Conversation' };
  }
  if (/\b(?:no need to|do not|don't|never|without|avoid)\s+(?:go(?:ing)? online|look(?:ing)? (?:this|it) up|check(?:ing)? online|us(?:e|ing) (?:any )?external (?:tools|resources))\b/.test(text)) {
    return { reason: 'Search excluded by request' };
  }
  if (/\b(?:(?:do not|don't|never|avoid|without|no|skip)\s+(?:(?:use|using)\s+)?(?:a |the |any )?(?:web |internet |online )?(?:search\w*|brows\w*|look\w* up|web|internet|online|external sources|tools)|offline only|from memory only|search off|without going online)\b/.test(text)) {
    return { reason: 'Search excluded by request' };
  }
  // Conservative hints only. These checks are not a secret detector.
  if (/@|https?:\/\/|[\x60]|\d{9,}|\b(?:sk-[a-z0-9_-]{12,}|ghp_[a-z0-9]+|password|passcode|api[ _-]?key|bearer|secret|access token|private key|credit card|my (?:address|account|email|phone|location|bank|medical|order))\b/.test(text)) {
    return { reason: 'Possible private or pasted content' };
  }
  if (/^(?:(?:can|could|would|will) you )?(?:please )?(?:translate|rephrase|rewrite|proofread|paraphrase|edit|correct|format|shorten|debug|refactor|summari[sz]e (?:this|the above|my)|write (?:me )?(?:a |an )?(?:poem|story|email|script|function|program|code|song|letter|joke))\b/.test(text) ||
      /\b(?:in (?:the )?(?:text|passage|code) (?:below|above)|based (?:only )?on (?:this|the following))\b/.test(text)) {
    return { reason: 'Working with supplied text or writing' };
  }
  if (/\b(?:search (?:the (?:web|internet)|for|online|web)|web search|use (?:the )?(?:internet|web)|check online|find online|browse (?:the )?(?:web|internet|online)|look (?:it )?up|google (?:it|for)|fact[- ]?check|verify (?:this|whether|that)|cite\b|citations? (?:for|please)|with (?:credible |reliable )?(?:sources|citations|references)|(?:find|provide|include|give me|show me) (?:the |some )?(?:links|sources|references|citations|papers|studies)|official (?:docs|documentation))\b/.test(text)) {
    return { mode: 'web', reason: 'Sources or verification requested' };
  }
  if (/\b(?:latest|newest|recent(?:ly)?|currently|as of|today|yesterday|tomorrow|tonight|right now|this (?:week|month|year|season)|last (?:night|week|month)|upcoming|news (?:about|on|from|in|headlines)|breaking news|trending|live (?:scores?|results?|updates?)|20[2-9]\d)\b/.test(text) ||
      /\bcurrent (?!flow|in a circuit|electricity|density|account|directory|file|code|conversation|chat|message|prompt|session|loop|through|in this)\w+/.test(text)) {
    return { mode: 'web', reason: 'Time-sensitive question' };
  }
  if (/\b(?:weather (?:in|for|forecast)|(?:is|will it be) (?:raining|snowing) in|(?:stock|crypto|gold|bitcoin) prices?|forecast for|exchange rate|share price|market cap|price of|how much (?:is|does)\b.*\bcost|who (?:won|leads|is (?:the )?(?:president|ceo|prime minister|governor|mayor))|(?:flight|train) status|(?:release|launch) date|opening hours)\b/.test(text)) {
    return { mode: 'web', reason: 'Information that can change' };
  }
  if (/^(?:(?:what(?:'s| is)|show me) (?:the )?)?(?:news|headlines|weather|(?:[\p{L} ]+ )?weather forecast)[?!.\s]*$/u.test(text) ||
      /\b(?:new releases?|what(?:'s| is) new (?:in|with)|who (?:runs|owns)|(?:is|are) .+ still (?:available|open|supported))\b/.test(text)) {
    return { mode: 'web', reason: 'Information that can change' };
  }
  return { reason: 'No web lookup needed', allowContext: true };
}
