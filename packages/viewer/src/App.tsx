import { AppStateProvider } from './hooks/useAppState';
import { useBootData } from './hooks/useBootData';
import { Header } from './components/Header';
import { FilterPanel } from './components/FilterPanel';
import { GraphCanvas } from './components/GraphCanvas';
import { DetailPanel } from './components/DetailPanel';
import { StatusBar } from './components/StatusBar';
import { PipelineDebugPage } from './components/PipelineDebugPage';
import { TextbookTreePage } from './components/TextbookTreePage';
import { GraphSearchPanel } from './components/GraphSearchPanel';
import { PgAdminPage } from './components/PgAdminPage';
import { useAppState } from './hooks/useAppState';
import { PUBLIC_ARTIFACT_MODE } from './lib/runtime';
import { TextbookReader } from './components/TextbookReader';
import { useState } from 'react';
import { Filter } from '@/lib/lucide-icons';
import { GraphWelcome } from './components/GraphWelcome';

function AppContent() {
  useBootData();
  const { workspace, selectedSourceKey, textbookReaderTarget, closeTextbookReader } = useAppState();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [exploring, setExploring] = useState(false);

  return (
    <div className="okm-app-shell flex h-screen flex-col overflow-hidden text-text-primary">
      <Header showGraphSearch={exploring} />
      {new URLSearchParams(window.location.search).get('ui') === 'legacy' && <a className="legacy-return" href={`${window.location.pathname}?${new URLSearchParams({ source: selectedSourceKey || 'main' })}`}>返回新版</a>}
      {workspace === 'pipeline' ? (
        <PipelineDebugPage />
      ) : workspace === 'pg' ? (
        <PgAdminPage key={selectedSourceKey || 'main'} />
      ) : workspace === 'textbook' ? (
        <TextbookTreePage />
      ) : !exploring ? (
        <GraphWelcome onExplore={() => setExploring(true)} />
      ) : (
        <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden lg:flex-row">
          {filtersOpen && <FilterPanel onClose={() => setFiltersOpen(false)} />}
          <div className="relative order-1 min-h-[220px] min-w-0 flex-1 sm:min-h-[320px] lg:order-none lg:min-h-0">
            <GraphCanvas />
            <button type="button" onClick={() => setExploring(false)} className="okm-home-toggle">← 知识探索</button>
            {!filtersOpen && (
              <button type="button" onClick={() => setFiltersOpen(true)} className="okm-filter-toggle" aria-label="打开图谱筛选">
                <Filter className="h-4 w-4" /> 筛选
              </button>
            )}
            {!PUBLIC_ARTIFACT_MODE && <GraphSearchPanel />}
          </div>
          <DetailPanel />
        </main>
      )}
      <StatusBar />
      {selectedSourceKey && textbookReaderTarget && (
        <TextbookReader
          sourceKey={selectedSourceKey}
          target={textbookReaderTarget}
          onClose={closeTextbookReader}
        />
      )}
    </div>
  );
}

export function App() {
  return (
    <AppStateProvider>
      <AppContent />
    </AppStateProvider>
  );
}
