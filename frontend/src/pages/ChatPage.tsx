import { spaceMode } from '../api/space';
import { citationParts, prepareQuestion, SearchError, sourceLink, type SearchMode, type Passage } from '../api/retrieval';
import type { SearchPreference } from '../api/searchDecision';
import { decideTurn } from '../api/followUp';
import { useEffect, useMemo, useRef, useState } from 'react';
import { INPUT_TOKENS, MESSAGE_CHARS, charLabel, inputLabel } from '../api/contextLimits';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Braces,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Lightbulb,
  Pencil,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { chatHistory, publicOrigin, streamGenerate, streamRecordedReplay } from '../api/inferaClient';
import { STARTER_PROMPTS } from '../data/demoTraces';
import { useInfera } from '../state/store';
import type { ChatMessage, ResponseStats, TokenEvent } from '../types/infera';
import { cn } from '../utils/cn';
import { estimateTokens, formatDurationMs, formatNumber, formatTimeShort, makeId } from '../utils/format';
import { Badge, Button, CodeBlock, DataSourceBadge, InferaLogo, useToast } from '../components/ui';

const STARTER_ICONS = [
  <Lightbulb key="l" className="h-4 w-4 text-[var(--chart-secondary)]" />,
  <Code2 key="c" className="h-4 w-4 text-[var(--accent-hover)]" />,
  <Sparkles key="s" className="h-4 w-4 text-[var(--accent-violet)]" />,
  <Braces key="b" className="h-4 w-4 text-[var(--info)]" />,
];

function ResponseStatsBar({
  stats,
  tokens,
  onInspectTokens,
  prevStats,
  defaultExpanded = false,
}: {
  stats: ResponseStats;
  tokens?: TokenEvent[];
  onInspectTokens: () => void;
  prevStats?: ResponseStats;
  defaultExpanded?: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const { pushToast } = useToast();

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(stats, null, 2));
      pushToast('Statistics copied as JSON', 'success');
    } catch {
      pushToast('Copy failed', 'error');
    }
  };

  return (
    <div className="mt-3 rounded-[10px] border border-[var(--border)] bg-[var(--surface)]/70">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11.5px] font-mono tabular-nums text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{stats.generatedTokens} tokens</span>
          {stats.throughputTokS !== null && (
            <span className="text-[var(--chart-secondary)]">{stats.throughputTokS.toFixed(1)} tok/s</span>
          )}
          <span>{stats.ttftMs !== null ? `${stats.ttftMs} ms TTFT` : 'TTFT —'}</span>
          <span>{formatDurationMs(stats.totalLatencyMs)}</span>
          {stats.finishReason && (
            <span className="rounded bg-[var(--surface-selected)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
              finish:{stats.finishReason}
            </span>
          )}
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-sans text-[var(--text-muted)]">
          Details {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-[var(--border)] px-3 py-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DataSourceBadge mode={stats.source === 'live-browser' ? 'live' : 'replay'} />
            <span className="text-[11px] text-[var(--text-muted)]">{stats.timingNote}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5 text-[11.5px]">
            {[
              ['Input tokens', stats.inputTokens !== null ? String(stats.inputTokens) : 'Unavailable'],
              ['Generated tokens', String(stats.generatedTokens)],
              ['Total tokens', stats.totalTokens !== null ? String(stats.totalTokens) : 'Unavailable'],
              ['TTFT', stats.ttftMs !== null ? `${stats.ttftMs} ms` : 'Unavailable'],
              ['Generation time', formatDurationMs(stats.generationMs)],
              ['Total latency', formatDurationMs(stats.totalLatencyMs)],
              ['Throughput', stats.throughputTokS !== null ? `${stats.throughputTokS.toFixed(2)} tok/s` : '—'],
              ['Finish reason', stats.finishReason ?? '—'],
              ['Model', stats.model],
              ['Device', stats.device],
              ['Precision', stats.precision],
              ['Temp / Top-P / Seed', `${stats.temperature} / ${stats.topP} / ${stats.seed ?? 'null'}`],
            ].map(([label, val]) => (
              <div key={label} className="rounded-[7px] border border-[var(--border)] bg-[var(--surface-elevated)]/60 px-2.5 py-1.5">
                <p className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">{label}</p>
                <p className="mt-0.5 truncate font-mono tabular-nums text-[var(--text-primary)]">{val}</p>
              </div>
            ))}
          </div>

          {prevStats && stats.throughputTokS !== null && prevStats.throughputTokS !== null && (
            <div className="rounded-[8px] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-3 py-2 text-[11.5px] font-mono tabular-nums text-[var(--text-secondary)]">
              vs previous response:{' '}
              <span className="text-[var(--text-primary)]">
                {stats.throughputTokS >= prevStats.throughputTokS ? '+' : ''}
                {(stats.throughputTokS - prevStats.throughputTokS).toFixed(1)} tok/s
              </span>
              {stats.ttftMs !== null && prevStats.ttftMs !== null && (
                <span> · TTFT {stats.ttftMs - prevStats.ttftMs >= 0 ? '+' : ''}{stats.ttftMs - prevStats.ttftMs} ms</span>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="xs" leftIcon={<Copy className="h-3 w-3" />} onClick={copyJson}>
              Copy JSON
            </Button>
            {tokens && tokens.length > 0 && (
              <Button variant="tertiary" size="xs" leftIcon={<Braces className="h-3 w-3" />} onClick={onInspectTokens}>
                Open in Token Inspector
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function SourcedAnswer({ content, sources, mode, streaming }: {
  content: string; sources: Passage[]; mode: SearchMode; streaming: boolean;
}) {
  const parts = citationParts(content, sources, mode);
  return (
    <div className="whitespace-pre-wrap break-words text-sm leading-relaxed">
      {parts.map((part, i) => part.link ? (
        <a key={i} className="font-medium underline text-[var(--accent)]" title={part.link.hostname}
          href={part.link.href} target="_blank" rel="noopener noreferrer">{part.text}</a>
      ) : part.text)}
      {!streaming && !parts.some(p => p.link) && (
        <p className="mt-2 text-xs text-[var(--text-muted)]">No valid inline citations. Check the retrieved sources below.</p>
      )}
    </div>
  );
}

function MessageMarkdown({ content }: { content: string }) {
  return (
    <div className="infera-prose">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          code({ className, children, ...props }) {
            const match = /language-(\w+)/.exec(className || '');
            const text = String(children).replace(/\n$/, '');
            if (match || text.includes('\n')) {
              return <CodeBlock code={text} language={match ? match[1] : 'text'} />;
            }
            return (
              <code className={className} {...props}>
                {children}
              </code>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

export function ChatPage() {
  const {
    activeConversation,
    activeConversationId,
    createConversation,
    appendMessage,
    updateMessage,
    truncateFromMessage,
    setConversationDraft,
    params,
    settings,
    updateSettings,
    connectionStatus,
    serverMetrics,
    apiBase,
    recheckConnection,
    setConfigDrawerOpen,
    setActiveSection,
    setInspectedTokens,
    setBackdropActivity,
  } = useInfera();
  const { pushToast } = useToast();

  const [input, setInput] = useState(activeConversation?.draft ?? '');
  const searchAvailable = spaceMode || !publicOrigin;
  const preference = searchAvailable ? settings.searchPreference : 'off';
  const preview = useMemo(() => decideTurn(preference, input, activeConversation?.messages ?? []),
    [preference, input, activeConversation?.messages]);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [showTechErrorId, setShowTechErrorId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const autoScrollRef = useRef(true);

  useEffect(() => {
    setInput(activeConversation?.draft ?? '');
  }, [activeConversationId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(180, Math.max(44, el.scrollHeight))}px`;
  }, [input]);

  const messages = activeConversation?.messages ?? [];

  useEffect(() => {
    if (autoScrollRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, streamingMsgId, messages[messages.length - 1]?.content]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && abortRef.current) {
        stopGeneration();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    autoScrollRef.current = distance < 80;
    setShowScrollBottom(distance > 180);
  };

  const scrollToBottom = () => {
    if (!scrollRef.current) return;
    autoScrollRef.current = true;
    scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  };

  const estimatedInputTokens = estimateTokens(input);
  const nearCharLimit = input.length > MESSAGE_CHARS * 0.9;
  const overCharLimit = input.length > MESSAGE_CHARS;
  const nearTokenLimit = estimatedInputTokens > INPUT_TOKENS * 0.9;
  const historyEstimate = useMemo(() => chatHistory(activeConversation?.messages ?? [])
    .reduce((total, turn) => total + estimateTokens(turn.user) + estimateTokens(turn.assistant), 0),
    [activeConversation?.messages]);
  const contextEstimate = estimatedInputTokens + historyEstimate;

  const stopGeneration = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (streamingMsgId && activeConversationId) {
      updateMessage(activeConversationId, streamingMsgId, { status: 'stopped' });
      pushToast('Generation stopped', 'info', 'Partial output preserved.');
    }
    setStreamingMsgId(null);
    setBackdropActivity('idle');
  };

  const runPrompt = async (promptText: string, replaceAt?: number) => {
    const trimmed = promptText.trim();
    if (!trimmed || trimmed.length > MESSAGE_CHARS || streamingMsgId) return;
    // Edits, starter prompts and retries may differ from the current draft.
    const decision = decideTurn(preference, trimmed, messages, replaceAt);

    const convId = activeConversationId || createConversation();
    const history = chatHistory(messages, replaceAt);
    if (replaceAt !== undefined) {
      truncateFromMessage(convId, messages[replaceAt].id);
    } else {
      setInput('');
      setConversationDraft(convId, '');
    }

    const userMsg: ChatMessage = {
      id: makeId('msg'),
      role: 'user',
      content: trimmed,
      createdAt: new Date().toISOString(),
    };
    const asstId = makeId('msg');
    const asstMsg: ChatMessage = {
      id: asstId,
      role: 'assistant',
      searchMode: decision.mode,
      searchDisabled: preference === 'off',
      contextualQuery: decision.contextualQuery,
      autoSearchReason: preference === 'auto' ? decision.reason : undefined,
      content: '',
      createdAt: new Date().toISOString(),
      status: 'sending',
      tokens: [],
      rawSse: [],
      params: { ...params },
    };

    appendMessage(convId, userMsg);
    appendMessage(convId, asstMsg);
    setStreamingMsgId(asstId);
    setBackdropActivity('prefill');
    autoScrollRef.current = true;

    const controller = new AbortController();
    abortRef.current = controller;

    const collectedTokens: TokenEvent[] = [];
    const collectedSse: string[] = [];
    const isLive = spaceMode || connectionStatus === 'connected' || await recheckConnection();
    if (controller.signal.aborted) return;

    const callbacks = {
      onPhase: (phase: 'sending' | 'prefill' | 'generating') => {
        updateMessage(convId, asstId, { status: phase });
        setBackdropActivity(phase === 'generating' ? 'decoding' : 'prefill');
      },
      onToken: (ev: TokenEvent, fullText: string, rawLine: string) => {
        collectedTokens.push(ev);
        collectedSse.push(rawLine);
        updateMessage(convId, asstId, {
          content: fullText,
          status: 'generating',
          tokens: [...collectedTokens],
          rawSse: [...collectedSse],
        });
      },
      onDone: (result: {
        text: string;
        finishReason: 'stop' | 'length' | null;
        ttftMs: number | null;
        generationMs: number;
        totalLatencyMs: number;
        rawEvent: string;
      }) => {
        collectedSse.push(result.rawEvent);
        const genCount = collectedTokens.length;
        const tokS = result.generationMs > 0 && genCount > 0 ? genCount / (result.generationMs / 1000) : null;
        const stats: ResponseStats = {
          inputTokens: null,
          generatedTokens: genCount,
          totalTokens: null,
          ttftMs: result.ttftMs,
          generationMs: result.generationMs,
          totalLatencyMs: result.totalLatencyMs,
          throughputTokS: tokS,
          finishReason: result.finishReason,
          model: 'Qwen2-0.5B-Instruct',
          device: isLive ? serverMetrics?.device?.toUpperCase() ?? (spaceMode ? 'ZeroGPU' : 'Local Server') : 'Replay (demo/trace.json)',
          precision: isLive ? serverMetrics?.precision?.toUpperCase() ?? (spaceMode ? 'FP16' : 'Server default') : 'FP32 trace',
          temperature: params.temperature,
          topP: params.top_p,
          seed: params.seed,
          source: isLive ? 'live-browser' : 'replay',
          timingNote: spaceMode ? 'Browser timings include GPU queueing and grouped updates.' : isLive
            ? 'Browser-measured SSE arrival timings (includes HTTP & queueing latency).'
            : 'Replayed from verbatim repository trace demo/trace.json.',
        };
        updateMessage(convId, asstId, {
          content: result.text,
          status: result.finishReason === 'length' ? 'length' : 'completed',
          tokens: [...collectedTokens],
          rawSse: [...collectedSse],
          stats,
        });
        if (collectedTokens.length > 0) {
          setInspectedTokens({
            label: trimmed,
            source: isLive ? 'live' : 'replay',
            tokens: [...collectedTokens],
          });
        }
        abortRef.current = null;
        setStreamingMsgId(null);
        setBackdropActivity('idle');
      },
      onError: (msg: string, technical?: string) => {
        updateMessage(convId, asstId, {
          status: 'error',
          errorMessage: msg,
          technicalError: technical,
        });
        abortRef.current = null;
        setStreamingMsgId(null);
        setBackdropActivity('error');
        window.setTimeout(() => setBackdropActivity('idle'), 2400);
        pushToast('Generation error', 'error', msg);
      },
    };

    if (isLive) {
      let prepared;
      try {
        prepared = await prepareQuestion(trimmed, controller.signal, decision.mode, decision.contextualQuery,
          spaceMode ? '/api' : apiBase);
      } catch (error) {
        if (!controller.signal.aborted) callbacks.onError(
          error instanceof SearchError ? error.message : 'Search failed. Please retry.');
        return;
      }
      if (controller.signal.aborted) return;
      if (prepared.sources) updateMessage(convId, asstId, { sources: prepared.sources });
      await streamGenerate(apiBase, prepared.prompt, params, controller.signal, callbacks, history);
    } else {
      updateMessage(convId, asstId, { searchMode: undefined, contextualQuery: undefined, autoSearchReason: undefined });
      await streamRecordedReplay(trimmed, controller.signal, callbacks);
    }
  };

  const handleRegenerate = (asstMsgIndex: number) => {
    const prevUser = [...messages.slice(0, asstMsgIndex)].reverse().find((m) => m.role === 'user');
    if (!prevUser) return;
    void runPrompt(prevUser.content, messages.indexOf(prevUser));
  };

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      pushToast('Copied to clipboard', 'success');
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      pushToast('Copy failed', 'error');
    }
  };

  const maxWidthClass =
    settings.chatMaxWidth === 'narrow'
      ? 'max-w-[720px]'
      : settings.chatMaxWidth === 'wide'
      ? 'max-w-[960px]'
      : 'max-w-[820px]';

  const assistantStatsList = messages.filter((m) => m.role === 'assistant' && m.stats).map((m) => m.stats!);

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      {/* Offline / Disconnected Banner */}
      {connectionStatus === 'disconnected' && (
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--info-soft)]/80 px-4 py-2 text-xs text-[var(--text-primary)] backdrop-blur-md">
          <span className="inline-flex items-center gap-2">
            <WifiOff className="h-3.5 w-3.5 text-[var(--info)] shrink-0" />
            <span>
              {spaceMode ? 'ZeroGPU may be waking up. Retry in a moment.' : <>Cannot reach <code className="font-mono">{apiBase}</code> — Replay mode active using verified{' '}
              <code className="font-mono">demo/trace.json</code>.</>}
            </span>
          </span>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="xs" leftIcon={<RefreshCw className="h-3 w-3" />} onClick={() => void recheckConnection()}>
              Retry
            </Button>
            <Button variant="ghost" size="xs" onClick={() => setActiveSection('settings')}>
              Connection Settings
            </Button>
          </div>
        </div>
      )}

      {/* Message Scroll Area */}
      <div ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto px-4 md:px-6">
        <div className={cn('mx-auto w-full py-6 md:py-10', maxWidthClass)}>
          {messages.length === 0 ? (
            /* Empty conversation welcome screen */
            <div className="flex flex-col items-center justify-center py-6 md:py-14 text-center animate-infera-enter">
              <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-[18px] border border-[var(--border-accent)] bg-[var(--surface-glass)] backdrop-blur-md shadow-[var(--glow-indigo)]">
                <InferaLogo size={40} glow />
              </div>
              <h1 className="text-[28px] md:text-[32px] font-semibold tracking-tight text-[var(--text-primary)]">
                What would you like to explore?
              </h1>
              <p className="mt-2.5 max-w-lg text-[14.5px] leading-relaxed text-[var(--text-secondary)]">
                Ask a question, experiment with generation settings, or explore how language model inference works.
              </p>

              <div className="mt-8 grid w-full grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                {STARTER_PROMPTS.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setInput(item.prompt);
                      textareaRef.current?.focus();
                    }}
                    className="group infera-glass rounded-[12px] p-4 transition-all duration-[var(--dur-hover)] hover:border-[var(--border-accent)] hover:bg-[var(--surface-elevated-glass)] cursor-pointer text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                        {STARTER_ICONS[idx]}
                        {item.category}
                      </span>
                      <ArrowUp className="h-3.5 w-3.5 rotate-45 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent-hover)]" />
                    </div>
                    <p className="mt-2 text-[13px] leading-relaxed text-[var(--text-secondary)]">
                      “{item.prompt}”
                    </p>
                  </button>
                ))}
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                <DataSourceBadge mode={connectionStatus === 'connected' ? 'live' : 'replay'} />
                <span>Try a verified trace:</span>
                {['What is the capital of France?', 'List three planets.'].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void runPrompt(q)}
                    className="rounded-full border border-[var(--border)] bg-[var(--surface)]/80 px-2.5 py-0.5 text-[11.5px] text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* Active Conversation Thread */
            <div className="space-y-6 pb-8">
              {messages.map((msg, idx) => {
                if (msg.role === 'user') {
                  const isEditing = editingMsgId === msg.id;
                  const editQuery = isEditing && decideTurn(preference, editText, messages, idx).contextualQuery;
                  return (
                    <div key={msg.id} className="group flex flex-col items-end animate-infera-enter">
                      {isEditing ? (
                        <div className="w-full max-w-[85%] rounded-[14px] border border-[var(--border-accent)] bg-[var(--surface-elevated-glass)] p-3 space-y-2">
                          <textarea
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            rows={3}
                            className="w-full rounded-[8px] border border-[var(--border)] bg-[var(--surface)] p-2 text-sm text-[var(--text-primary)]"
                          />
                          {editQuery && <p className="break-words text-xs text-[var(--text-secondary)]">Follow-up query · {editQuery}</p>}
                          <div className="flex justify-end gap-2">
                            <Button variant="ghost" size="xs" onClick={() => setEditingMsgId(null)}>Cancel</Button>
                            <Button
                              variant="primary"
                              size="xs"
                              onClick={() => {
                                setEditingMsgId(null);
                                void runPrompt(editText, idx);
                              }}
                            >
                              Save & Submit
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="max-w-[82%] sm:max-w-[75%] rounded-[16px] rounded-tr-[4px] border border-[var(--border-strong)]/70 bg-[var(--surface-elevated-glass)] backdrop-blur-md px-4 py-3 text-[15px] leading-relaxed text-[var(--text-primary)] shadow-[var(--shadow-panel)]">
                            <p className="whitespace-pre-wrap">{msg.content}</p>
                          </div>
                          <div className="mt-1 flex items-center gap-1.5 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            {settings.showTimestamps && (
                              <span className="text-[10.5px] font-mono text-[var(--text-muted)] mr-1">
                                {formatTimeShort(msg.createdAt)}
                              </span>
                            )}
                            <button
                              type="button"
                              aria-label="Edit prompt"
                              onClick={() => {
                                setEditingMsgId(msg.id);
                                setEditText(msg.content);
                              }}
                              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label="Copy prompt"
                              onClick={() => void copyText(msg.id, msg.content)}
                              className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              {copiedId === msg.id ? <Check className="h-3.5 w-3.5 text-[var(--success)]" /> : <Copy className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                }

                // Assistant message
                const isStreaming = msg.status === 'sending' || msg.status === 'prefill' || msg.status === 'generating' || msg.status === 'queued';
                const statsIdx = msg.stats ? assistantStatsList.indexOf(msg.stats) : -1;
                const prevStats = statsIdx > 0 ? assistantStatsList[statsIdx - 1] : undefined;

                return (
                  <div key={msg.id} className="group flex items-start gap-3 animate-infera-enter">
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] border border-[var(--border-accent)] bg-[var(--surface-glass)] backdrop-blur-md">
                      <InferaLogo size={20} glow={isStreaming} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="mb-1.5 flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-semibold text-[var(--text-primary)]">Infera</span>
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">Qwen2-0.5B-Instruct</span>
                        {msg.autoSearchReason && (
                          <span className="text-[11px] text-[var(--text-secondary)]" title={msg.autoSearchReason}>
                            Auto · {msg.searchMode === 'web' ? 'Web search' : 'No search'}
                          </span>
                        )}
                        {msg.status === 'sending' && <Badge tone="info">{msg.searchMode && !msg.sources ? (msg.searchMode === 'web' ? 'Searching and reading pages…' : 'Searching Wikipedia…') : 'Sending request…'}</Badge>}
                        {msg.status === 'queued' && <Badge tone="warning">Waiting in queue…</Badge>}
                        {msg.status === 'prefill' && <Badge tone="accent">Processing prompt…</Badge>}
                        {msg.status === 'generating' && <Badge tone="teal" dot pulse>Generating</Badge>}
                        {msg.status === 'stopped' && <Badge tone="warning">Stopped by user</Badge>}
                        {msg.status === 'length' && <Badge tone="warning">Max token limit reached</Badge>}
                        {settings.showTimestamps && (
                          <span className="ml-auto font-mono text-[10.5px] text-[var(--text-muted)]">
                            {formatTimeShort(msg.createdAt)}
                          </span>
                        )}
                      </div>

                      {msg.status === 'error' ? (
                        <div className="rounded-[12px] border border-[rgba(248,113,113,0.35)] bg-[var(--error-soft)] p-3.5 text-sm space-y-2">
                          <div className="flex items-center gap-2 font-medium text-[var(--error)]">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            <span>{msg.errorMessage ?? 'Generation failed'}</span>
                          </div>
                          {msg.technicalError && (
                            <div>
                              <button
                                type="button"
                                onClick={() => setShowTechErrorId(showTechErrorId === msg.id ? null : msg.id)}
                                className="text-xs text-[var(--text-secondary)] underline cursor-pointer"
                              >
                                {showTechErrorId === msg.id ? 'Hide' : 'Show'} technical details
                              </button>
                              {showTechErrorId === msg.id && (
                                <pre className="mt-2 overflow-x-auto rounded bg-black/30 p-2 font-mono text-[11px] text-[var(--text-secondary)]">
                                  {msg.technicalError}
                                </pre>
                              )}
                            </div>
                          )}
                          <Button variant="secondary" size="xs" leftIcon={<RotateCcw className="h-3 w-3" />} onClick={() => handleRegenerate(idx)}>
                            Retry
                          </Button>
                        </div>
                      ) : (
                        <div className="rounded-[14px] border border-[var(--border)] bg-[var(--surface-glass)] backdrop-blur-md px-4 py-3.5 shadow-[var(--shadow-panel)]">
                          {msg.content ? (
                            <div className="relative">
                              {msg.sources?.length ? (
                                <SourcedAnswer content={msg.content} sources={msg.sources}
                                  mode={msg.searchMode ?? 'wikipedia'} streaming={isStreaming} />
                              ) : <MessageMarkdown content={msg.content} />}
                              {isStreaming && (
                                <span
                                  aria-hidden="true"
                                  className="ml-1 inline-block h-4 w-2 rounded-[2px] bg-[var(--accent)] align-middle animate-infera-cursor"
                                />
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 py-1 text-xs text-[var(--text-muted)]">
                              <span className="h-2 w-2 rounded-full bg-[var(--accent)] animate-infera-cursor" />
                              <span>{msg.status === 'stopped' ? 'Stopped' : msg.searchMode && !msg.sources ? 'Finding relevant passages…' : msg.status === 'prefill' ? 'Prefilling prompt KV cache…' : 'Waiting for first token…'}</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Response Stats */}
                      {settings.showResponseStats && msg.stats && (
                        <ResponseStatsBar
                          stats={msg.stats}
                          tokens={msg.tokens}
                          prevStats={prevStats}
                          onInspectTokens={() => {
                            if (msg.tokens?.length) {
                              setInspectedTokens({
                                label: messages[idx - 1]?.content ?? 'Generated output',
                                source: msg.stats?.source === 'live-browser' ? 'live' : 'replay',
                                tokens: msg.tokens,
                              });
                              setActiveSection('tokens');
                            }
                          }}
                        />
                      )}

                      {msg.contextualQuery && (
                        <p className="mt-2 break-words text-xs text-[var(--text-secondary)]">Follow-up query · {msg.contextualQuery}</p>
                      )}
                      {msg.sources?.length ? (
                        <details className="mt-2 text-xs text-[var(--text-secondary)]">
                          <summary className="cursor-pointer">
                            {msg.searchMode !== 'web' ? 'Wikipedia sources'
                              : msg.sources.some(s => s.evidence === 'page') ? 'Webpage passages' : 'Search snippets only'}
                            {' '}({msg.sources.length}) · Check the answer
                          </summary>
                          {msg.sources.map((source, i) => {
                            const link = sourceLink(source, msg.searchMode ?? 'wikipedia');
                            return link && (
                            <div className="mt-2 space-y-1 break-words" key={source.id}>
                              <a className="underline" href={link.href} target="_blank" rel="noopener noreferrer">
                                [{i + 1}] {source.title} · {link.hostname}
                              </a>
                              <p className="whitespace-pre-line">{source.excerpt}</p>
                            </div>
                            );
                          })}
                        </details>
                      ) : null}

                      {/* Action toolbar */}
                      {!isStreaming && msg.status !== 'error' && (
                        <div className="mt-2 flex flex-wrap items-center gap-1">
                          <Button
                            variant="ghost"
                            size="xs"
                            leftIcon={copiedId === msg.id ? <Check className="h-3.5 w-3.5 text-[var(--success)]" /> : <Copy className="h-3.5 w-3.5" />}
                            onClick={() => void copyText(msg.id, msg.content)}
                          >
                            {copiedId === msg.id ? 'Copied' : 'Copy'}
                          </Button>
                          <Button
                            variant="ghost"
                            size="xs"
                            leftIcon={<RotateCcw className="h-3.5 w-3.5" />}
                            onClick={() => handleRegenerate(idx)}
                          >
                            Regenerate
                          </Button>
                          <button
                            type="button"
                            aria-label="Like response"
                            onClick={() =>
                              updateMessage(activeConversationId, msg.id, {
                                feedback: msg.feedback === 'like' ? null : 'like',
                              })
                            }
                            className={cn(
                              'rounded p-1.5 cursor-pointer transition-colors',
                              msg.feedback === 'like'
                                ? 'text-[var(--success)] bg-[var(--success-soft)]'
                                : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                            )}
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Dislike response"
                            onClick={() =>
                              updateMessage(activeConversationId, msg.id, {
                                feedback: msg.feedback === 'dislike' ? null : 'dislike',
                              })
                            }
                            className={cn(
                              'rounded p-1.5 cursor-pointer transition-colors',
                              msg.feedback === 'dislike'
                                ? 'text-[var(--error)] bg-[var(--error-soft)]'
                                : 'text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                            )}
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                          </button>
                          {msg.tokens && msg.tokens.length > 0 && (
                            <Button
                              variant="ghost"
                              size="xs"
                              leftIcon={<Braces className="h-3.5 w-3.5" />}
                              onClick={() => {
                                setInspectedTokens({
                                  label: messages[idx - 1]?.content ?? 'Generated output',
                                  source: msg.stats?.source === 'live-browser' ? 'live' : 'replay',
                                  tokens: msg.tokens!,
                                });
                                setActiveSection('tokens');
                              }}
                            >
                              Token Inspector
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Scroll to bottom floating pill */}
      {showScrollBottom && (
        <button
          type="button"
          onClick={scrollToBottom}
          aria-label="Scroll to latest message"
          className="absolute bottom-[132px] left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-elevated-glass)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] backdrop-blur-xl shadow-[var(--shadow-popover)] cursor-pointer hover:border-[var(--border-accent)]"
        >
          <ArrowDown className="h-3.5 w-3.5" /> Latest
        </button>
      )}

      {/* Floating Message Composer */}
      <div className="relative z-10 shrink-0 px-3 sm:px-6 pb-3 pt-1">
        <div className={cn('mx-auto w-full space-y-2', maxWidthClass)}>
          {(overCharLimit || nearCharLimit || nearTokenLimit) && (
            <div
              className={cn(
                'flex items-center gap-2 rounded-[10px] border px-3 py-1.5 text-xs',
                overCharLimit
                  ? 'border-[rgba(248,113,113,0.4)] bg-[var(--error-soft)] text-[var(--error)]'
                  : 'border-[rgba(251,191,36,0.4)] bg-[var(--warning-soft)] text-[var(--warning)]'
              )}
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>
                {overCharLimit
                  ? `Prompt exceeds server limit (${formatNumber(input.length)} / ${charLabel} chars). Shorten input to send.`
                  : `Prompt near or above the input limit (~${formatNumber(estimatedInputTokens)} / ${inputLabel} tokens · ${formatNumber(input.length)} / ${charLabel} chars).`}
              </span>
            </div>
          )}

          <div className="rounded-[20px] border border-[var(--border-strong)] bg-[var(--composer-bg)] backdrop-blur-xl shadow-[var(--shadow-panel)] transition-colors focus-within:border-[var(--accent)] focus-within:shadow-[var(--glow-indigo)]">
            <textarea
              ref={textareaRef}
              rows={1}
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                if (activeConversationId) setConversationDraft(activeConversationId, e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void runPrompt(input);
                }
              }}
              placeholder="Message Infera… (Enter to send, Shift+Enter for newline)"
              aria-label="Message prompt"
              className="block w-full resize-none bg-transparent px-4 pt-3.5 pb-2 text-[14.5px] leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:shadow-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 pb-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {searchAvailable && (
                  <select aria-label="Search source" disabled={!!streamingMsgId} value={preference}
                    onChange={e => updateSettings({ searchPreference: e.target.value as SearchPreference })}
                    className="cursor-pointer rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)]">
                    <option value="auto">Auto</option>
                    <option value="off">Search off</option>
                    <option value="web">Web search</option>
                    <option value="wikipedia">Wikipedia</option>
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => setConfigDrawerOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-accent)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <SlidersHorizontal className="h-3 w-3 text-[var(--accent)]" />
                  <span className="capitalize">{params.preset}</span>
                  <span className="font-mono text-[var(--text-muted)]">· {params.max_new_tokens}t</span>
                </button>
                <span className="hidden sm:inline font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                  <span title="Estimated text tokens before formatting and history trimming">
                    ~{formatNumber(contextEstimate)}/{inputLabel} tok
                  </span>
                </span>
                {input && !streamingMsgId && (
                  <button
                    type="button"
                    aria-label="Clear input"
                    onClick={() => {
                      setInput('');
                      if (activeConversationId) setConversationDraft(activeConversationId, '');
                    }}
                    className="rounded p-1 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {streamingMsgId ? (
                <Button
                  variant="destructive"
                  size="sm"
                  onClick={stopGeneration}
                  leftIcon={<Square className="h-3.5 w-3.5 fill-current" />}
                >
                  Stop (Esc)
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!input.trim() || overCharLimit}
                  onClick={() => void runPrompt(input)}
                  rightIcon={<ArrowUp className="h-3.5 w-3.5" />}
                >
                  Send
                </Button>
              )}
            </div>
          </div>

          <p className="text-center text-[10.5px] text-[var(--text-muted)]">
            {preference === 'auto' && (
              <span role="status" className="block text-[11.5px] text-[var(--text-secondary)]">
                {input.trim() ? `${preview.mode ? 'Will search the web' : 'No web search'} · ${preview.reason}`
                  : 'Auto may search with topic words from recent questions in this chat.'}
              </span>
            )}
            {preview.contextualQuery && (
              <span role="status" className="block break-words text-xs text-[var(--text-primary)]">
                Follow-up query · {preview.contextualQuery}
              </span>
            )}
            {preview.mode === 'web' && 'The search query (500 characters max) goes to Hydrafetch to search and read up to two pages. Free limits apply. '}
            {preview.mode === 'wikipedia' && 'Search keywords go to English Wikipedia. '}
            {!publicOrigin && (preference === 'off' ? 'Search off · No external lookup. ' : 'Local inference · Select Search off to keep questions out of online search. ')}
            {spaceMode ? 'Free ZeroGPU · Prompts and recent turns go to Hugging Face. Avoid sensitive information. Queues and daily limits apply. ' : publicOrigin && 'Public demo · Prompts and recent turns go to a shared server. Avoid sensitive information. '}
            {connectionStatus === 'connected'
              ? contextEstimate >= INPUT_TOKENS && historyEstimate > 0
                ? 'Older exchanges may fall outside the context window. They stay visible in this chat.'
                : `Your prompt and recent chat history share ${inputLabel} input tokens. Older exchanges drop out as needed.`
              : spaceMode ? 'Waiting for the Space.' : 'Offline replay uses recorded responses and cannot recall earlier messages.'}
          </p>
        </div>
      </div>
    </div>
  );
}
