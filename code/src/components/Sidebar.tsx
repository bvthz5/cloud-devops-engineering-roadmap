import { useState, useMemo, useEffect } from 'react';
import {
  ChevronRight,
  ChevronDown,
  Container,
  GitBranch,
  Terminal,
  Layers,
  Flame,
  GraduationCap,
  LayoutDashboard,
  X,
  Search,
} from 'lucide-react';
import type { Catalog, ModuleSummary } from '../types';

interface SidebarProps {
  catalog: Catalog;
  activeModuleId: string | null;
  activeTopicKey: string | null;
  collapsedDesktop: boolean;
  onSelectHome: () => void;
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

function KindTag({ kind }: { kind: ModuleSummary['kind'] }) {
  if (kind === 'mcq') {
    return (
      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200/80 shrink-0">
        Quiz
      </span>
    );
  }
  if (kind === 'scenario') {
    return (
      <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/80 shrink-0">
        Case
      </span>
    );
  }
  return null;
}

export function Sidebar({
  catalog,
  activeModuleId,
  activeTopicKey,
  collapsedDesktop,
  onSelectHome,
  onSelectTopic,
  onSelectModule,
  isOpenMobile,
  onCloseMobile,
}: SidebarProps) {
  const [topicFilter, setTopicFilter] = useState('');
  const [expandedTopics, setExpandedTopics] = useState<Record<string, boolean>>({});

  // Auto-expand the topic containing the active module or active topic overview
  useEffect(() => {
    if (activeTopicKey) {
      setExpandedTopics((prev) => ({ ...prev, [activeTopicKey]: true }));
      return;
    }
    if (!activeModuleId) return;
    for (const col of catalog.collections) {
      for (const topic of col.topics) {
        if (topic.modules.some((m) => m.id === activeModuleId)) {
          setExpandedTopics((prev) => ({ ...prev, [`${col.id}-${topic.id}`]: true }));
          return;
        }
      }
    }
  }, [activeModuleId, activeTopicKey, catalog]);

  const toggleTopic = (key: string) => {
    setExpandedTopics((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const filteredCollections = useMemo(() => {
    const q = topicFilter.trim().toLowerCase();
    if (!q) return catalog.collections;
    return catalog.collections
      .map((col) => {
        const topics = col.topics
          .map((topic) => {
            const topicMatches = topic.title.toLowerCase().includes(q);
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
  }, [catalog, topicFilter]);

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
            activeModuleId === null && activeTopicKey === null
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
      </div>

      {/* Curriculum Navigation */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-5" aria-label="Curriculum">
        {filteredCollections.map((collection) => (
          <div key={collection.id}>
            <div className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {collection.title}
            </div>
            <div className="space-y-0.5">
              {collection.topics.map((topic) => {
                const topicKey = `${collection.id}-${topic.id}`;
                const isExpanded = Boolean(expandedTopics[topicKey]) || topicFilter.trim().length > 0;
                const hasActiveChild =
                  activeTopicKey === topicKey || topic.modules.some((m) => m.id === activeModuleId);
                return (
                  <div key={topicKey}>
                    <button
                      type="button"
                      onClick={() => toggleTopic(topicKey)}
                      aria-expanded={isExpanded}
                      className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-[13px] transition-colors cursor-pointer ${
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
                      <div className="mt-0.5 ml-4 pl-2.5 border-l border-slate-200 space-y-0.5 py-0.5">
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
                          <span className="truncate">Overview & All Modules ({topic.moduleCount})</span>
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
                              <KindTag kind={mod.kind} />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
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
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-xl">
            {content}
          </aside>
        </div>
      )}
    </>
  );
}
