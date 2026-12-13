import { useState } from 'react';
import {
  Container,
  GitBranch,
  Terminal,
  Layers,
  Flame,
  Network,
  CheckCircle2,
  Bookmark,
  ArrowRight,
  Search,
  Clock,
  BookOpen,
  Award,
  FileText,
  ClipboardCheck,
} from 'lucide-react';
import type { Catalog, ModuleSummary, Topic } from '../types';

interface DashboardProps {
  catalog: Catalog;
  masteredCount: number;
  flaggedCount: number;
  recentModuleIds: string[];
  moduleLookup: Record<string, { module: ModuleSummary; topic: Topic }>;
  onSelectTopic: (collectionId: string, topicId: string) => void;
  onSelectModule: (moduleId: string) => void;
  onOpenSearch: () => void;
}

function TopicBadgeIcon({ icon }: { icon: string }) {
  const cls = 'w-5 h-5';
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

export function Dashboard({
  catalog,
  masteredCount,
  flaggedCount,
  recentModuleIds,
  moduleLookup,
  onSelectTopic,
  onSelectModule,
  onOpenSearch,
}: DashboardProps) {
  const [activeCollectionId, setActiveCollectionId] = useState<string>('all');

  const pct =
    catalog.stats.questions > 0
      ? Math.min(100, Math.round((masteredCount / catalog.stats.questions) * 1000) / 10)
      : 0;

  const recentEntries = recentModuleIds
    .map((id) => moduleLookup[id])
    .filter((x): x is { module: ModuleSummary; topic: Topic } => Boolean(x));

  const visibleCollections =
    activeCollectionId === 'all'
      ? catalog.collections
      : catalog.collections.filter((c) => c.id === activeCollectionId);

  return (
    <div className="w-full px-3.5 sm:px-6 lg:px-10 py-5 sm:py-7 space-y-6 sm:space-y-8">
      {/* Clean White ERP Executive Header */}
      <section className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 lg:p-8 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-blue-50 border border-blue-100 text-blue-700 text-xs font-semibold">
              <Award className="w-3.5 h-3.5" />
              <span>Enterprise Curriculum & Assessment Portal</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
              Cloud & DevOps Study Hub
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Structured roadmap interview Q&As, interactive MCQs, and production scenarios from the Cloud & DevOps Roadmap and Questions Bank.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onOpenSearch}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer shadow-2xs"
            >
              <Search className="w-4 h-4 text-slate-500" />
              <span>Search Questions</span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[10px] rounded bg-slate-100 border border-slate-200 text-slate-500 font-mono">
                Ctrl K
              </kbd>
            </button>

            {catalog.collections[0]?.topics[0]?.modules[0] && (
              <button
                type="button"
                onClick={() => onSelectModule(catalog.collections[0].topics[0].modules[0].id)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer shadow-xs"
              >
                <span>Resume Curriculum</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* ERP KPI Strip */}
        <div className="mt-5 sm:mt-6 pt-5 sm:pt-6 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          <div className="rounded-xl bg-slate-50/70 border border-slate-200/80 p-3.5 sm:p-4 flex items-center gap-3 sm:gap-3.5 col-span-2 sm:col-span-1">
            <div className="w-10 h-10 rounded-lg bg-sky-50 border border-sky-100 flex items-center justify-center text-sky-600 shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Study Notes</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {(catalog.stats.notes || 0).toLocaleString()}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50/70 border border-slate-200/80 p-3.5 sm:p-4 flex items-center gap-3 sm:gap-3.5 col-span-2 sm:col-span-1">
            <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Q&As & Scenarios</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {catalog.stats.questions.toLocaleString()}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50/70 border border-slate-200/80 p-3.5 sm:p-4 flex items-center gap-3 sm:gap-3.5 col-span-2 sm:col-span-1">
            <div className="w-10 h-10 rounded-lg bg-violet-50 border border-violet-100 flex items-center justify-center text-violet-600 shrink-0">
              <ClipboardCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Exam MCQs</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {(catalog.stats.mcqs || 0).toLocaleString()}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50/70 border border-slate-200/80 p-3.5 sm:p-4 flex items-center gap-3 sm:gap-3.5 col-span-2 sm:col-span-1">
            <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Completed</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {masteredCount}{' '}
                <span className="text-xs font-medium text-emerald-600">({pct}%)</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50/70 border border-slate-200/80 p-3.5 sm:p-4 flex items-center gap-3 sm:gap-3.5 col-span-2 sm:col-span-1">
            <div className="w-10 h-10 rounded-lg bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shrink-0">
              <Bookmark className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Bookmarked</div>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {flaggedCount}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Recently Studied */}
      {recentEntries.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            <Clock className="w-3.5 h-3.5 text-blue-600" />
            <h2>Recently Studied</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {recentEntries.slice(0, 4).map(({ module, topic }) => (
              <button
                key={module.id}
                type="button"
                onClick={() => onSelectModule(module.id)}
                className="text-left p-4 rounded-xl bg-white border border-slate-200 hover:border-blue-400 hover:shadow-sm transition-all cursor-pointer group"
              >
                <div className="text-[11px] font-semibold text-blue-600 truncate">
                  {topic.title}
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-1 line-clamp-2 group-hover:text-blue-700">
                  {module.title}
                </div>
                <div className="text-xs text-slate-500 mt-2">
                  {module.questionCount} questions
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Track Switcher Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveCollectionId('all')}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            activeCollectionId === 'all'
              ? 'bg-slate-900 text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          All Tracks
        </button>
        {catalog.collections.map((col) => (
          <button
            key={col.id}
            type="button"
            onClick={() => setActiveCollectionId(col.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeCollectionId === col.id
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            {col.title}
          </button>
        ))}
      </div>

      {/* Topic Directory */}
      {visibleCollections.map((collection) => (
        <section key={collection.id} className="space-y-4">
          <div className="flex items-baseline justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">{collection.title}</h2>
              <p className="text-xs text-slate-500 mt-0.5">{collection.subtitle}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
            {collection.topics.map((topic) => {
              const mcqTotal = topic.mcqCount || 0;
              const notesTotal = topic.noteCount || 0;

              return (
                <div
                  key={`${collection.id}-${topic.id}`}
                  onClick={() => onSelectTopic(collection.id, topic.id)}
                  className="rounded-xl bg-white border border-slate-200 hover:border-blue-300 hover:shadow-sm p-5 flex flex-col justify-between transition-all cursor-pointer group"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="w-10 h-10 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-center shrink-0">
                        <TopicBadgeIcon icon={topic.icon} />
                      </div>
                      <div className="flex flex-wrap justify-end items-center gap-1.5">
                        {notesTotal > 0 && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-sky-50 text-sky-700 border border-sky-100 tabular-nums">
                            {notesTotal} Notes
                          </span>
                        )}
                        {topic.questionCount > 0 && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100 tabular-nums">
                            {topic.questionCount} Q&As
                          </span>
                        )}
                        <span className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 tabular-nums">
                          {topic.moduleCount} units
                        </span>
                      </div>
                    </div>

                    <h3 className="text-[15px] font-bold text-slate-900 group-hover:text-blue-700 transition-colors mt-3.5">
                      {topic.title}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed line-clamp-2">
                      {topic.description}
                    </p>
                  </div>

                  <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
                      {mcqTotal > 0 ? (
                        <span className="text-violet-600 font-semibold">{mcqTotal} Exam MCQs</span>
                      ) : notesTotal > 0 ? (
                        <span>Detailed Study Notes</span>
                      ) : (
                        <span>Structured Q&A</span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTopic(collection.id, topic.id);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
                    >
                      <span>View Details</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
