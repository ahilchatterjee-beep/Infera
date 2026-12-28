import { useState } from 'react';
import { Moon, Sparkles, Sun } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CodeBlock,
  DataSourceBadge,
  DeviceBadge,
  InferaLogo,
  SearchInput,
  SegmentedControl,
  Slider,
  Switch,
  useToast,
} from './components/ui';

/**
 * Phase 18 bootstrap screen: verifies Design System foundations, tokens, logo,
 * dark/light parity, and reusable UI primitives before wiring the full shell.
 */
export default function App() {
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');
  const [temp, setTemp] = useState(0.7);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'tokens' | 'components' | 'contract'>('tokens');
  const [enabled, setEnabled] = useState(true);
  const { pushToast } = useToast();

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.setAttribute('data-theme', next);
  };

  return (
    <div className="h-full overflow-y-auto bg-[var(--bg)] text-[var(--text-primary)] p-6 md:p-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-5">
          <div className="flex items-center gap-3.5">
            <InferaLogo size={44} glow />
            <div>
              <h1 className="text-[26px] font-semibold tracking-tight leading-tight">Infera</h1>
              <p className="text-xs uppercase tracking-[0.16em] text-[var(--text-muted)]">
                Local LLM Inference Platform · Design System Foundations
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <DeviceBadge device="Qwen2-0.5B-Instruct" precision="FP16 / FP32" />
            <Button
              variant="secondary"
              size="sm"
              leftIcon={theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              onClick={toggleTheme}
            >
              {theme === 'dark' ? 'Light theme' : 'Dark theme'}
            </Button>
          </div>
        </header>

        <SegmentedControl
          value={tab}
          onChange={setTab}
          options={[
            { value: 'tokens', label: 'Color & Typography' },
            { value: 'components', label: 'Core Components' },
            { value: 'contract', label: 'Backend Contract' },
          ]}
        />

        {tab === 'tokens' && (
          <div className="grid gap-4 md:grid-cols-3">
            {[
              ['Background', '--bg'],
              ['Sidebar', '--sidebar'],
              ['Surface', '--surface'],
              ['Primary Accent', '--accent'],
              ['Teal Secondary', '--chart-secondary'],
              ['Success', '--success'],
              ['Warning', '--warning'],
              ['Error', '--error'],
              ['Info', '--info'],
            ].map(([name, token]) => (
              <Card key={token} className="flex items-center gap-3">
                <div
                  className="h-10 w-10 rounded-[8px] border border-[var(--border-strong)] shrink-0"
                  style={{ background: `var(${token})` }}
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium">{name}</p>
                  <p className="font-mono text-xs text-[var(--text-muted)]">{token}</p>
                </div>
              </Card>
            ))}
          </div>
        )}

        {tab === 'components' && (
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="space-y-4">
              <h2 className="text-[16px] font-semibold">Buttons & Badges</h2>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Sparkles className="h-3.5 w-3.5" />}
                  onClick={() => pushToast('Primary action triggered', 'success', 'Infera UI primitives ready.')}
                >
                  Run Inference
                </Button>
                <Button variant="secondary" size="sm">Secondary</Button>
                <Button variant="tertiary" size="sm">Tertiary</Button>
                <Button variant="ghost" size="sm">Ghost</Button>
                <Button variant="destructive" size="sm">Delete</Button>
                <Button variant="secondary" size="sm" loading>Loading</Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <DataSourceBadge mode="live" />
                <DataSourceBadge mode="replay" />
                <DataSourceBadge mode="historical" />
                <DataSourceBadge mode="simulated" />
                <DataSourceBadge mode="future" />
                <Badge tone="neutral">8 slots</Badge>
              </div>
            </Card>
            <Card className="space-y-4">
              <h2 className="text-[16px] font-semibold">Interactive Controls</h2>
              <SearchInput value={query} onChange={setQuery} placeholder="Search conversations…" shortcutHint="Ctrl+K" />
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-[var(--text-secondary)]">
                  <span>Temperature</span>
                  <span className="font-mono tabular-nums">{temp.toFixed(2)}</span>
                </div>
                <Slider value={temp} min={0} max={2} step={0.1} onChange={setTemp} ariaLabel="Temperature" />
              </div>
              <Switch
                checked={enabled}
                onChange={setEnabled}
                label="Animated neural backdrop"
                description="Will be wired in Phase 19."
              />
            </Card>
          </div>
        )}

        {tab === 'contract' && (
          <Card>
            <h2 className="text-[16px] font-semibold mb-1">Verified `POST /generate` SSE Payload</h2>
            <p className="text-xs text-[var(--text-secondary)] mb-2">
              Populated verbatim from <code className="font-mono">demo/trace.json</code>.
            </p>
            <CodeBlock
              language="json"
              code={`[
  {"token_id": 785, "text": "The"},
  {"token_id": 6722, "text": " capital"},
  {"token_id": 315, "text": " of"},
  {"token_id": 9625, "text": " France"},
  {"token_id": 374, "text": " is"},
  {"token_id": 12095, "text": " Paris"},
  {"token_id": 13, "text": "."}
]`}
            />
          </Card>
        )}
      </div>
    </div>
  );
}
