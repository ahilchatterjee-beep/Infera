import { useState } from 'react';
import { AnimatedNeuralBackdrop } from './components/backdrop/AnimatedNeuralBackdrop';
import { GenerationDrawer } from './components/layout/GenerationDrawer';
import { Sidebar } from './components/layout/Sidebar';
import { StatusBar } from './components/layout/StatusBar';
import { TopBar } from './components/layout/TopBar';
import { CommandPalette } from './components/overlays/CommandPalette';
import { ShortcutsModal } from './components/overlays/ShortcutsModal';
import { CockpitCanopyFrame } from './components/orbital/CockpitCanopyFrame';
import { RightSpatialHud } from './components/orbital/RightSpatialHud';
import { BenchmarksPage } from './pages/BenchmarksPage';
import { ChatPage } from './pages/ChatPage';
import { DashboardPage } from './pages/DashboardPage';
import { EngineVizPage } from './pages/EngineVizPage';
import { PlaygroundPage } from './pages/PlaygroundPage';
import { SettingsPage } from './pages/SettingsPage';
import { TokenInspectorPage } from './pages/TokenInspectorPage';
import { InferaProvider, useInfera } from './state/store';

function InferaShell() {
  const { activeSection, resolvedTheme, settings, backdropActivity } = useInfera();
  const [showCore, setShowCore] = useState(true);
  const [showWings, setShowWings] = useState(true);
  const [fxSpeed, setFxSpeed] = useState(1.0);

  const renderSection = () => {
    switch (activeSection) {
      case 'chat':
        return <ChatPage showCore={showCore} speedMultiplier={fxSpeed} onChangeSpeed={setFxSpeed} />;
      case 'playground':
        return <PlaygroundPage />;
      case 'dashboard':
        return <DashboardPage />;
      case 'engine':
        return <EngineVizPage />;
      case 'benchmarks':
        return <BenchmarksPage />;
      case 'tokens':
        return <TokenInspectorPage />;
      case 'settings':
        return <SettingsPage />;
    }
  };

  return (
    <div className="infera-perspective-stage relative flex h-full w-full overflow-hidden">
      <AnimatedNeuralBackdrop
        theme={resolvedTheme}
        enabled={settings.backdropEnabled}
        intensity={Math.max(settings.backdropIntensity, 0)}
        speedMultiplier={fxSpeed}
        reducedMotion={settings.reducedMotion}
        activity={backdropActivity}
      />
      <CockpitCanopyFrame theme={resolvedTheme} />

      <Sidebar />

      <div className="relative z-10 flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          showCore={showCore}
          onToggleCore={() => setShowCore((v) => !v)}
          showWings={showWings}
          onToggleWings={() => setShowWings((v) => !v)}
        />
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <main className="min-w-0 flex-1 overflow-hidden">{renderSection()}</main>
          {activeSection === 'chat' && showWings && <RightSpatialHud speedMultiplier={fxSpeed} />}
          <GenerationDrawer />
        </div>
        <StatusBar />
      </div>

      <CommandPalette />
      <ShortcutsModal />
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
