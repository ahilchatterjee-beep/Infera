import { spaceMode } from '../api/space';
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  ArrowRight,
  Copy,
  Download,
  FlaskConical,
  GitCompare,
  Hash,
  MessageSquare,
  Play,
  Save,
  Square,
  Trash2,
} from 'lucide-react';
import { publicOrigin, streamGenerate, streamRecordedReplay } from '../api/inferaClient';
import { inputLabel, MAX_OUTPUT_TOKENS } from '../api/contextLimits';
import { RECORDED_RUNS } from '../data/demoTraces';
import { useInfera } from '../state/store';
import type { PlaygroundExperiment, ResponseStats, TokenEvent } from '../types/infera';
import { cn } from '../utils/cn';
import { downloadTextFile, estimateTokens, formatDurationMs, makeId } from '../utils/format';
import {
  Badge,
  Button,
  Card,
  CodeBlock,
  DataSourceBadge,
  Input,
  Modal,
  SegmentedControl,
  Select,
  Slider,
  TextArea,
  useToast,
} from '../components/ui';

type OutputTab = 'formatted' | 'plain' | 'tokens' | 'sse' | 'metadata';
type InspectorTab = 'json' | 'curl' | 'python' | 'javascript' | 'raw';

export function PlaygroundPage() {
  const {
    params,
    setParams,
    recheckConnection,
    connectionStatus,
    serverMetrics,
    apiBase,
    experiments,
    saveExperiment,
    deleteExperiment,
    createConversation,
    appendMessage,
    setActiveSection,
    setInspectedTokens,
    setBackdropActivity,
  } = useInfera();
  const { pushToast } = useToast();

  const [prompt, setPrompt] = useState(RECORDED_RUNS[0].prompt);
  const [lineNumbers, setLineNumbers] = useState(true);
  const [outputTab, setOutputTab] = useState<OutputTab>('formatted');
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('json');
  const [output, setOutput] = useState('');
  const [tokens, setTokens] = useState<TokenEvent[]>([]);
  const [rawSse, setRawSse] = useState<string[]>([]);
  const [stats, setStats] = useState<ResponseStats | null>(null);
  const [running, setRunning] = useState(false);

  const [saveOpen, setSaveOpen] = useState(false);
  const [expName, setExpName] = useState('');
  const [expDesc, setExpDesc] = useState('');
  const [expTags, setExpTags] = useState('qwen2,experiment');
  const [compareIds, setCompareIds] = useState<[string, string] | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const payload = {
    prompt,
    max_new_tokens: params.max_new_tokens,
    temperature: params.temperature,
    top_p: params.top_p,
    seed: params.seed,
  };

  const requestBody = spaceMode ? {data: [JSON.stringify(payload)]} : payload;
  const endpoint = new URL(apiBase + (spaceMode ? '/call/generate' : '/generate'), window.location.origin).href;
  const shellBody = JSON.stringify(requestBody).replaceAll("'", "'\"'\"'");
  const curlSnippet = spaceMode ? `id=$(curl -fsS '${endpoint}' -H 'Content-Type: application/json' -d '${shellBody}' | jq -r .event_id)
curl -N "${endpoint}/$id"` : `curl -N ${endpoint} \\
  -H "Content-Type: application/json" \\
  -d '${shellBody}'`;

  const pythonSnippet = `import json, urllib.request

req = urllib.request.Request(
    "${endpoint}",
    data=${JSON.stringify(JSON.stringify(requestBody))}.encode(),
    headers={"Content-Type": "application/json"},
    method="POST",
)
${spaceMode ? 'event = json.load(urllib.request.urlopen(req))["event_id"]\nreq = "' + endpoint + '/" + event\n' : ''}with urllib.request.urlopen(req) as resp:
    for line in resp:
        decoded = line.decode().strip()
        if decoded.startswith("data:"):
            print(decoded[5:].strip())`;

  const jsSnippet = `const res = await fetch("${endpoint}", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(${JSON.stringify(requestBody, null, 2)}),
});
${spaceMode ? 'const {event_id} = await res.json();\nconst stream = await fetch("' + endpoint + '/" + event_id);' : 'const stream = res;'}
const reader = stream.body.getReader();
const decoder = new TextDecoder();
while (true) {
  const { value, done } = await reader.read();
  if (done) break;
  console.log(decoder.decode(value, { stream: true }));
}`;

  const runInference = async () => {
    if (!prompt.trim() || running) return;
    setRunning(true);
    setOutput('');
    setTokens([]);
    setRawSse([]);
    setStats(null);
    setBackdropActivity('prefill');

    const controller = new AbortController();
    abortRef.current = controller;
    const isLive = spaceMode || connectionStatus === 'connected' || await recheckConnection();
    if (controller.signal.aborted) return;
    const localTokens: TokenEvent[] = [];
    const localSse: string[] = [];

    const callbacks = {
      onPhase: (phase: 'sending' | 'prefill' | 'generating') => {
        if (phase === 'generating') setBackdropActivity('decoding');
      },
      onToken: (ev: TokenEvent, fullText: string, rawLine: string) => {
        localTokens.push(ev);
        localSse.push(rawLine);
        setOutput(fullText);
        setTokens([...localTokens]);
        setRawSse([...localSse]);
      },
      onDone: (res: {
        text: string;
        finishReason: 'stop' | 'length' | null;
        ttftMs: number | null;
        generationMs: number;
        totalLatencyMs: number;
        rawEvent: string;
      }) => {
        localSse.push(res.rawEvent);
        setRawSse([...localSse]);
        setOutput(res.text);
        const gen = localTokens.length;
        setStats({
          inputTokens: null,
          generatedTokens: gen,
          totalTokens: null,
          ttftMs: res.ttftMs,
          generationMs: res.generationMs,
          totalLatencyMs: res.totalLatencyMs,
          throughputTokS: res.generationMs > 0 && gen > 0 ? gen / (res.generationMs / 1000) : null,
          finishReason: res.finishReason,
          model: 'Qwen2-0.5B-Instruct',
          device: isLive ? serverMetrics?.device?.toUpperCase() ?? (spaceMode ? 'ZeroGPU' : 'Local Server') : 'Replay (demo/trace.json)',
          precision: isLive ? serverMetrics?.precision?.toUpperCase() ?? (spaceMode ? 'FP16' : 'Server default') : 'FP32 trace',
          temperature: params.temperature,
          topP: params.top_p,
          seed: params.seed,
          source: isLive ? 'live-browser' : 'replay',
          timingNote: spaceMode ? 'Browser timings include GPU queueing and grouped updates.' : isLive ? 'Browser-measured SSE timings.' : 'Replayed verbatim from demo/trace.json.',
        });
        if (gen > 0) {
          setInspectedTokens({ label: prompt, source: isLive ? 'live' : 'replay', tokens: [...localTokens] });
        }
        setRunning(false);
        setBackdropActivity('idle');
        abortRef.current = null;
      },
      onError: (msg: string) => {
        pushToast('Playground run failed', 'error', msg);
        setRunning(false);
        setBackdropActivity('error');
        window.setTimeout(() => setBackdropActivity('idle'), 2000);
        abortRef.current = null;
      },
    };

    if (isLive) await streamGenerate(apiBase, prompt, params, controller.signal, callbacks);
    else await streamRecordedReplay(prompt, controller.signal, callbacks);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        void runInference();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleSaveExperiment = () => {
    const exp: PlaygroundExperiment = {
      id: makeId('exp'),
      name: expName.trim() || `Experiment ${experiments.length + 1}`,
      description: expDesc.trim(),
      tags: expTags.split(',').map((t) => t.trim()).filter(Boolean),
      prompt,
      params: { ...params },
      output,
      tokens,
      rawSse,
      stats,
      lastRunAt: new Date().toISOString(),
    };
    saveExperiment(exp);
    setSaveOpen(false);
    setExpName('');
    setExpDesc('');
    pushToast('Experiment saved locally', 'success', exp.name);
  };

  const openInChat = () => {
    const convId = createConversation(prompt.slice(0, 38));
    appendMessage(convId, { id: makeId('msg'), role: 'user', content: prompt, createdAt: new Date().toISOString() });
    if (output) {
      appendMessage(convId, {
        id: makeId('msg'),
        role: 'assistant',
        content: output,
        createdAt: new Date().toISOString(),
        status: 'completed',
        tokens,
        rawSse,
        stats: stats ?? undefined,
        params: { ...params },
      });
    }
    setActiveSection('chat');
  };

  const comparePair = compareIds
    ? [experiments.find((e) => e.id === compareIds[0]), experiments.find((e) => e.id === compareIds[1])]
    : null;

  const promptLines = prompt.split('\n').length;

  return (
    <div className="h-full overflow-y-auto p-4 md:p-6">
      <div className="mx-auto max-w-[1440px] space-y-4">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2.5">
              <FlaskConical className="h-5 w-5 text-[var(--accent)]" />
              <h1 className="text-[22px] font-semibold tracking-tight">Inference Playground</h1>
              <DataSourceBadge mode={connectionStatus === 'connected' ? 'live' : 'replay'} />
            </div>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              Reproducible prompt editor, live SSE stream inspector, API request snippets, and local experiment history.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="sm" leftIcon={<Save className="h-3.5 w-3.5" />} onClick={() => setSaveOpen(true)}>
              Save Experiment
            </Button>
            {running ? (
              <Button
                variant="destructive"
                size="sm"
                leftIcon={<Square className="h-3.5 w-3.5 fill-current" />}
                onClick={() => {
                  abortRef.current?.abort();
                  setRunning(false);
                  setBackdropActivity('idle');
                }}
              >
                Stop
              </Button>
            ) : (
              <Button
                variant="primary"
                size="sm"
                leftIcon={<Play className="h-3.5 w-3.5 fill-current" />}
                onClick={() => void runInference()}
              >
                Run Inference (Ctrl+Enter)
              </Button>
            )}
          </div>
        </div>

        {/* Main 2-column workspace */}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {/* Prompt Editor */}
          <Card className="flex flex-col space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Prompt Editor</h2>
              <div className="flex items-center gap-1.5">
                <Select
                  ariaLabel="Load example prompt"
                  className="h-7 py-0 w-auto rounded-[6px] text-xs"
                  value=""
                  onChange={(val) => {
                    const hit = RECORDED_RUNS.find((r) => r.prompt === val);
                    if (hit) setPrompt(hit.prompt);
                  }}
                  options={[
                    { value: '', label: 'Load example…' },
                    ...RECORDED_RUNS.map((r) => ({ value: r.prompt, label: r.prompt })),
                  ]}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Toggle line numbers"
                  onClick={() => setLineNumbers((v) => !v)}
                >
                  <Hash className="h-3.5 w-3.5" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  title="Clear prompt"
                  onClick={() => setPrompt('')}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="flex rounded-[10px] border border-[var(--border)] bg-[var(--code-bg)] overflow-hidden">
              {lineNumbers && (
                <div className="select-none border-r border-[var(--border)] bg-[var(--surface-elevated)]/50 px-2.5 py-2.5 text-right font-mono text-[11px] leading-[1.6] text-[var(--text-muted)] tabular-nums">
                  {Array.from({ length: Math.max(8, promptLines) }, (_, i) => (
                    <div key={i}>{i + 1}</div>
                  ))}
                </div>
              )}
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                rows={8}
                placeholder="Enter a single user prompt…"
                className="w-full resize-y bg-transparent p-2.5 font-mono text-[13px] leading-[1.6] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:shadow-none"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
              {publicOrigin && <span>Public demo · Avoid sensitive information in prompts.</span>}
              <span>{prompt.length} chars · ~{estimateTokens(prompt)} est. tokens (max {inputLabel})</span>
              <button
                type="button"
                onClick={() => void navigator.clipboard.writeText(prompt).then(() => pushToast('Prompt copied', 'success'))}
                className="inline-flex items-center gap-1 font-sans hover:text-[var(--text-primary)] cursor-pointer"
              >
                <Copy className="h-3 w-3" /> Copy
              </button>
            </div>

            {/* Inline parameter strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-t border-[var(--border)] pt-3">
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--text-muted)]">Temp</span>
                  <span className="font-mono tabular-nums">{params.temperature.toFixed(1)}</span>
                </div>
                <Slider
                  value={params.temperature}
                  min={0}
                  max={2}
                  step={0.1}
                  ariaLabel="Playground temperature"
                  onChange={(v) => setParams((p) => ({ ...p, temperature: v, preset: 'custom' }))}
                />
              </div>
              <div className={cn('space-y-1', params.temperature === 0 && 'opacity-50')}>
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--text-muted)]">Top-P</span>
                  <span className="font-mono tabular-nums">{params.top_p.toFixed(2)}</span>
                </div>
                <Slider
                  value={params.top_p}
                  min={0.01}
                  max={1}
                  step={0.01}
                  disabled={params.temperature === 0}
                  ariaLabel="Playground Top-P"
                  onChange={(v) => setParams((p) => ({ ...p, top_p: v, preset: 'custom' }))}
                />
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-[var(--text-muted)]">Max Tokens</span>
                  <span className="font-mono tabular-nums">{params.max_new_tokens}</span>
                </div>
                <Slider
                  value={params.max_new_tokens}
                  min={1}
                  max={MAX_OUTPUT_TOKENS}
                  step={1}
                  ariaLabel="Playground max tokens"
                  onChange={(v) => setParams((p) => ({ ...p, max_new_tokens: Math.round(v) }))}
                />
              </div>
              <div className="space-y-1">
                <span className="block text-[11px] text-[var(--text-muted)]">Seed</span>
                <Input
                  type="number"
                  placeholder="null"
                  value={params.seed ?? ''}
                  onChange={(e) =>
                    setParams((p) => ({ ...p, seed: e.target.value === '' ? null : Math.max(0, Math.floor(Number(e.target.value))) }))
                  }
                  className="h-7 px-2 font-mono text-xs tabular-nums"
                />
              </div>
            </div>
          </Card>

          {/* Generated Output */}
          <Card className="flex flex-col space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SegmentedControl<OutputTab>
                size="xs"
                value={outputTab}
                onChange={setOutputTab}
                options={[
                  { value: 'formatted', label: 'Formatted' },
                  { value: 'plain', label: 'Plain' },
                  { value: 'tokens', label: `Tokens (${tokens.length})` },
                  { value: 'sse', label: spaceMode ? 'Normalized SSE' : 'Raw SSE' },
                  { value: 'metadata', label: 'Metadata' },
                ]}
              />
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="xs"
                  disabled={!output}
                  leftIcon={<Download className="h-3 w-3" />}
                  onClick={() => downloadTextFile('infera-output.txt', output)}
                >
                  Export
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  disabled={!output}
                  leftIcon={<MessageSquare className="h-3 w-3" />}
                  onClick={openInChat}
                >
                  Chat
                </Button>
              </div>
            </div>

            <div className="min-h-[210px] max-h-[300px] flex-1 overflow-y-auto rounded-[10px] border border-[var(--border)] bg-[var(--code-bg)] p-3.5">
              {!output && !running ? (
                <div className="flex h-full min-h-[180px] flex-col items-center justify-center text-center text-xs text-[var(--text-muted)]">
                  <Play className="h-6 w-6 mb-2 opacity-40" />
                  <p>Press <strong>Run Inference</strong> or <kbd className="rounded border border-[var(--border)] px-1">Ctrl+Enter</kbd> to stream output.</p>
                </div>
              ) : outputTab === 'formatted' ? (
                <div className="infera-prose text-sm">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>{output}</ReactMarkdown>
                  {running && <span className="ml-1 inline-block h-3.5 w-1.5 bg-[var(--accent)] animate-infera-cursor" />}
                </div>
              ) : outputTab === 'plain' ? (
                <pre className="whitespace-pre-wrap font-mono text-xs text-[var(--text-primary)]">{output}</pre>
              ) : outputTab === 'tokens' ? (
                <div className="flex flex-wrap gap-1.5">
                  {tokens.map((t) => (
                    <span
                      key={t.index}
                      className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border-accent)] bg-[var(--accent-soft)] px-2 py-1 font-mono text-[11px]"
                    >
                      <span className="text-[var(--text-muted)]">{t.token_id}:</span>
                      <span className="text-[var(--text-primary)]">{JSON.stringify(t.text)}</span>
                    </span>
                  ))}
                  {!tokens.length && <span className="text-xs text-[var(--text-muted)]">No SSE token IDs received.</span>}
                </div>
              ) : outputTab === 'sse' ? (
                <pre className="font-mono text-[11.5px] leading-relaxed text-[var(--chart-secondary)] whitespace-pre-wrap">
                  {rawSse.join('\n\n') || 'Waiting for SSE events…'}
                </pre>
              ) : (
                <pre className="font-mono text-[11.5px] text-[var(--text-secondary)]">
                  {stats ? JSON.stringify(stats, null, 2) : 'Run inference to inspect timing and finish metadata.'}
                </pre>
              )}
            </div>

            {/* Compact response metrics strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono tabular-nums">
              {[
                ['Tokens', stats ? String(stats.generatedTokens) : String(tokens.length)],
                ['TTFT', stats?.ttftMs !== null && stats?.ttftMs !== undefined ? `${stats.ttftMs} ms` : '—'],
                ['Latency', stats ? formatDurationMs(stats.totalLatencyMs) : '—'],
                ['Throughput', stats?.throughputTokS ? `${stats.throughputTokS.toFixed(1)} tok/s` : '—'],
              ].map(([k, v]) => (
                <div key={k} className="rounded-[8px] border border-[var(--border)] bg-[var(--surface-elevated)]/60 px-2.5 py-1.5">
                  <span className="block text-[10px] font-sans uppercase tracking-wider text-[var(--text-muted)]">{k}</span>
                  <span className="text-[var(--text-primary)] font-semibold">{v}</span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        {/* Live Request Inspector */}
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">API Request Inspector</h2>
            <SegmentedControl<InspectorTab>
              size="xs"
              value={inspectorTab}
              onChange={setInspectorTab}
              options={[
                { value: 'json', label: 'JSON' },
                { value: 'curl', label: 'cURL' },
                { value: 'python', label: 'Python' },
                { value: 'javascript', label: 'JavaScript' },
                { value: 'raw', label: spaceMode ? 'Normalized SSE' : 'Raw SSE' },
              ]}
            />
          </div>
          {inspectorTab === 'json' && <CodeBlock language="json" code={JSON.stringify(requestBody, null, 2)} />}
          {inspectorTab === 'curl' && <CodeBlock language="bash" code={curlSnippet} />}
          {inspectorTab === 'python' && <CodeBlock language="python" code={pythonSnippet} />}
          {inspectorTab === 'javascript' && <CodeBlock language="javascript" code={jsSnippet} />}
          {inspectorTab === 'raw' && (
            <CodeBlock
              language="text"
              code={rawSse.length ? rawSse.join('\n\n') : '# Execute a run to capture live or replayed SSE frames.'}
            />
          )}
        </Card>

        {/* Saved Experiments */}
        <Card className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold">Saved Experiments</h2>
              <Badge tone="neutral">{experiments.length}</Badge>
            </div>
            {experiments.length >= 2 && (
              <Button
                variant="secondary"
                size="xs"
                leftIcon={<GitCompare className="h-3.5 w-3.5" />}
                onClick={() => setCompareIds([experiments[0].id, experiments[1].id])}
              >
                Compare Latest Two
              </Button>
            )}
          </div>
          {experiments.length === 0 ? (
            <p className="py-4 text-center text-xs text-[var(--text-muted)]">
              No experiments saved yet. Run a prompt and click <strong>Save Experiment</strong> (stored locally in browser).
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {experiments.map((exp) => (
                <div
                  key={exp.id}
                  className="rounded-[10px] border border-[var(--border)] bg-[var(--surface-elevated)]/65 p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{exp.name}</p>
                      <p className="truncate text-[11px] text-[var(--text-muted)]">{exp.description || exp.prompt}</p>
                    </div>
                    <button
                      type="button"
                      aria-label={`Delete ${exp.name}`}
                      onClick={() => deleteExperiment(exp.id)}
                      className="text-[var(--text-muted)] hover:text-[var(--error)] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {exp.tags.map((tag) => (
                      <Badge key={tag} tone="accent">{tag}</Badge>
                    ))}
                  </div>
                  <p className="font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
                    T={exp.params.temperature} · P={exp.params.top_p} · max={exp.params.max_new_tokens} · seed={exp.params.seed ?? 'null'}
                  </p>
                  <div className="flex gap-1.5 pt-1">
                    <Button
                      variant="secondary"
                      size="xs"
                      leftIcon={<ArrowRight className="h-3 w-3" />}
                      onClick={() => {
                        setPrompt(exp.prompt);
                        setParams(exp.params);
                        setOutput(exp.output);
                        setTokens(exp.tokens);
                        setRawSse(exp.rawSse);
                        setStats(exp.stats);
                        pushToast(`Loaded "${exp.name}"`, 'info');
                      }}
                    >
                      Load
                    </Button>
                    <Button
                      variant="ghost"
                      size="xs"
                      onClick={() => {
                        downloadTextFile(`${exp.name.replace(/\s+/g, '-')}.json`, JSON.stringify(exp, null, 2), 'application/json');
                      }}
                    >
                      Export
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Save Experiment Modal */}
      <Modal
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        title="Save Playground Experiment"
        maxWidth="max-w-md"
        footer={
          <>
            <Button variant="ghost" size="sm" onClick={() => setSaveOpen(false)}>Cancel</Button>
            <Button variant="primary" size="sm" onClick={handleSaveExperiment}>Save Locally</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Name</label>
            <Input value={expName} onChange={(e) => setExpName(e.target.value)} placeholder="e.g., France Greedy Baseline" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Description</label>
            <TextArea rows={2} value={expDesc} onChange={(e) => setExpDesc(e.target.value)} placeholder="Optional notes on temperature, seed, or output quality…" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">Tags (comma separated)</label>
            <Input value={expTags} onChange={(e) => setExpTags(e.target.value)} />
          </div>
        </div>
      </Modal>

      {/* Compare Two Experiments Modal */}
      <Modal
        open={!!comparePair}
        onClose={() => setCompareIds(null)}
        title="Side-by-Side Experiment Comparison"
        maxWidth="max-w-4xl"
      >
        {comparePair && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {comparePair.map((exp, i) =>
              exp ? (
                <div key={exp.id} className="rounded-[12px] border border-[var(--border)] bg-[var(--surface)]/70 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold">{exp.name}</h3>
                    <Badge tone={i === 0 ? 'accent' : 'teal'}>Run {i + 1}</Badge>
                  </div>
                  <p className="font-mono text-[11px] text-[var(--text-muted)]">
                    T={exp.params.temperature} · P={exp.params.top_p} · max={exp.params.max_new_tokens} · seed={exp.params.seed ?? 'null'}
                  </p>
                  <pre className="rounded bg-[var(--code-bg)] p-2.5 font-mono text-[11.5px] whitespace-pre-wrap text-[var(--text-secondary)]">
                    {exp.prompt}
                  </pre>
                  <div className="rounded bg-[var(--code-bg)] p-2.5 text-xs text-[var(--text-primary)] whitespace-pre-wrap max-h-60 overflow-y-auto">
                    {exp.output || '(no output captured)'}
                  </div>
                </div>
              ) : null
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
