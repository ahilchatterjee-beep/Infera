import { AnimatedNeuralBackdrop } from './components/backdrop/AnimatedNeuralBackdrop';
import { GenerationDrawer } from './components/layout/GenerationDrawer';
import { Sidebar } from './components/layout/Sidebar';
import { StatusBar } from './components/layout/StatusBar';
import { TopBar } from './components/layout/TopBar';
import { Card, DataSourceBadge } from './components/ui';
import { ChatPage } from './pages/ChatPage';
import { InferaProvider, useInfera } from './state/store';

function PlaceholderSection({ title, issue }: { title: string; issue: string }) {
  return (
    <div className="h-full overflow-y-auto p-6 md:p-10">
      <Card className="mx-auto max-w-2xl space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">{title}</h2>
          <DataSourceBadge mode="future" />
        </div>
        <p className="text-sm text-[var(--text-secondary)]">
          Implemented in the next stacked branch ({issue}).
        </p>
      </Card>
    </div>
  );
}

function InferaShell() {
  const { activeSection, resolvedTheme, settings, backdropActivity } = useInfera();

  const renderSection = () => {
    switch (activeSection) {
      case 'chat':
        return <ChatPage />;
      case 'playground':
        return <PlaceholderSection title="Inference Playground" issue="feature/21-infera-playground · #50" />;
      case 'dashboard':
        return <PlaceholderSection title="Inference Dashboard" issue="feature/22-infera-dashboard · #51" />;
      case 'engine':
        return <PlaceholderSection title="Engine Visualization" issue="feature/23-infera-engine-viz · #52" />;
      case 'benchmarks':
        return <PlaceholderSection title="Benchmarks & Comparisons" issue="feature/24-infera-benchmarks-and-tokens · #53" />;
      case 'tokens':
        return <PlaceholderSection title="Token Inspector" issue="feature/24-infera-benchmarks-and-tokens · #53" />;
      case 'settings':
        return <PlaceholderSection title="Settings" issue="feature/25-infera-settings-overlays-and-responsive · #54" />;
    }
  };

  return (
    <div className="relative flex h-full w-full overflow-hidden">
      <AnimatedNeuralBackdrop
        theme={resolvedTheme}
        enabled={settings.backdropEnabled}
        intensity={settings.backdropIntensity}
        reducedMotion={settings.reducedMotion}
        activity={backdropActivity}
      />

      <Sidebar />

      <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar />
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <main className="min-w-0 flex-1 overflow-hidden">{renderSection()}</main>
          <GenerationDrawer />
        </div>
        <StatusBar />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <InferaProvider>
      <InferaShell />
    </InferaProvider>
  );
}
