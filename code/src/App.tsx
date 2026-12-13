import { useState, useMemo, useCallback, useEffect } from 'react';
import {
  Menu,
  Search,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import type { Catalog, Collection, ModulePayload, ModuleSummary, Topic } from './types';
import { useStudyProgress } from './hooks/useStudyProgress';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { TopicOverview } from './components/TopicOverview';
import { ModuleViewer } from './components/ModuleViewer';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { GoogleTranslate } from './components/GoogleTranslate';
import { CommandsView } from './components/CommandsView';
import { PortsView } from './components/PortsView';

type ModuleTab = 'notes' | 'scenarios' | 'qa' | 'mcq';

type RouteState =
  | { view: 'home' }
  | { view: 'commands' }
  | { view: 'ports' }
  | { view: 'topic'; collectionId: string; topicId: string }
  | { view: 'module'; moduleId: string; tab?: ModuleTab; itemId?: string; anchor?: string };

function parseHashRoute(): RouteState {
  const hash = window.location.hash;
  if (hash === '#/commands' || hash.startsWith('#/commands?')) {
    return { view: 'commands' };
  }
  if (hash === '#/ports' || hash.startsWith('#/ports?')) {
    return { view: 'ports' };
  }
  if (hash.startsWith('#/module/')) {
    const raw = hash.slice('#/module/'.length);
    const qIdx = raw.indexOf('?');
    const rawModuleId = qIdx === -1 ? raw : raw.slice(0, qIdx);
    const rawQuery = qIdx === -1 ? '' : raw.slice(qIdx + 1);
    const moduleId = decodeURIComponent(rawModuleId);
    if (moduleId) {
      const params = new URLSearchParams(rawQuery);
      const tabParam = params.get('tab');
      const tab: ModuleTab | undefined =
        tabParam === 'notes' || tabParam === 'scenarios' || tabParam === 'qa' || tabParam === 'mcq'
          ? tabParam
          : undefined;
      const itemId = params.get('item') || undefined;
      const anchor = params.get('anchor') || undefined;
      return { view: 'module', moduleId, tab, itemId, anchor };
    }
  }
  if (hash.startsWith('#/topic/')) {
    const rest = hash.slice('#/topic/'.length);
    const [collectionId, topicId] = rest.split('/').map(decodeURIComponent);
    if (collectionId && topicId) return { view: 'topic', collectionId, topicId };
  }
  return { view: 'home' };
}

export function App() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [catalogError, setCatalogError] = useState('');
  const [route, setRoute] = useState<RouteState>(parseHashRoute);
  const [focusItemId, setFocusItemId] = useState<string | null>(() => {
    const r = parseHashRoute();
    return r.view === 'module' ? r.itemId ?? null : null;
  });
  const [initialModuleTab, setInitialModuleTab] = useState<ModuleTab | null>(() => {
    const r = parseHashRoute();
    return r.view === 'module' ? r.tab ?? null : null;
  });
  const [focusAnchor, setFocusAnchor] = useState<string | null>(() => {
    const r = parseHashRoute();
    return r.view === 'module' ? r.anchor ?? null : null;
  });
  const [focusNonce, setFocusNonce] = useState(0);
  const [moduleData, setModuleData] = useState<ModulePayload | null>(null);
  const [moduleLoading, setModuleLoading] = useState(false);
  const [moduleError, setModuleError] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const {
    mastered,
    flagged,
    mcqChoices,
    recentModuleIds,
    toggleMastered,
    toggleFlagged,
    setMcqChoice,
    resetModuleMcqs,
    recordRecentModule,
    masteredCount,
    flaggedCount,
  } = useStudyProgress();

  useEffect(() => {
    fetch('./data/catalog.json')
      .then((res) => {
        if (!res.ok) throw new Error('Could not load static Q&A catalog');
        return res.json() as Promise<Catalog>;
      })
      .then((data) => setCatalog(data))
      .catch((err) =>
        setCatalogError(err instanceof Error ? err.message : 'Failed to load catalog')
      );
  }, []);

  const { orderedModules, moduleLookup, topicLookup } = useMemo(() => {
    const list: ModuleSummary[] = [];
    const lookup: Record<
      string,
      { module: ModuleSummary; topic: Topic; collection: Collection; index: number }
    > = {};
    const tLookup: Record<string, { collection: Collection; topic: Topic }> = {};

    if (!catalog) {
      return { orderedModules: list, moduleLookup: lookup, topicLookup: tLookup };
    }

    for (const col of catalog.collections) {
      for (const topic of col.topics) {
        tLookup[`${col.id}-${topic.id}`] = { collection: col, topic };
        for (const mod of topic.modules) {
          lookup[mod.id] = { module: mod, topic, collection: col, index: list.length };
          list.push(mod);
        }
      }
    }
    return { orderedModules: list, moduleLookup: lookup, topicLookup: tLookup };
  }, [catalog]);

  useEffect(() => {
    const onHashChange = () => {
      const nextRoute = parseHashRoute();
      setRoute(nextRoute);
      if (nextRoute.view === 'module') {
        setFocusItemId(nextRoute.itemId ?? null);
        setInitialModuleTab(nextRoute.tab ?? null);
        setFocusAnchor(nextRoute.anchor ?? null);
      } else {
        setFocusItemId(null);
        setInitialModuleTab(null);
        setFocusAnchor(null);
      }
      setFocusNonce((n) => n + 1);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setSidebarCollapsed(true);
      } else {
        await document.exitFullscreen();
        setSidebarCollapsed(false);
      }
    } catch {
      setSidebarCollapsed((prev) => !prev);
    }
  }, []);

  const activeModuleId = route.view === 'module' ? route.moduleId : null;
  const activeTopicKey =
    route.view === 'topic' ? `${route.collectionId}-${route.topicId}` : null;

  useEffect(() => {
    if (!activeModuleId || !catalog) {
      setModuleData(null);
      setModuleError('');
      return;
    }

    const entry = moduleLookup[activeModuleId];
    if (!entry) {
      setModuleError(`Module "${activeModuleId}" was not found in the catalog.`);
      setModuleData(null);
      return;
    }

    let cancelled = false;
    setModuleLoading(true);
    setModuleError('');

    fetch(`./${entry.module.dataFile}`)
      .then((res) => {
        if (!res.ok) throw new Error('Failed to fetch module content');
        return res.json() as Promise<ModulePayload>;
      })
      .then((data) => {
        if (cancelled) return;
        setModuleData(data);
        setModuleLoading(false);
        recordRecentModule(activeModuleId);
        if (!window.location.hash.includes('item=') && !window.location.hash.includes('anchor=')) {
          window.scrollTo({ top: 0, behavior: 'auto' });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setModuleError(err instanceof Error ? err.message : 'Unable to load module');
        setModuleLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeModuleId, catalog, moduleLookup, recordRecentModule]);

  const navigateHome = useCallback(() => {
    window.location.hash = '#/';
    setRoute({ view: 'home' });
    setFocusItemId(null);
    setInitialModuleTab(null);
    setFocusAnchor(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigateToCommands = useCallback(() => {
    window.location.hash = '#/commands';
    setRoute({ view: 'commands' });
    setFocusItemId(null);
    setInitialModuleTab(null);
    setFocusAnchor(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigateToPorts = useCallback(() => {
    window.location.hash = '#/ports';
    setRoute({ view: 'ports' });
    setFocusItemId(null);
    setInitialModuleTab(null);
    setFocusAnchor(null);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigateToTopic = useCallback((collectionId: string, topicId: string) => {
    setFocusItemId(null);
    setInitialModuleTab(null);
    setFocusAnchor(null);
    setRoute({ view: 'topic', collectionId, topicId });
    window.location.hash = `#/topic/${encodeURIComponent(collectionId)}/${encodeURIComponent(topicId)}`;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const navigateToModule = useCallback(
    (
      moduleId: string,
      itemId: string | null = null,
      tab: ModuleTab | null = null
    ) => {
      setFocusItemId(itemId);
      setInitialModuleTab(tab);
      setFocusAnchor(null);
      setFocusNonce((n) => n + 1);
      setRoute({ view: 'module', moduleId, tab: tab ?? undefined, itemId: itemId ?? undefined });
      const params = new URLSearchParams();
      if (tab) params.set('tab', tab);
      if (itemId) params.set('item', itemId);
      const qs = params.toString();
      window.location.hash = `#/module/${encodeURIComponent(moduleId)}${qs ? `?${qs}` : ''}`;
    },
    []
  );

  if (catalogError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#f5f7fa] text-slate-900">
        <div className="max-w-md w-full rounded-2xl bg-white border border-rose-200 p-6 text-center space-y-3 shadow-xs">
          <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
          <h1 className="text-lg font-bold">Failed to Load Study Data</h1>
          <p className="text-sm text-slate-600">{catalogError}</p>
        </div>
      </div>
    );
  }

  if (!catalog) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f5f7fa] text-slate-600">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          <span>Loading Workspace...</span>
        </div>
      </div>
    );
  }

  const currentModuleLookup = activeModuleId ? moduleLookup[activeModuleId] : undefined;
  const currentTopicLookup = activeTopicKey
    ? topicLookup[activeTopicKey]
    : currentModuleLookup
    ? { collection: currentModuleLookup.collection, topic: currentModuleLookup.topic }
    : undefined;

  const prevModule =
    currentModuleLookup && currentModuleLookup.index > 0
      ? orderedModules[currentModuleLookup.index - 1]
      : null;
  const nextModule =
    currentModuleLookup && currentModuleLookup.index < orderedModules.length - 1
      ? orderedModules[currentModuleLookup.index + 1]
      : null;

  return (
    <div className="min-h-dvh flex bg-[#f5f7fa] text-slate-900 overflow-x-clip">
      <Sidebar
        catalog={catalog}
        activeModuleId={activeModuleId}
        activeTopicKey={activeTopicKey}
        activeTopPage={
          route.view === 'commands' ? 'commands' : route.view === 'ports' ? 'ports' : null
        }
        collapsedDesktop={sidebarCollapsed}
        onSelectHome={navigateHome}
        onSelectCommands={navigateToCommands}
        onSelectPorts={navigateToPorts}
        onSelectTopic={navigateToTopic}
        onSelectModule={(id) => navigateToModule(id)}
        isOpenMobile={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean White ERP Top Bar */}
        <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 text-sm">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open curriculum menu"
              className="lg:hidden p-2 -ml-1 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Show sidebar' : 'Hide sidebar for wider view'}
              title={sidebarCollapsed ? 'Show sidebar' : 'Expand content width'}
              className="hidden lg:inline-flex p-1.5 -ml-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={navigateHome}
              className="font-medium text-slate-500 hover:text-slate-900 transition-colors cursor-pointer shrink-0"
            >
              Workspace
            </button>

            {route.view === 'commands' && (
              <>
                <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                <span className="font-semibold text-slate-900 truncate">
                  Commands &amp; Flags
                </span>
              </>
            )}

            {route.view === 'ports' && (
              <>
                <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                <span className="font-semibold text-slate-900 truncate">
                  Network Ports
                </span>
              </>
            )}

            {currentTopicLookup && (
              <>
                <ChevronRight className="w-4 h-4 text-slate-300 shrink-0" />
                <button
                  type="button"
                  onClick={() =>
                    navigateToTopic(
                      currentTopicLookup.collection.id,
                      currentTopicLookup.topic.id
                    )
                  }
                  className={`truncate transition-colors cursor-pointer ${
                    currentModuleLookup
                      ? 'font-medium text-slate-600 hover:text-blue-600 hidden sm:inline'
                      : 'font-semibold text-slate-900'
                  }`}
                >
                  {currentTopicLookup.topic.title}
                </button>
              </>
            )}

            {currentModuleLookup && (
              <>
                <ChevronRight className="w-4 h-4 text-slate-300 shrink-0 hidden sm:inline" />
                <span className="font-semibold text-slate-900 truncate">
                  {currentModuleLookup.module.title}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <GoogleTranslate />

            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search all questions"
              className="flex items-center justify-center gap-2 px-2.5 sm:px-3 py-1.5 min-h-[36px] min-w-[36px] rounded-lg bg-slate-50 border border-slate-200 hover:border-slate-300 hover:bg-slate-100/70 text-xs text-slate-600 transition-colors cursor-pointer"
            >
              <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Search...</span>
              <kbd className="notranslate hidden md:inline-block px-1.5 py-0.5 text-[10px] rounded bg-white border border-slate-200 text-slate-500 font-mono" translate="no">
                Ctrl K
              </kbd>
            </button>

            <div
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-semibold tabular-nums"
              title="Total questions completed"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{masteredCount}</span>
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? 'Exit full screen' : 'Enter full screen reading mode'}
              title={isFullscreen ? 'Exit full screen' : 'Full screen reading mode'}
              className="hidden sm:inline-flex p-1.5 rounded-lg bg-slate-50 border border-slate-200 hover:border-slate-300 hover:bg-slate-100 text-slate-600 hover:text-slate-900 transition-colors cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        </header>

        {/* Main Workspace */}
        <main
          key={
            route.view === 'home'
              ? 'home'
              : route.view === 'commands'
              ? 'commands'
              : route.view === 'ports'
              ? 'ports'
              : route.view === 'topic'
              ? `topic-${route.collectionId}-${route.topicId}`
              : `mod-${route.moduleId}`
          }
          className="flex-1 min-w-0"
        >
          {route.view === 'home' ? (
            <Dashboard
              catalog={catalog}
              masteredCount={masteredCount}
              flaggedCount={flaggedCount}
              recentModuleIds={recentModuleIds}
              moduleLookup={moduleLookup}
              onSelectTopic={navigateToTopic}
              onSelectModule={(id) => navigateToModule(id)}
              onOpenSearch={() => setSearchOpen(true)}
            />
          ) : route.view === 'commands' ? (
            <CommandsView />
          ) : route.view === 'ports' ? (
            <PortsView />
          ) : route.view === 'topic' ? (
            currentTopicLookup ? (
              <TopicOverview
                collectionTitle={currentTopicLookup.collection.title}
                topic={currentTopicLookup.topic}
                mastered={mastered}
                flagged={flagged}
                mcqChoices={mcqChoices}
                onSelectModule={(id, tab) => navigateToModule(id, null, tab || null)}
                onSelectMcqOption={setMcqChoice}
                onToggleFlagged={toggleFlagged}
                onResetTopicMcqs={resetModuleMcqs}
              />
            ) : (
              <div className="max-w-xl mx-auto mt-12 p-6 rounded-2xl bg-white border border-rose-200 text-center space-y-3 shadow-xs">
                <AlertCircle className="w-7 h-7 text-rose-600 mx-auto" />
                <p className="text-sm text-slate-600">Topic not found.</p>
                <button
                  type="button"
                  onClick={navigateHome}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 cursor-pointer"
                >
                  Back to Overview
                </button>
              </div>
            )
          ) : moduleLoading ? (
            <div className="p-16 flex items-center justify-center gap-2.5 text-sm text-slate-500">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
              <span>Loading module...</span>
            </div>
          ) : moduleError ? (
            <div className="max-w-xl mx-auto mt-12 p-6 rounded-2xl bg-white border border-rose-200 text-center space-y-3 shadow-xs">
              <AlertCircle className="w-7 h-7 text-rose-600 mx-auto" />
              <p className="text-sm text-slate-600">{moduleError}</p>
              <button
                type="button"
                onClick={navigateHome}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 cursor-pointer"
              >
                Back to Overview
              </button>
            </div>
          ) : moduleData ? (
            <ModuleViewer
              moduleData={moduleData}
              prevModule={prevModule}
              nextModule={nextModule}
              focusItemId={focusItemId}
              focusAnchor={focusAnchor}
              focusNonce={focusNonce}
              initialTab={initialModuleTab}
              mastered={mastered}
              flagged={flagged}
              mcqChoices={mcqChoices}
              onSelectModule={(id) => navigateToModule(id)}
              onToggleMastered={toggleMastered}
              onToggleFlagged={toggleFlagged}
              onSelectMcqOption={setMcqChoice}
              onResetModuleMcqs={resetModuleMcqs}
            />
          ) : null}
        </main>
      </div>

      <GlobalSearchModal
        isOpen={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectResult={(moduleId, itemId, targetTab) =>
          navigateToModule(moduleId, itemId, targetTab || null)
        }
      />
    </div>
  );
}

export default App;
