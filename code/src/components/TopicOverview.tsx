import { useState, useEffect, useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Layers,
  Search,
  ChevronDown,
  FileText,
} from 'lucide-react';
import type { Topic } from '../types';
import { MarkdownContent } from './MarkdownContent';

interface TopicOverviewProps {
  collectionTitle: string;
  topic: Topic;
  mastered: Record<string, boolean>;
  onSelectModule: (moduleId: string) => void;
}

export function TopicOverview({
  collectionTitle,
  topic,
  mastered,
  onSelectModule,
}: TopicOverviewProps) {
  const [overviewMarkdown, setOverviewMarkdown] = useState<string>('');
  const [showGuide, setShowGuide] = useState(true);
  const [filter, setFilter] = useState('');

  useEffect(() => {
    setOverviewMarkdown('');
    setFilter('');
    if (!topic.overviewFile) return;

    let cancelled = false;
    fetch(`./${topic.overviewFile}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { overviewMarkdown?: string } | null) => {
        if (!cancelled && data?.overviewMarkdown) {
          setOverviewMarkdown(data.overviewMarkdown);
        }
      })
      .catch(() => {
        // ignore optional overview errors
      });
    return () => {
      cancelled = true;
    };
  }, [topic.id, topic.overviewFile]);

  const moduleProgress = useMemo(() => {
    const map: Record<string, number> = {};
    let totalDone = 0;
    for (const mod of topic.modules) {
      let done = 0;
      const prefix = `${mod.id}::`;
      for (const k of Object.keys(mastered)) {
        if (k.startsWith(prefix) && mastered[k]) done++;
      }
      map[mod.id] = done;
      totalDone += done;
    }
    return { map, totalDone };
  }, [topic.modules, mastered]);

  const filteredModules = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return topic.modules;
    return topic.modules.filter(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        m.difficulties.some((d) => d.toLowerCase().includes(q))
    );
  }, [topic.modules, filter]);

  const firstModule = topic.modules[0];
  const pct =
    topic.questionCount > 0
      ? Math.round((moduleProgress.totalDone / topic.questionCount) * 100)
      : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
      {/* Topic Header */}
      <header className="rounded-2xl bg-white border border-slate-200 p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-blue-600 uppercase tracking-wider">
              {collectionTitle}
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {topic.title}
            </h1>
            <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
              {topic.description}
            </p>
          </div>

          {firstModule && (
            <button
              type="button"
              onClick={() => onSelectModule(firstModule.id)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer shrink-0 shadow-xs"
            >
              <span>Start Module 1</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* KPI Pills + Progress */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-indigo-600" />
              <strong className="text-slate-900">{topic.moduleCount}</strong> Modules
            </span>
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-blue-600" />
              <strong className="text-slate-900">{topic.questionCount.toLocaleString()}</strong> Questions & Items
            </span>
            <span className="inline-flex items-center gap-1.5 text-emerald-700">
              <CheckCircle2 className="w-4 h-4" />
              <strong>{moduleProgress.totalDone}</strong> Completed ({pct}%)
            </span>
          </div>

          <div className="w-full sm:w-56 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </header>

      {/* Complete Modules Syllabus Table */}
      <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Modules & Curriculum Directory ({filteredModules.length})
            </h2>
            <p className="text-xs text-slate-500">
              Select any module below to study its questions, answers, and comparison tables.
            </p>
          </div>

          <div className="relative sm:w-64">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Search modules..."
              aria-label="Search modules"
              className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredModules.map((mod, idx) => {
            const done = moduleProgress.map[mod.id] || 0;
            const modPct = mod.questionCount > 0 ? Math.round((done / mod.questionCount) * 100) : 0;

            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => onSelectModule(mod.id)}
                className="w-full text-left px-5 py-3.5 hover:bg-slate-50/90 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-slate-100 text-slate-600 text-xs font-bold flex items-center justify-center shrink-0 tabular-nums mt-0.5 group-hover:bg-blue-50 group-hover:text-blue-700 transition-colors">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                      {mod.title}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      {mod.difficulties.slice(0, 4).map((d) => (
                        <span
                          key={d}
                          className="text-[10px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600"
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0 pl-10 sm:pl-0">
                  <div className="text-right">
                    <div className="text-xs font-semibold text-slate-800 tabular-nums">
                      {mod.questionCount} items
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums">
                      {done}/{mod.questionCount} done ({modPct}%)
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 group-hover:border-blue-300 group-hover:bg-blue-50 text-xs font-semibold text-slate-700 group-hover:text-blue-700 transition-colors">
                    Open
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Topic README Guide & Classification Overview */}
      {overviewMarkdown && (
        <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
          <button
            type="button"
            onClick={() => setShowGuide((s) => !s)}
            className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-slate-50/70 transition-colors cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <FileText className="w-4 h-4 text-blue-600" />
              <span className="text-sm font-bold text-slate-900">
                Complete Bank Guide, Quick-Read Preview & Study Sequence
              </span>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform ${
                showGuide ? 'rotate-180' : ''
              }`}
            />
          </button>
          {showGuide && (
            <div className="px-6 pb-6 pt-3 border-t border-slate-100">
              <MarkdownContent markdown={overviewMarkdown} />
            </div>
          )}
        </section>
      )}
    </div>
  );
}
