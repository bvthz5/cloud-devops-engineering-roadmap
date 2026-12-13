import { useState, useEffect, useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Layers,
  Search,
  ChevronDown,
  FileText,
  ClipboardCheck,
  Loader2,
} from 'lucide-react';
import type { ModulePayload, QAItem, Topic } from '../types';
import { MarkdownContent } from './MarkdownContent';
import { QuizRunner } from './QuizRunner';

interface TopicOverviewProps {
  collectionTitle: string;
  topic: Topic;
  mastered: Record<string, boolean>;
  flagged: Record<string, boolean>;
  mcqChoices: Record<string, string>;
  onSelectModule: (moduleId: string, tab?: 'notes' | 'scenarios' | 'qa' | 'mcq') => void;
  onSelectMcqOption: (compositeId: string, key: string) => void;
  onToggleFlagged: (compositeId: string) => void;
  onResetTopicMcqs: (topicKey: string) => void;
}

export function TopicOverview({
  collectionTitle,
  topic,
  mastered,
  flagged,
  mcqChoices,
  onSelectModule,
  onSelectMcqOption,
  onToggleFlagged,
  onResetTopicMcqs,
}: TopicOverviewProps) {
  const [overviewMarkdown, setOverviewMarkdown] = useState<string>('');
  const [showGuide, setShowGuide] = useState(true);
  const [filter, setFilter] = useState('');
  const [mockExamActive, setMockExamActive] = useState(false);
  const [mockExamLoading, setMockExamLoading] = useState(false);
  const [mockMcqs, setMockMcqs] = useState<QAItem[]>([]);

  useEffect(() => {
    setOverviewMarkdown('');
    setFilter('');
    setMockExamActive(false);
    setMockMcqs([]);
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

  const launchTopicMockExam = async () => {
    const mcqModules = topic.modules.filter((m) => (m.mcqCount || 0) > 0);
    if (mcqModules.length === 0) return;
    setMockExamLoading(true);
    try {
      const payloads = await Promise.all(
        mcqModules.map((m) =>
          fetch(`./${m.dataFile}`).then((r) => (r.ok ? (r.json() as Promise<ModulePayload>) : null))
        )
      );
      const combined: QAItem[] = [];
      for (const p of payloads) {
        if (!p) continue;
        const list = p.mcqs && p.mcqs.length > 0 ? p.mcqs : p.kind === 'mcq' ? p.items : [];
        for (const item of list) {
          combined.push({
            ...item,
            id: `${p.id}-${item.id}`,
            section: p.title,
          });
        }
      }
      setMockMcqs(combined);
      setMockExamActive(true);
    } finally {
      setMockExamLoading(false);
    }
  };

  const firstModule = topic.modules[0];
  const pct =
    topic.questionCount > 0
      ? Math.round((moduleProgress.totalDone / topic.questionCount) * 100)
      : 0;
  const mockTopicKey = `topic-exam-${topic.id}`;

  if (mockExamActive) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-10 py-7 space-y-6">
        <QuizRunner
          title={`${topic.title} — Complete Mock Assessment`}
          mcqs={mockMcqs}
          moduleId={mockTopicKey}
          mcqChoices={mcqChoices}
          flagged={flagged}
          onSelectMcqOption={onSelectMcqOption}
          onToggleFlagged={onToggleFlagged}
          onResetQuiz={() => onResetTopicMcqs(mockTopicKey)}
          onClose={() => setMockExamActive(false)}
        />
      </div>
    );
  }

  return (
    <div className="w-full px-3.5 sm:px-6 lg:px-10 py-5 sm:py-7 space-y-5 sm:space-y-6">
      {/* Topic Header */}
      <header className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
          <div className="space-y-1.5">
            <div className="text-xs font-semibold text-blue-600 uppercase tracking-wider">
              {collectionTitle}
            </div>
            <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
              {topic.title}
            </h1>
            <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
              {topic.description}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {(topic.mcqCount || 0) > 0 && (
              <button
                type="button"
                disabled={mockExamLoading}
                onClick={launchTopicMockExam}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-sm font-semibold transition-colors cursor-pointer shadow-xs disabled:opacity-60"
              >
                {mockExamLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ClipboardCheck className="w-4 h-4" />
                )}
                <span>Take Topic Exam ({topic.mcqCount} MCQs)</span>
              </button>
            )}

            {firstModule && (
              <button
                type="button"
                onClick={() => onSelectModule(firstModule.id)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer shadow-xs"
              >
                <span>Start Module 1</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* KPI Pills + Progress */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-indigo-600" />
              <strong className="text-slate-900">{topic.moduleCount}</strong> Modules
            </span>
            {(topic.noteCount || 0) > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-sky-600" />
                <strong className="text-slate-900">{topic.noteCount?.toLocaleString()}</strong> Study Notes
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="w-4 h-4 text-blue-600" />
              <strong className="text-slate-900">{topic.questionCount.toLocaleString()}</strong> Q&As / MCQs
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
              Open any module for full study notes, scenarios, interview Q&As, or interactive quizzes.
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
              <div
                key={mod.id}
                onClick={() => onSelectModule(mod.id)}
                className="px-5 py-3.5 hover:bg-slate-50/90 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer group"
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
                      {(mod.noteCount || 0) > 0 && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200/70">
                          {mod.noteCount} Notes
                        </span>
                      )}
                      {(mod.scenarioCount || 0) > 0 && mod.kind === 'study-unit' && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200/70">
                          {mod.scenarioCount} Scenarios
                        </span>
                      )}
                      {(mod.mcqCount || 0) > 0 && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-violet-50 text-violet-700 border border-violet-200/70">
                          {mod.mcqCount} MCQs
                        </span>
                      )}
                      {mod.difficulties.slice(0, 3).map((d) => (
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

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-10 sm:pl-0 w-full sm:w-auto">
                  {(mod.mcqCount || 0) > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectModule(mod.id, 'mcq');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-violet-50 border border-violet-200 text-violet-700 hover:bg-violet-100 text-xs font-semibold cursor-pointer"
                    >
                      Quiz
                    </button>
                  )}

                  <div className="text-right">
                    <div className="text-xs font-semibold text-slate-800 tabular-nums">
                      {mod.questionCount > 0
                        ? `${mod.questionCount} Q&As`
                        : (mod.scenarioCount || 0) > 0 && (mod.noteCount || 0) === 0
                        ? `${mod.scenarioCount} Scenarios`
                        : `${mod.noteCount || 0} Notes`}
                    </div>
                    {mod.questionCount > 0 && (
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {done}/{mod.questionCount} ({modPct}%)
                      </div>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-slate-200 group-hover:border-blue-300 group-hover:bg-blue-50 text-xs font-semibold text-slate-700 group-hover:text-blue-700 transition-colors">
                    Open
                    <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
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
