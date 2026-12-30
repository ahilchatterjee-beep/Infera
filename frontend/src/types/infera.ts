export type NavSection =
  | 'chat'
  | 'playground'
  | 'dashboard'
  | 'engine'
  | 'benchmarks'
  | 'tokens'
  | 'settings';

export type ThemeMode = 'dark' | 'light' | 'system';
export type DensityMode = 'compact' | 'comfortable';
export type DataSourceMode = 'live' | 'replay' | 'simulated' | 'historical' | 'future' | 'unavailable';
export type ConnectionStatus = 'connected' | 'checking' | 'disconnected' | 'demo';

export type BackdropActivity = 'retrieving' | 'waiting' | 'replay' | 'idle' | 'prefill' | 'decoding' | 'error';

export type GenerationPresetId = 'default' | 'precise' | 'balanced' | 'creative' | 'deterministic' | 'custom';

export interface GenerationParams {
  max_new_tokens: number;
  temperature: number;
  top_p: number;
  seed: number | null;
  lockSeed?: boolean;
  preset: GenerationPresetId;
}

export interface TokenEvent {
  index: number;
  token_id: number;
  text: string;
  timestampMs: number;
  deltaMs: number;
  cumulativeMs: number;
}

export interface ResponseStats {
  inputTokens: number | null;
  generatedTokens: number;
  totalTokens: number | null;
  ttftMs: number | null;
  generationMs: number;
  totalLatencyMs: number;
  throughputTokS: number | null;
  finishReason: 'stop' | 'length' | 'cancelled' | 'error' | null;
  model: string;
  device: string;
  precision: string;
  temperature: number;
  topP: number;
  seed: number | null;
  source: 'live-browser' | 'replay';
  timingNote: string;
}

export type MessageStatus =
  | 'idle'
  | 'sending'
  | 'queued'
  | 'prefill'
  | 'generating'
  | 'completed'
  | 'stopped'
  | 'length'
  | 'error'
  | 'disconnected';

export interface ChatMessage {
  imageEvidence?: import('../api/vision').VisualEvidence;
  imageContext?: ReturnType<typeof import('../api/vision').selectVisual>;
  trace?: import('../api/execution').Trace;
  contextualQuery?: string;
  searchDisabled?: boolean;
  autoSearchReason?: string;
  searchMode?: import('../api/retrieval').SearchMode;
  sources?: import('../api/retrieval').Passage[];
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  status?: MessageStatus;
  errorMessage?: string;
  technicalError?: string;
  feedback?: 'like' | 'dislike' | null;
  tokens?: TokenEvent[];
  stats?: ResponseStats;
  params?: GenerationParams;
  rawSse?: string[];
}

export interface Conversation {
  id: string;
  title: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  draft?: string;
}

export interface ServerMetrics {
  device?: string;
  precision?: string;
  queue_length: number;
  active_requests: number;
  completed: number;
  failed: number;
  cancelled: number;
  generated_tokens: number;
  tokens_per_second: number;
  mean_ttft_seconds: number | null;
}

export interface PlaygroundExperiment {
  id: string;
  name: string;
  description: string;
  tags: string[];
  prompt: string;
  params: GenerationParams;
  output: string;
  tokens: TokenEvent[];
  rawSse: string[];
  stats: ResponseStats | null;
  lastRunAt: string;
}

export interface AppSettings {
  searchPreference: import('../api/searchDecision').SearchPreference;
  theme: ThemeMode;
  fontScale: number;
  chatMaxWidth: 'narrow' | 'standard' | 'wide';
  density: DensityMode;
  reducedMotion: boolean;
  backdropEnabled: boolean;
  backdropIntensity: number; // 0..100
  showTimestamps: boolean;
  showResponseStats: boolean;
  showStatusBar: boolean;
  autoNameConversations: boolean;
  confirmDelete: boolean;
  defaultLanding: NavSection;
  backendUrl: string;
  useDevProxy: boolean;
  requestTimeoutMs: number;
  autoReconnect: boolean;
  retryIntervalMs: number;
  saveHistoryLocally: boolean;
  defaultParams: GenerationParams;
}

export interface CustomPreset {
  id: string;
  name: string;
  temperature: number;
  top_p: number;
  max_new_tokens: number;
  seed: number | null;
}

export interface TelemetrySample {
  timestamp: number;
  label: string;
  lifetimeTokS: number;
  rollingTokS: number;
  activeRequests: number;
  queueLength: number;
  meanTtftMs: number | null;
  completed: number;
  failed: number;
  cancelled: number;
  generatedTokens: number;
  source: 'live' | 'replay' | 'simulated';
}
