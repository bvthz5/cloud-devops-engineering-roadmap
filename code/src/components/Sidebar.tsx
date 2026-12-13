import { useState, useMemo, useEffect } from 'react';
import {
  ChevronRight,
  ChevronDown,
  Container,
  GitBranch,
  Terminal,
  Layers,
  Flame,
  Network,
  GraduationCap,
  Award,
  LayoutDashboard,
  X,
  Search,
  Eye,
  EyeOff,
  SlidersHorizontal,
  ChevronsDownUp,
} from 'lucide-react';
import type { Catalog, ModuleSummary } from '../types';

interface SidebarProps {
  catalog: Catalog;
  activeModuleId: string | null;
  activeTopicKey: string | null;
  activeTopPage?: 'commands' | 'ports' | null;
  collapsedDesktop: boolean;
  onSelectHome: () => void;
  onSelectCommands: () => void;
  onSelectPorts: () => void;
  onSelectTopic: (collectionId: string, topicId: string) => void;
  onSelectModule: (moduleId: string) => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

function TopicIcon({ icon }: { icon: string }) {
  const cls = 'w-4 h-4 shrink-0';
  switch (icon) {
    case 'container':
      return <Container className={`${cls} text-blue-600`} />;
    case 'git-branch':
      return <GitBranch className={`${cls} text-orange-600`} />;
    case 'terminal':
      return <Terminal className={`${cls} text-emerald-600`} />;
    case 'flame':
      return <Flame className={`${cls} text-rose-600`} />;
    case 'network':
      return <Network className={`${cls} text-indigo-600`} />;
    case 'award':
      return <Award className={`${cls} text-blue-600`} />;
    default:
      return <Layers className={`${cls} text-slate-600`} />;
  }
}

function formatModuleShortTitle(title: string): string {
  return title
    .replace(/\s*[—-]\s*Interview Questions\s*(&|and)\s*Answers/gi, '')
    .replace(/\s*[—-]\s*Production Interview Guide/gi, '')
    .trim();
}

function KindTag({ mod }: { mod: ModuleSummary }) {
  if (mod.kind === 'mcq') {
    return (
      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200/80 shrink-0">
        Quiz
      </span>
    );
  }
  if (mod.kind === 'scenario' || ((mod.scenarioCount || 0) > 0 && (mod.noteCount || 0) === 0 && mod.questionCount === 0)) {
    return (
      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/80 shrink-0">
        Case
      </span>
    );
  }
  return null;
}

const EXPANDED_COLS_KEY = 'prepstudio_expanded_collections_v1';
const HIDDEN_COLS_KEY = 'prepstudio_hidden_collections_v1';

function readStoredMap(key: string): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function Sidebar({
  catalog,
  activeModuleId,
  activeTopicKey,
  activeTopPage = null,
  collapsedDesktop,
  onSelectHome,
  onSelectCommands,
  onSelectPorts,
  onSelectTopic,
  onSelectModule,
  isOpenMobile,
  onCloseMobile,
}: SidebarProps) {
  const [topicFilter, setTopicFilter] = useState('');
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({});
  const [expandedCollections, setExpandedCollections] = useState<Record<string, boolean>>(() =>
    readStoredMap(EXPANDED_COLS_KEY)
  );
  const [hiddenCollections, setHiddenCollections] = useState<Record<string, boolean>>(() =>
    readStoredMap(HIDDEN_COLS_KEY)
  );
  const [showSectionManager, setShowSectionManager] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(EXPANDED_COLS_KEY, JSON.stringify(expandedCollections));
    } catch {
      // ignore storage errors
    }
  }, [expandedCollections]);

  useEffect(() => {
    try {
      localStorage.setItem(HIDDEN_COLS_KEY, JSON.stringify(hiddenCollections));
    } catch {
      // ignore storage errors
    }
  }, [hiddenCollections]);

  // Auto-expand only the collection & topic containing the active module or active topic overview
  useEffect(() => {
    if (activeTopicKey) {
      for (const col of catalog.collections) {
        if (col.topics.some((t) => `${col.id}-${t.id}` === activeTopicKey)) {
          setExpandedCollections((prev) => (prev[col.id] ? prev : { ...prev, [col.id]: true }));
          setHiddenCollections((prev) => (prev[col.id] ? { ...prev, [col.id]: false } : prev));
          setExpandedTopics((prev) => (prev[activeTopicKey] ? prev : { ...prev, [activeTopicKey]: true }));
          return;
        }
      }
      return;
    }
    if (!activeModuleId) return;
    for (const col of catalog.collections) {
      for (const topic of col.topics) {
        if (topic.modules.some((m) => m.id === activeModuleId)) {
          const tKey = `${col.id}-${topic.id}`;
          setExpandedCollections((prev) => (prev[col.id] ? prev : { ...prev, [col.id]: true }));
          setHiddenCollections((prev) => (prev[col.id] ? { ...prev, [col.id]: false } : prev));
          setExpandedTopics((prev) => (prev[tKey] ? prev : { ...prev, [tKey]: true }));
          return;
        }
      }
    }
  }, [activeModuleId, activeTopicKey, catalog]);

  const toggleTopic = (key: string) => {
    setExpandedTopics((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleCollection = (colId: string) => {
    setExpandedCollections((prev) => ({ ...prev, [colId]: !prev[colId] }));
  };

  const toggleHideCollection = (colId: string) => {
    setHiddenCollections((prev) => ({ ...prev, [colId]: !prev[colId] }));
  };

  const collapseAll = () => {
    setExpandedCollections({});
    setExpandedTopics({});
  };

  const showAllCollections = () => {
    setHiddenCollections({});
  };

  const hiddenCount = useMemo(
    () => catalog.collections.filter((c) => hiddenCollections[c.id]).length,
    [catalog.collections, hiddenCollections]
  );

  const hasAnyExpanded = useMemo(
    () =>
      Object.values(expandedCollections).some(Boolean) ||
      Object.values(expandedTopics).some(Boolean),
    [expandedCollections, expandedTopics]
  );

  const filteredCollections = useMemo(() => {
    const q = topicFilter.trim().toLowerCase();
    const visibleCols = catalog.collections.filter((c) => !hiddenCollections[c.id]);

    if (!q) return visibleCols;
    return visibleCols
      .map((col) => {
        const colMatches = col.title.toLowerCase().includes(q);
        const topics = col.topics
          .map((topic) => {
            const topicMatches = colMatches || topic.title.toLowerCase().includes(q);
            const matchingModules = topicMatches
              ? topic.modules
              : topic.modules.filter((m) => m.title.toLowerCase().includes(q));
            if (matchingModules.length === 0) return null;
            return { ...topic, modules: matchingModules };
          })
          .filter((t): t is NonNullable<typeof t> => t !== null);
        return { ...col, topics };
      })
      .filter((col) => col.topics.length > 0);
  }, [catalog, topicFilter, hiddenCollections]);

  const { mainCollections, certCollections } = useMemo(() => {
    const main = filteredCollections.filter((c) => c.id !== 'certifications');
    const cert = filteredCollections.filter((c) => c.id === 'certifications');
    return { mainCollections: main, certCollections: cert };
  }, [filteredCollections]);

  const { mainAllCollections, certAllCollections } = useMemo(() => {
    const main = catalog.collections.filter((c) => c.id !== 'certifications');
    const cert = catalog.collections.filter((c) => c.id === 'certifications');
    return { mainAllCollections: main, certAllCollections: cert };
  }, [catalog.collections]);

  const renderSectionToggleButton = (col: Catalog['collections'][number]) => {
    const isHidden = Boolean(hiddenCollections[col.id]);
    return (
      <button
        key={col.id}
        type="button"
        onClick={() => toggleHideCollection(col.id)}
        className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-left text-xs transition-colors cursor-pointer ${
          isHidden
            ? 'text-slate-400 hover:bg-white hover:text-slate-600'
            : 'bg-white text-slate-800 font-medium border border-slate-200/80 shadow-2xs'
        }`}
      >
        <span className="truncate flex-1">{col.title}</span>
        {isHidden ? (
          <EyeOff className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        ) : (
          <Eye className="w-3.5 h-3.5 text-blue-600 shrink-0" />
        )}
      </button>
    );
  };

  const renderCollectionCard = (collection: Catalog['collections'][number], isCertSection = false) => {
    const isColExpanded =
      Boolean(expandedCollections[collection.id]) || topicFilter.trim().length > 0;
    const hasActiveInCollection = collection.topics.some(
      (t) =>
        activeTopicKey === `${collection.id}-${t.id}` ||
        t.modules.some((m) => m.id === activeModuleId)
    );

    return (
      <div
        key={collection.id}
        className={`rounded-xl border overflow-hidden ${
          isCertSection
            ? 'border-blue-200/80 bg-blue-50/25'
            : 'border-slate-200/70 bg-slate-50/40'
        }`}
      >
        <div
          className={`flex items-center gap-1 px-2 py-2 ${
            isCertSection ? 'bg-blue-50/60' : 'bg-slate-50/80'
          }`}
        >
          <button
            type="button"
            onClick={() => toggleCollection(collection.id)}
            aria-expanded={isColExpanded}
            className="flex-1 min-w-0 flex items-center gap-1.5 text-left cursor-pointer group"
          >
            {isColExpanded ? (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
            {isCertSection && <Award className="w-3.5 h-3.5 text-blue-600 shrink-0" />}
            <span
              className={`text-[11px] font-bold uppercase tracking-wider truncate ${
                hasActiveInCollection
                  ? 'text-blue-700'
                  : isCertSection
                  ? 'text-blue-900 group-hover:text-blue-700'
                  : 'text-slate-600 group-hover:text-slate-900'
              }`}
              title={collection.title}
            >
              {collection.title}
            </span>
            <span className="ml-auto text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-white border border-slate-200/80 text-slate-500 tabular-nums shrink-0">
              {collection.topics.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => toggleHideCollection(collection.id)}
            aria-label={`Hide ${collection.title}`}
            title={`Hide ${collection.title}`}
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer shrink-0"
          >
            <EyeOff className="w-3 h-3" />
          </button>
        </div>

        {isColExpanded && (
          <div className="p-1.5 space-y-0.5 bg-white border-t border-slate-200/60">
            {collection.topics.map((topic) => {
              const topicKey = `${collection.id}-${topic.id}`;
              const isExpanded =
                Boolean(expandedTopics[topicKey]) || topicFilter.trim().length > 0;
              const hasActiveChild =
                activeTopicKey === topicKey ||
                topic.modules.some((m) => m.id === activeModuleId);
              return (
                <div key={topicKey}>
                  <button
                    type="button"
                    onClick={() => toggleTopic(topicKey)}
                    aria-expanded={isExpanded}
                    className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-left text-[13px] transition-colors cursor-pointer ${
                      hasActiveChild
                        ? 'bg-slate-100 text-slate-900 font-semibold'
                        : 'text-slate-700 font-medium hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {isExpanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    )}
                    <TopicIcon icon={topic.icon} />
                    <span className="truncate flex-1">{topic.title}</span>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0 font-normal">
                      {topic.questionCount + (topic.noteCount || 0)}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="mt-0.5 ml-3.5 pl-2.5 border-l border-slate-200 space-y-0.5 py-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectTopic(collection.id, topic.id);
                          onCloseMobile();
                        }}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-left text-xs transition-colors cursor-pointer ${
                          activeTopicKey === topicKey && !activeModuleId
                            ? 'bg-blue-50 text-blue-700 font-semibold'
                            : 'text-blue-600 hover:bg-slate-50 font-medium'
                        }`}
                      >
                        <span className="truncate">
                          Overview & All Modules ({topic.moduleCount})
                        </span>
                      </button>

                      {topic.modules.map((mod) => {
                        const isActive = mod.id === activeModuleId;
                        const label = formatModuleShortTitle(mod.title);
                        return (
                          <button
                            key={mod.id}
                            type="button"
                            onClick={() => {
                              onSelectModule(mod.id);
                              onCloseMobile();
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-left text-xs transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-blue-50 text-blue-700 font-semibold'
                                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                            }`}
                          >
                            <span className="truncate flex-1" title={mod.title}>
                              {label}
                            </span>
                            <KindTag mod={mod} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const content = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 select-none">
      {/* Workspace Brand */}
      <div className="h-14 px-4 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectHome();
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left group cursor-pointer focus:outline-none rounded-lg"
        >
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shadow-xs shrink-0">
            <GraduationCap className="w-4 h-4" />
          </div>
          <div className="notranslate" translate="no">
            <div className="text-sm font-bold text-slate-900 leading-tight group-hover:text-blue-600 transition-colors">
              PrepStudio
            </div>
            <div className="text-[11px] text-slate-500 font-medium">
              Study & Assessment Hub
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Primary Nav + Quick Filter */}
      <div className="p-3 space-y-2.5 border-b border-slate-100">
        <button
          type="button"
          onClick={() => {
            onSelectHome();
            onCloseMobile();
          }}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
            activeModuleId === null && activeTopicKey === null && !activeTopPage
              ? 'bg-blue-50 text-blue-700'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <LayoutDashboard className="w-4 h-4" />
          <span>Overview</span>
        </button>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={topicFilter}
            onChange={(e) => setTopicFilter(e.target.value)}
            placeholder="Filter curriculum..."
            aria-label="Filter curriculum"
            className="w-full pl-8 pr-7 py-1.5 text-xs rounded-lg bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500 transition-colors"
          />
          {topicFilter && (
            <button
              type="button"
              onClick={() => setTopicFilter('')}
              aria-label="Clear filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              onSelectCommands();
              onCloseMobile();
            }}
            className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
              activeTopPage === 'commands'
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-slate-50/70 text-slate-700 border-slate-200/80 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Terminal className="w-3.5 h-3.5 shrink-0" />
            <span>Commands</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectPorts();
              onCloseMobile();
            }}
            className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
              activeTopPage === 'ports'
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-slate-50/70 text-slate-700 border-slate-200/80 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Network className="w-3.5 h-3.5 shrink-0" />
            <span>Ports</span>
          </button>
        </div>

        {/* Section Visibility & Collapse Controls */}
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => setShowSectionManager((v) => !v)}
            aria-expanded={showSectionManager}
            className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
              showSectionManager || hiddenCount > 0
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Sections</span>
            {hiddenCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-blue-600 text-white text-[10px] tabular-nums">
                {catalog.collections.length - hiddenCount}/{catalog.collections.length}
              </span>
            )}
          </button>

          {hasAnyExpanded && (
            <button
              type="button"
              onClick={collapseAll}
              title="Collapse all open sections and topics"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <ChevronsDownUp className="w-3 h-3" />
              <span>Collapse all</span>
            </button>
          )}
        </div>

        {showSectionManager && (
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-1.5">
            <div className="flex items-center justify-between px-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Visible Sidebar Sections
              </span>
              {hiddenCount > 0 && (
                <button
                  type="button"
                  onClick={showAllCollections}
                  className="text-[11px] font-semibold text-blue-600 hover:underline cursor-pointer"
                >
                  Show all
                </button>
              )}
            </div>
            <div className="space-y-1">
              {mainAllCollections.map(renderSectionToggleButton)}
              {certAllCollections.length > 0 && (
                <div className="pt-1.5 mt-1.5 border-t border-slate-200 space-y-1">
                  {certAllCollections.map(renderSectionToggleButton)}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Curriculum Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-3" aria-label="Curriculum">
        {filteredCollections.length === 0 ? (
          <div className="px-3 py-6 text-center space-y-2">
            <p className="text-xs text-slate-500">
              {hiddenCount === catalog.collections.length
                ? 'All sidebar sections are hidden.'
                : 'No matching sections or topics.'}
            </p>
            {hiddenCount > 0 && (
              <button
                type="button"
                onClick={showAllCollections}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
              >
                Show hidden sections ({hiddenCount})
              </button>
            )}
          </div>
        ) : (
          <>
            {mainCollections.map((collection) => renderCollectionCard(collection, false))}

            {certCollections.length > 0 && (
              <div
                className={
                  mainCollections.length > 0
                    ? 'pt-3 mt-1 border-t-2 border-slate-200 space-y-2'
                    : 'space-y-2'
                }
              >
                <div className="px-1.5 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Certification Exam Tracks
                  </span>
                </div>
                {certCollections.map((collection) => renderCollectionCard(collection, true))}
              </div>
            )}
          </>
        )}

        {hiddenCount > 0 && filteredCollections.length > 0 && (
          <button
            type="button"
            onClick={showAllCollections}
            className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg border border-dashed border-slate-200 text-[11px] font-medium text-slate-500 hover:text-blue-600 hover:border-blue-300 hover:bg-blue-50/40 transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>
              {hiddenCount} hidden {hiddenCount === 1 ? 'section' : 'sections'} · Show all
            </span>
          </button>
        )}
      </nav>
    </div>
  );

  return (
    <>
      {!collapsedDesktop && (
        <aside className="hidden lg:block w-72 shrink-0 h-screen sticky top-0">
          {content}
        </aside>
      )}

      {isOpenMobile && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/25 backdrop-blur-xs"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-dvh z-10 shadow-xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
