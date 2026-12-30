import { citeVisualAnswer, citationText } from '../api/visualCitations';
import { ExecutionTrace } from '../components/orbital/ExecutionTrace';
import { analyze, validateImage, selectVisual, visualTopic, visualPrompt } from '../api/vision';
import { ImagePlus } from 'lucide-react';
import { startExecution, evidenceSummary } from '../api/execution';
import { spaceMode } from '../api/space';
import { citationParts, prepareQuestion, SearchError, sourceLink, type SearchMode, type Passage } from '../api/retrieval';
import type { SearchPreference } from '../api/searchDecision';
import { decideTurn } from '../api/followUp';
import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_OUTPUT_TOKENS, INPUT_TOKENS, MAX_OUTPUT_TOKENS, MESSAGE_CHARS, charLabel, inputLabel } from '../api/contextLimits';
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
  Dice5,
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
  User,
  WifiOff,
} from 'lucide-react';
import { chatHistory, publicOrigin, streamGenerate, streamRecordedReplay } from '../api/inferaClient';
import { STARTER_PROMPTS } from '../data/demoTraces';
import { useInfera } from '../state/store';
import type { ChatMessage, ResponseStats, TokenEvent } from '../types/infera';
import { cn } from '../utils/cn';
import { estimateTokens, formatDurationMs, formatNumber, formatTimeShort, makeId } from '../utils/format';
import { Badge, Button, CodeBlock, DataSourceBadge, InferaLogo, useToast } from '../components/ui';
import { LivingCoreEntity } from '../components/orbital/LivingCoreEntity';
import { RotaryDial } from '../components/orbital/RotaryDial';
import { SynapseWaveform } from '../components/orbital/SynapseWaveform';

const STARTER_ICONS = [
  <Lightbulb key="l" className="h-4 w-4 text-[var(--accent)]" />,
  <Code2 key="c" className="h-4 w-4 text-[var(--accent-violet)]" />,
  <Sparkles key="s" className="h-4 w-4 text-[var(--accent-amber)]" />,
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
    <div className="mt-2.5 rounded-[10px] border border-[var(--border)] bg-[var(--code-bg)]/75">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11px] font-mono tabular-nums text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>{stats.generatedTokens} tokens</span>
          {stats.throughputTokS !== null && (
            <span className="text-[var(--accent)]">{stats.throughputTokS.toFixed(1)} tok/s</span>
          )}
          <span>{stats.ttftMs !== null ? `${stats.ttftMs} ms TTFT` : 'TTFT —'}</span>
          <span>{formatDurationMs(stats.totalLatencyMs)}</span>
          {stats.finishReason && (
            <span className="rounded bg-[var(--surface-selected)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
              finish:{stats.finishReason}
            </span>
          )}
        </div>
        <span className="inline-flex items-center gap-1 text-[10.5px] font-sans text-[var(--text-muted)]">
          Details {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </span>
      </button>

      {expanded && (
        <div className="border-t border-[var(--border)] px-3 py-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <DataSourceBadge mode={stats.source === 'live-browser' ? 'live' : 'replay'} />
            <span className="text-[11px] text-[var(--text-muted)]">{stats.timingNote}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-[11px]">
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
                <p className="text-[9.5px] uppercase tracking-wider text-[var(--text-muted)]">{label}</p>
                <p className="mt-0.5 truncate font-mono tabular-nums text-[var(--text-primary)]">{val}</p>
              </div>
            ))}
          </div>

          {prevStats && stats.throughputTokS !== null && prevStats.throughputTokS !== null && (
            <div className="rounded-[8px] border border-[var(--border-accent)] bg-[var(--accent-violet-soft)] px-3 py-2 text-[11px] font-mono tabular-nums text-[var(--text-secondary)]">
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

function VisualAnswer({ answer, imageId }: {
  answer: ReturnType<typeof citeVisualAnswer>; imageId: string;
}) {
  return <div className="space-y-2 break-words text-sm leading-relaxed">
    {answer.rows.map((row, index) => (
      <p key={index} className={row.related ? 'border-l-2 border-[var(--accent)] pl-3 text-xs' : ''}>
        {!row.reference && <span className="text-xs text-[var(--text-muted)]">Unverified · </span>}
        {row.related && (row.href ? 'Related excerpt · ' : 'Image evidence · ')}
        {row.text}{' '}
        {row.href ? <a className="underline text-[var(--accent)]" href={row.href}
          target="_blank" rel="noopener noreferrer" title={new URL(row.href).hostname}>{row.reference}</a>
          : row.reference && <button className="underline text-[var(--accent)]"
            onClick={() => {
              const panel = document.getElementById(imageId);
              if (panel instanceof HTMLDetailsElement) {
                panel.open = true;
                panel.querySelector('summary')?.focus();
                panel.scrollIntoView({block: 'nearest'});
              }
            }}>{row.reference}</button>}
      </p>
    ))}
    {answer.unverified && <p className="text-xs text-[var(--text-muted)]">
      Check uncited claims against the sources. Related excerpts may only partially match.
    </p>}
  </div>;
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

export function ChatPage({
  showCore = true,
  speedMultiplier = 1,
  onChangeSpeed,
}: {
  showCore?: boolean;
  speedMultiplier?: number;
  onChangeSpeed?: (next: number) => void;
}) {
  const {
    activeConversation,
    activeConversationId,
    createConversation,
    appendMessage,
    updateMessage,
    truncateFromMessage,
    setConversationDraft,
    params,
    setParams,
    settings,
    updateSettings,
    resolvedTheme,
    connectionStatus,
    serverMetrics,
    apiBase,
    recheckConnection,
    setConfigDrawerOpen,
    setActiveSection,
    setInspectedTokens,
    backdropActivity,
    setBackdropActivity,
  } = useInfera();
  const { pushToast } = useToast();

  const [input, setInput] = useState(activeConversation?.draft ?? '');
  const [image, setImage] = useState<File>();
  const [thumbnail, setThumbnail] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!image) { setThumbnail(''); return; }
    const url = URL.createObjectURL(image);
    setThumbnail(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);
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
  const resetTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => {
    window.clearTimeout(resetTimer.current);
    abortRef.current?.abort();
  }, []);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const autoScrollRef = useRef(true);

  useEffect(() => {
    setImage(undefined);
    setInput(activeConversation?.draft ?? '');
  }, [activeConversationId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(130, Math.max(38, el.scrollHeight))}px`;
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
    if (streamingMsgId) {
      pushToast('Generation stopped', 'info', 'Partial output preserved.');
    }
    setStreamingMsgId(null);
    setBackdropActivity('idle');
  };

  function attach(files: FileList) {
    if (streamingMsgId || abortRef.current) return;
    try {
      if (files.length !== 1) throw Error('Choose one image at a time.');
      validateImage(files[0]);
      setImage(files[0]);
      textareaRef.current?.focus();
    } catch (error) { pushToast('Attachment', 'error', String(error)); }
  }

  const runPrompt = async (promptText: string, replaceAt?: number) => {
    const file = replaceAt === undefined ? image : undefined;
    const trimmed = promptText.trim() || (file ? 'Describe the detected objects and transcribe visible text.' : '');
    if (!trimmed || trimmed.length > MESSAGE_CHARS || streamingMsgId) return;
    const previous = messages.slice(0, replaceAt).reverse().find(m => m.imageEvidence);
    const stored = replaceAt !== undefined ? messages[replaceAt].imageEvidence : undefined;
    const evidence = stored ?? (!file && /\b(image|photo|picture|screenshot|ocr|attachment|in it|that text)\b/i.test(trimmed)
      ? previous?.imageEvidence : undefined);
    const decision = decideTurn((file || evidence) && preference === 'auto' ? 'off' : preference, trimmed, messages, replaceAt);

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
      searchDisabled: preference === 'off' || (!!(file || evidence) && preference === 'auto'),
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
    window.clearTimeout(resetTimer.current);
    const step = startExecution((trace, activity) => {
      updateMessage(convId, asstId, { trace });
      setBackdropActivity(activity);
    });
    autoScrollRef.current = true;

    const controller = new AbortController();
    abortRef.current = controller;
    controller.signal.addEventListener('abort', () => {
      step('stopped');
      updateMessage(convId, asstId, { status: 'stopped' });
    }, { once: true });

    const collectedTokens: TokenEvent[] = [];
    const collectedSse: string[] = [];
    const isLive = spaceMode || connectionStatus === 'connected' || await recheckConnection();
    if (controller.signal.aborted) return;

    const callbacks = {
      onPhase: (phase: 'sending' | 'prefill' | 'generating') => {
        if (controller.signal.aborted) return;
        updateMessage(convId, asstId, { status: phase });
        if (isLive) step(phase === 'generating' ? 'decoding' : phase === 'prefill' ? 'waiting' : 'sending');
      },
      onToken: (ev: TokenEvent, fullText: string, rawLine: string) => {
        if (controller.signal.aborted) return;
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
        if (controller.signal.aborted) return;
        step('done', collectedTokens.length + ' tokens');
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
        if (controller.signal.aborted) return;
        step('error');
        resetTimer.current = window.setTimeout(() => setBackdropActivity('idle'), 2400);
        updateMessage(convId, asstId, {
          status: 'error',
          errorMessage: msg,
          technicalError: technical,
        });
        abortRef.current = null;
        setStreamingMsgId(null);

        pushToast('Generation error', 'error', msg);
      },
    };

    if (!isLive && (file || evidence)) {
      callbacks.onError('Connect to a live backend for image questions.');
      return;
    }
    if (isLive) {
      let visual = evidence;
      if (file) {
        try {
          const timeout = AbortSignal.timeout(90000);
          const signal = AbortSignal.any([controller.signal, timeout]);
          visual = await Promise.race([
            analyze(file, signal, step),
            new Promise<never>((_, reject) => signal.addEventListener('abort',
              () => reject(Error('Image processing timed out. Check your connection and retry.')), {once:true})),
          ]);
          controller.signal.throwIfAborted();
          setImage(current => current === file ? undefined : current);
        } catch (error) {
          if (!controller.signal.aborted) callbacks.onError(error instanceof Error ? error.message : 'Image processing failed.');
          return;
        }
      }
      const selected = visual && selectVisual(visual, trimmed);
      if (selected) {
        step('visual', selected.objects.length + ' detections · ' + selected.lines.length + ' excerpts');
        updateMessage(convId, userMsg.id, { imageEvidence: visual, imageContext: selected });
      }
      if (decision.mode) step(decision.mode, decision.contextualQuery ? 'Follow-up' : undefined);
      let prepared;
      try {
        prepared = await prepareQuestion(trimmed, controller.signal, decision.mode,
          (selected && visualTopic(trimmed)) || decision.contextualQuery, spaceMode ? '/api' : apiBase);
      } catch (error) {
        if (!controller.signal.aborted) callbacks.onError(
          error instanceof SearchError ? error.message : 'Search failed. Please retry.');
        return;
      }
      if (controller.signal.aborted) return;
      if (prepared.sources && decision.mode) {
        step('evidence', evidenceSummary(prepared.sources, decision.mode));
        updateMessage(convId, asstId, { sources: prepared.sources });
      }
      const prompt = selected ? visualPrompt(trimmed, selected, prepared.sources) : prepared.prompt;
      if (prompt.length > MESSAGE_CHARS) {
        callbacks.onError('Shorten the question to leave space for evidence.');
        return;
      }
      await streamGenerate(apiBase, prompt, params, controller.signal, callbacks, history);
    } else {
      updateMessage(convId, asstId, { searchMode: undefined, contextualQuery: undefined, autoSearchReason: undefined });
      step('replay');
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
      ? 'max-w-[740px]'
      : settings.chatMaxWidth === 'wide'
      ? 'max-w-[1040px]'
      : 'max-w-[920px]';

  const assistantStatsList = messages.filter((m) => m.role === 'assistant' && m.stats).map((m) => m.stats!);

  return (
    <div className="relative flex h-full flex-col overflow-hidden"
      onDragOver={e => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
      onDrop={e => {
        if (e.dataTransfer.files.length) { e.preventDefault(); attach(e.dataTransfer.files); }
      }}
      onPaste={e => {
        if (e.clipboardData.files.length) { e.preventDefault(); attach(e.clipboardData.files); }
      }}>
      {/* Offline / Disconnected Banner */}
      {connectionStatus === 'disconnected' && (
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--info-soft)]/80 px-4 py-1.5 text-xs text-[var(--text-primary)] backdrop-blur-md">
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

      {/* Main Panoramic Orbital Stage: Left Helix Stream + Right Always-On Living Core */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div ref={scrollRef} onScroll={handleScroll} className="min-w-0 flex-1 overflow-y-auto px-4 md:px-5">
          <div className={cn('mx-auto w-full py-4 md:py-6', showCore ? 'max-w-[780px]' : maxWidthClass)}>
          {messages.length === 0 ? (
            /* Orbital Hero Welcome State */
            <div className="flex flex-col justify-center gap-5 py-4 md:py-8 animate-infera-enter">
              <div>
                <p className="font-mono text-[10.5px] uppercase tracking-[0.22em] text-[var(--accent)] mb-2">
                  The Temporal Conversational Helix
                </p>
                <h1 className="font-display text-[28px] md:text-[34px] font-bold tracking-tight leading-[1.15] text-[var(--text-primary)] drop-shadow-[0_0_16px_rgba(0,240,255,0.22)]">
                  What would you like to explore?
                </h1>
                <p className="mt-2 max-w-lg text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                  Ask a question, spin the hardware dials below, or inspect how custom Qwen2 inference streams tokens in real time.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STARTER_PROMPTS.map((item, idx) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setInput(item.prompt);
                      textareaRef.current?.focus();
                    }}
                    className="group infera-glass-accent rounded-[12px] p-3.5 transition-all duration-[var(--dur-hover)] hover:shadow-[0_0_28px_rgba(0,240,255,0.34)] cursor-pointer text-left"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 font-display text-xs font-semibold text-[var(--text-primary)]">
                        {STARTER_ICONS[idx]}
                        {item.category}
                      </span>
                      <ArrowUp className="h-3.5 w-3.5 rotate-45 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--accent)]" />
                    </div>
                    <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                      “{item.prompt}”
                    </p>
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                <DataSourceBadge mode={connectionStatus === 'connected' ? 'live' : 'replay'} />
                <span>Verified trace:</span>
                {['What is the capital of France?', 'List three planets.'].map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => void runPrompt(q)}
                    className="rounded-full border border-[var(--border-strong)] bg-[var(--code-bg)]/85 px-2.5 py-0.5 text-[11px] font-mono text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>

              {/* Compact Core on small screens when side stage is hidden */}
              <div className="flex lg:hidden justify-center pt-2">
                <LivingCoreEntity
                  size={230}
                  activity={backdropActivity}
                  theme={resolvedTheme}
                  reducedMotion={settings.reducedMotion}
                  speedMultiplier={speedMultiplier}
                  label="The Living Core Entity"
                  sublabel="Drag to orbit · Click to pulse"
                />
              </div>
            </div>
          ) : (
            /* Active Conversation Thread: Temporal Helix Cards */
            <div className="space-y-5 pb-6">
              <div className="flex items-center justify-between gap-2 pb-1">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--accent)]">
                  The Temporal Conversational Helix
                </p>
                <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                  {messages.length} entries · {backdropActivity.toUpperCase()}
                </span>
              </div>

              {messages.map((msg, idx) => {
                if (msg.role === 'user') {
                  const isEditing = editingMsgId === msg.id;
                  const editQuery = isEditing && decideTurn(preference, editText, messages, idx).contextualQuery;
                  return (
                    <div key={msg.id} className="group flex flex-col items-end animate-infera-enter">
                      {isEditing ? (
                        <div className="w-full max-w-[88%] infera-hud-amber p-3.5 space-y-2">
                          <textarea
                            value={editText}
                            onChange={(e) => setEditText(e.target.value)}
                            rows={3}
                            className="w-full rounded-[8px] border border-[var(--border-amber)] bg-[var(--code-bg)] p-2 text-sm text-[var(--text-primary)]"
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
                          <div className="infera-hud-amber max-w-[88%] sm:max-w-[78%] px-4 py-3 text-[14.5px] leading-relaxed text-[var(--text-primary)]">
                            <div className="mb-1.5 flex items-center gap-2">
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--accent-amber-soft)] border border-[var(--border-amber)] text-[var(--accent-amber)]">
                                <User className="h-3 w-3" />
                              </span>
                              <span className="font-display text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-amber)]">
                                User Query
                              </span>
                              <span className="ml-auto font-mono text-[9.5px] text-[var(--text-muted)] tabular-nums">
                                ~{estimateTokens(msg.content)} tok
                              </span>
                            </div>
                            <p className="whitespace-pre-wrap">{msg.content}</p>
                            {msg.imageContext && <details id={'evidence-' + msg.id} className="mt-2 text-xs">
                              <summary className="cursor-pointer text-[var(--accent)]">Image · retrieved evidence {msg.imageEvidence?.warnings.join(' · ')}</summary>
                              <p className="whitespace-pre-wrap break-words">{[...msg.imageContext.objects, ...msg.imageContext.lines].join('\n')}</p>
                            </details>}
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

                // Assistant Response Pavilion
                const isStreaming = msg.status === 'sending' || msg.status === 'prefill' || msg.status === 'generating' || msg.status === 'queued';
                const question = messages[idx - 1];
                const visualAnswer = msg.status === 'completed' && msg.sources?.length &&
                  question?.role === 'user' && question.imageContext
                  ? citeVisualAnswer(msg.content, question.imageContext, msg.sources, msg.searchMode ?? 'wikipedia', question.content)
                  : undefined;
                const statsIdx = msg.stats ? assistantStatsList.indexOf(msg.stats) : -1;
                const prevStats = statsIdx > 0 ? assistantStatsList[statsIdx - 1] : undefined;

                return (
                  <div key={msg.id} className="group flex items-start gap-3 animate-infera-enter">
                    <div className="mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border-accent)] bg-[var(--code-bg)] shadow-[var(--glow-indigo)]">
                      <InferaLogo size={24} glow={isStreaming} />
                    </div>
                    <div className="min-w-0 flex-1">
                      {msg.trace && <ExecutionTrace trace={msg.trace} message={msg} question={question} />}
                      {msg.status === 'error' ? (
                        <div className="rounded-[14px] border border-[rgba(251,113,133,0.42)] bg-[var(--error-soft)] p-3.5 text-sm space-y-2 backdrop-blur-md">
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
                        <div className="infera-hud-violet px-4 py-3.5">
                          <div className="mb-2 flex flex-wrap items-center gap-2 border-b border-[var(--border)]/70 pb-2">
                            <span className="font-display text-[12.5px] font-semibold uppercase tracking-[0.12em] text-[var(--accent-hover)]">
                              Infera Response Pavilion
                            </span>
                            <span className="font-mono text-[10.5px] text-[var(--text-muted)]">Qwen2-0.5B-Instruct</span>
                            {msg.autoSearchReason && (
                              <span className="text-[10.5px] text-[var(--text-secondary)]" title={msg.autoSearchReason}>
                                Auto · {msg.searchMode === 'web' ? 'Web search' : 'No search'}
                              </span>
                            )}
                            {msg.status === 'sending' && <Badge tone="info">{msg.searchMode && !msg.sources ? (msg.searchMode === 'web' ? 'Searching pages…' : 'Searching Wikipedia…') : 'Sending…'}</Badge>}
                            {msg.status === 'queued' && <Badge tone="warning">Queued…</Badge>}
                            {msg.status === 'prefill' && <Badge tone="accent">Awaiting first token…</Badge>}
                            {msg.status === 'generating' && <Badge tone="teal" dot pulse>{msg.trace?.replay ? 'Replay' : 'Streaming'}</Badge>}
                            {msg.status === 'stopped' && <Badge tone="warning">Stopped</Badge>}
                            {msg.status === 'length' && <Badge tone="warning">Max length</Badge>}
                            {settings.showTimestamps && (
                              <span className="ml-auto font-mono text-[10px] text-[var(--text-muted)]">
                                {formatTimeShort(msg.createdAt)}
                              </span>
                            )}
                          </div>

                          {msg.content ? (
                            <div className="relative">
                              {visualAnswer ? (
                                <VisualAnswer answer={visualAnswer} imageId={'evidence-' + question.id} />
                              ) : question?.imageContext && msg.sources?.length ? (
                                <span className="whitespace-pre-wrap">{msg.content}</span>
                              ) : msg.sources?.length ? (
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
                              <span>{msg.status === 'stopped' ? 'Stopped' : msg.searchMode && !msg.sources ? 'Finding relevant passages…' : msg.trace?.replay ? 'Playing recording…' : 'Waiting for first token…'}</span>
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
                                    <a className="underline text-[var(--accent)]" href={link.href} target="_blank" rel="noopener noreferrer">
                                      [{i + 1}] {source.title} · {link.hostname}
                                    </a>
                                    <p className="whitespace-pre-line">{source.excerpt}</p>
                                  </div>
                                );
                              })}
                            </details>
                          ) : null}
                        </div>
                      )}

                      {/* Action toolbar */}
                      {!isStreaming && msg.status !== 'error' && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1">
                          <Button
                            variant="ghost"
                            size="xs"
                            leftIcon={copiedId === msg.id ? <Check className="h-3.5 w-3.5 text-[var(--success)]" /> : <Copy className="h-3.5 w-3.5" />}
                            onClick={() => void copyText(msg.id, visualAnswer ? citationText(visualAnswer) : msg.content)}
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

        {/* Always-present monumental Living Core Entity hovering over light pedestal on 2xl+ (or lg+ when idle) */}
        {showCore && (
          <div
            className={cn(
              'shrink-0 flex-col items-center justify-center pr-2 pointer-events-auto relative z-10',
              messages.length === 0 ? 'hidden lg:flex w-[260px] 2xl:w-[330px]' : 'hidden 2xl:flex w-[290px]'
            )}
          >
            <LivingCoreEntity
              size={messages.length === 0 ? 245 : 255}
              activity={backdropActivity}
              theme={resolvedTheme}
              reducedMotion={settings.reducedMotion}
              speedMultiplier={speedMultiplier}
              label="The Living Core Entity"
              sublabel={
                connectionStatus === 'connected'
                  ? `QWEN2-0.5B // ${serverMetrics?.device?.toUpperCase() ?? 'ACTIVE'}`
                  : 'QWEN2-0.5B // DRAG TO ORBIT'
              }
            />
            <div className="mt-1 flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
              <span className={cn('h-1.5 w-1.5 rounded-full', backdropActivity === 'decoding' ? 'bg-[var(--accent)] animate-infera-live-dot' : backdropActivity === 'prefill' ? 'bg-[var(--accent-violet)] animate-infera-live-dot' : 'bg-[var(--success)]')} />
              <span>{backdropActivity === 'idle' ? 'Core Standby' : backdropActivity}</span>
              <span>·</span>
              <span>{speedMultiplier.toFixed(1)}×</span>
            </div>
          </div>
        )}
      </div>

      {/* Scroll to bottom floating pill */}
      {showScrollBottom && (
        <button
          type="button"
          onClick={scrollToBottom}
          aria-label="Scroll to latest message"
          className="absolute bottom-[188px] left-1/2 -translate-x-1/2 z-20 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--surface-elevated-glass)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] backdrop-blur-xl shadow-[var(--shadow-popover)] cursor-pointer hover:shadow-[var(--glow-cyan)]"
        >
          <ArrowDown className="h-3.5 w-3.5 text-[var(--accent)]" /> Latest
        </button>
      )}

      {/* Curved Orbital Synapse Control Dock */}
      <div className="relative z-10 shrink-0 px-2 sm:px-4 pt-1">
        <div className="mx-auto max-w-[1180px] space-y-1.5">
          {(overCharLimit || nearCharLimit || nearTokenLimit) && (
            <div
              className={cn(
                'mx-auto max-w-[820px] flex items-center gap-2 rounded-[10px] border px-3 py-1 text-xs',
                overCharLimit
                  ? 'border-[rgba(251,113,133,0.4)] bg-[var(--error-soft)] text-[var(--error)]'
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

          <div className="infera-synapse-dock rounded-t-[26px] px-3 sm:px-5 pt-2.5 pb-2">
            {/* Subtle dock header line */}
            <div className="mb-1.5 hidden sm:flex items-center justify-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.22em] text-[var(--accent)]">
              <span className="h-px w-10 bg-gradient-to-r from-transparent to-[var(--accent)]" />
              <span>Neural Synapse Control Dock</span>
              <span className="h-px w-10 bg-gradient-to-l from-transparent to-[var(--accent)]" />
            </div>

            <div className="flex items-center gap-3">
              {/* Left Angled Rotary Dials (Temp + Top-P + Live Backdrop Glow) */}
              <div className="hidden lg:flex items-center gap-2.5 shrink-0 pr-2.5 border-r border-[var(--border)]/70">
                <RotaryDial
                  label="Temp"
                  value={params.temperature}
                  min={0}
                  max={2}
                  step={0.1}
                  displayValue={params.temperature.toFixed(1)}
                  tone="cyan"
                  size={48}
                  onChange={(v) => setParams((p) => ({ ...p, temperature: Number(v.toFixed(1)), preset: 'custom' }))}
                  onReset={() => setParams((p) => ({ ...p, temperature: 0, preset: 'custom' }))}
                />
                <RotaryDial
                  label="Top-P"
                  value={params.top_p}
                  min={0.01}
                  max={1}
                  step={0.01}
                  disabled={params.temperature === 0}
                  disabledText="greedy"
                  displayValue={params.top_p.toFixed(2)}
                  tone="violet"
                  size={48}
                  onChange={(v) => setParams((p) => ({ ...p, top_p: Number(v.toFixed(2)), preset: 'custom' }))}
                  onReset={() => setParams((p) => ({ ...p, top_p: 1, preset: 'custom' }))}
                />
                <RotaryDial
                  label="Glow"
                  value={settings.backdropIntensity}
                  min={0}
                  max={100}
                  step={5}
                  displayValue={`${settings.backdropIntensity}%`}
                  tone="amber"
                  size={48}
                  onChange={(v) => updateSettings({ backdropIntensity: Math.round(v), backdropEnabled: true })}
                  onReset={() => updateSettings({ backdropIntensity: 88, backdropEnabled: true })}
                />
              </div>

              {/* Center Prompt Matrix + Inline Transmit + Sleek Waveform */}
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-end gap-2 rounded-[14px] border border-[var(--border-strong)]/80 bg-[var(--code-bg)]/90 px-2.5 py-1.5 focus-within:border-[var(--accent)] focus-within:shadow-[var(--glow-cyan)] transition-all">
                  <input hidden type="file" ref={picker} accept="image/png,image/jpeg,image/webp"
                    onChange={e => {
                      if (e.target.files?.length) attach(e.target.files);
                      e.target.value = '';
                    }} />
                  <button type="button" aria-label="Attach image" disabled={!!streamingMsgId}
                    title="Attach, paste or drop a PNG, JPEG or WebP (8 MB max)"
                    className="shrink-0 rounded-lg p-2 text-[var(--accent)] hover:bg-[var(--surface)]"
                    onClick={() => picker.current?.click()}><ImagePlus size={18} /></button>
                  {image && <button type="button" aria-label="Remove image" disabled={!!streamingMsgId}
                    className="relative shrink-0 overflow-hidden rounded-md border border-[var(--accent)]"
                    onClick={() => setImage(undefined)}>
                    {thumbnail && <img src={thumbnail} alt="Attachment" className="size-10 object-cover"/>}
                    {streamingMsgId ? <span className="vision-scan" /> :
                      <span className="absolute right-0 top-0 bg-black/80 px-1 text-xs text-white">×</span>}
                  </button>}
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
                    placeholder="Enter command or message Infera…"
                    aria-label="Message prompt"
                    className="block min-w-0 flex-1 resize-none bg-transparent py-1 text-[13px] leading-snug text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:shadow-none"
                  />
                  {streamingMsgId ? (
                    <Button
                      variant="destructive"
                      size="xs"
                      className="shrink-0"
                      onClick={stopGeneration}
                      leftIcon={<Square className="h-3 w-3 fill-current" />}
                    >
                      Stop
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="xs"
                      className="shrink-0"
                      disabled={(!input.trim() && !image) || overCharLimit}
                      onClick={() => void runPrompt(input)}
                      rightIcon={<ArrowUp className="h-3 w-3" />}
                    >
                      Send
                    </Button>
                  )}
                </div>

                {/* Single-row controls + waveform */}
                <div className="flex items-center justify-between gap-2 overflow-hidden">
                  <div className="flex items-center gap-1.5 shrink-0">
                    {searchAvailable && (
                      <select
                        aria-label="Search source"
                        disabled={!!streamingMsgId}
                        value={preference}
                        onChange={(e) => updateSettings({ searchPreference: e.target.value as SearchPreference })}
                        className="cursor-pointer rounded-full border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2 py-0.5 text-[10px] font-mono text-[var(--text-primary)]"
                      >
                        <option value="auto">Auto</option>
                        <option value="off">Search off</option>
                        <option value="web">Web search</option>
                        <option value="wikipedia">Wikipedia</option>
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() => setConfigDrawerOpen(true)}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-elevated)] px-2 py-0.5 text-[10px] font-mono text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--accent)] cursor-pointer whitespace-nowrap"
                    >
                      <SlidersHorizontal className="h-2.5 w-2.5 text-[var(--accent)]" />
                      <span className="capitalize">{params.preset}</span>
                      <span className="text-[var(--text-muted)]">· {params.max_new_tokens}t</span>
                    </button>
                    <span
                      title="Estimated text tokens before formatting and history trimming"
                      className="hidden sm:inline font-mono text-[9.5px] tabular-nums text-[var(--text-muted)] whitespace-nowrap"
                    >
                      ~{formatNumber(contextEstimate)}/{inputLabel}
                    </span>
                    {input && !streamingMsgId && (
                      <button
                        type="button"
                        aria-label="Clear input"
                        onClick={() => {
                          setInput('');
                          if (activeConversationId) setConversationDraft(activeConversationId, '');
                        }}
                        className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>

                  {/* Waveform fits neatly in remaining space */}
                  <div className="hidden md:flex min-w-0 flex-1 justify-end overflow-hidden">
                    <SynapseWaveform
                      activity={backdropActivity}
                      speedMultiplier={speedMultiplier}
                      reducedMotion={settings.reducedMotion}
                      className="h-[22px] max-w-[260px]"
                    />
                  </div>
                </div>
              </div>

              {/* Right Angled Rotary Dials (Max Tokens + Core Speed + Seed Orb) */}
              <div className="hidden lg:flex items-center gap-2.5 shrink-0 pl-2.5 border-l border-[var(--border)]/70">
                <RotaryDial
                  label="Tokens"
                  value={params.max_new_tokens}
                  min={1}
                  max={MAX_OUTPUT_TOKENS}
                  step={16}
                  displayValue={String(params.max_new_tokens)}
                  tone="cyan"
                  size={48}
                  onChange={(v) => setParams((p) => ({ ...p, max_new_tokens: Math.max(1, Math.min(MAX_OUTPUT_TOKENS, Math.round(v))) }))}
                  onReset={() => setParams((p) => ({ ...p, max_new_tokens: DEFAULT_OUTPUT_TOKENS }))}
                />
                <RotaryDial
                  label="Speed"
                  value={speedMultiplier}
                  min={0.2}
                  max={3}
                  step={0.1}
                  displayValue={`${speedMultiplier.toFixed(1)}×`}
                  tone="violet"
                  size={48}
                  onChange={(v) => onChangeSpeed?.(Number(v.toFixed(1)))}
                  onReset={() => onChangeSpeed?.(1)}
                />
                <div className="flex flex-col items-center gap-0.5 select-none">
                  <span className="font-mono text-[8.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    Seed
                  </span>
                  <button
                    type="button"
                    title="Click to randomize seed · Double-click to clear"
                    onClick={() => setParams((p) => ({ ...p, seed: Math.floor(Math.random() * 10000) }))}
                    onDoubleClick={() => setParams((p) => ({ ...p, seed: null }))}
                    className="flex h-[48px] w-[48px] flex-col items-center justify-center rounded-full border border-[var(--border-amber)] bg-[var(--code-bg)] text-[var(--accent-amber)] hover:shadow-[var(--glow-amber)] transition-shadow cursor-pointer"
                  >
                    <Dice5 className="h-3.5 w-3.5 mb-0.5" />
                    <span className="font-mono text-[9px] font-semibold tabular-nums leading-none">
                      {params.seed === null ? 'RAND' : String(params.seed).slice(0, 5)}
                    </span>
                  </button>
                  <span className="font-mono text-[9px] text-[var(--text-muted)] leading-none">
                    {params.seed === null ? 'auto' : 'locked'}
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Workspace Jump Pills echoing the glowing bottom dock bar */}
            <div className="mt-1.5 hidden sm:flex flex-wrap items-center justify-center gap-1.5">
              {(
                [
                  ['playground', 'Playground'],
                  ['engine', 'Engine Sim'],
                  ['dashboard', 'Telemetry'],
                  ['benchmarks', 'Benchmarks'],
                  ['tokens', 'Token Matrix'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setActiveSection(id)}
                  className="rounded-full border border-[var(--border)] bg-[var(--code-bg)]/75 px-2.5 py-0.5 font-mono text-[9.5px] uppercase tracking-[0.12em] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)] hover:shadow-[var(--glow-cyan)] cursor-pointer transition-all"
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Preserved exact status / privacy / routing guidance */}
            <p className="mt-1.5 text-center text-[10px] text-[var(--text-muted)] leading-tight">
              {image && <span className="block">Browser detection + English OCR · observations saved in chat and sent to Qwen2. First use downloads model files.</span>}
              {preference === 'auto' && (
                <span role="status" className="block text-[10.5px] text-[var(--text-secondary)]">
                  {image ? 'Auto skips web for image attachments.' : input.trim()
                    ? `${preview.mode ? 'Will search the web' : 'No web search'} · ${preview.reason}`
                    : 'Auto may search with topic words from recent questions in this chat.'}
                </span>
              )}
              {!image && preview.contextualQuery && (
                <span role="status" className="block break-words text-[10.5px] text-[var(--accent-hover)]">
                  Follow-up query · {preview.contextualQuery}
                </span>
              )}
              {preview.mode === 'web' && 'The search query (500 characters max) goes to Hydrafetch to search and read up to two pages. Free limits apply. '}
              {preview.mode === 'wikipedia' && 'Search keywords go to English Wikipedia. '}
              {!publicOrigin && (preference === 'off' ? 'Search off · No external lookup. ' : 'Local inference · Select Search off to keep questions out of online search. ')}
              {spaceMode
                ? 'Free ZeroGPU · Prompts and recent turns go to Hugging Face. Avoid sensitive information. Queues and daily limits apply. '
                : publicOrigin && 'Public demo · Prompts and recent turns go to a shared server. Avoid sensitive information. '}
              {connectionStatus === 'connected'
                ? contextEstimate >= INPUT_TOKENS && historyEstimate > 0
                  ? 'Older exchanges may fall outside the context window. They stay visible in this chat.'
                  : `Your prompt and recent chat history share ${inputLabel} input tokens. Older exchanges drop out as needed.`
                : spaceMode
                ? 'Waiting for the Space.'
                : 'Offline replay uses recorded responses and cannot recall earlier messages.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
