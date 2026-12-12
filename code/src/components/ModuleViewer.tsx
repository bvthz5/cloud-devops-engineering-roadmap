import { useState, useMemo, useEffect } from 'react';
import {
  BookOpen,
  Brain,
  Eye,
  EyeOff,
  RotateCcw,
  Search,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Bookmark,
  Sparkles,
  ChevronDown,
  Table2,
  ArrowUp,
} from 'lucide-react';
import type { ModulePayload, ModuleSummary, StudyMode } from '../types';
import { QuestionCard } from './QuestionCard';
import { MarkdownContent } from './MarkdownContent';

interface ModuleViewerProps {
  moduleData: ModulePayload;
  prevModule: ModuleSummary | null;
  nextModule: ModuleSummary | null;
  focusItemId: string | null;
  mastered: Record<string, boolean>;
  flagged: Record<string, boolean>;
  mcqChoices: Record<string, string>;
  onSelectModule: (moduleId: string) => void;
  onToggleMastered: (compositeId: string) => void;
  onToggleFlagged: (compositeId: string) => void;
  onSelectMcqOption: (compositeId: string, key: string) => void;
  onResetModuleMcqs: (moduleId: string) => void;
}

export function ModuleViewer({
  moduleData,
  prevModule,
  nextModule,
  focusItemId,
  mastered,
  flagged,
  mcqChoices,
  onSelectModule,
  onToggleMastered,
  onToggleFlagged,
  onSelectMcqOption,
  onResetModuleMcqs,
}: ModuleViewerProps) {
  const [studyMode, setStudyMode] = useState<StudyMode>(() =>
    moduleData.kind === 'mcq' ? 'practice' : 'read'
  );
  const [forceRevealAll, setForceRevealAll] = useState(false);
  const [selectedDifficulty, setSelectedDifficulty] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unseen' | 'flagged' | 'mastered'>('all');
  const [keyword, setKeyword] = useState('');
  const [showIntro, setShowIntro] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 500);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setSelectedDifficulty('All');
    setStatusFilter('all');
    setKeyword('');
    setForceRevealAll(false);
    setShowIntro(false);
    setStudyMode(moduleData.kind === 'mcq' ? 'practice' : 'read');
  }, [moduleData.id, moduleData.kind]);

  useEffect(() => {
    if (!focusItemId) return;
    const timer = setTimeout(() => {
      const el = document.getElementById(`q-${focusItemId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [focusItemId, moduleData.id]);

  const difficulties = useMemo(() => {
    const set = new Set(moduleData.items.map((i) => i.difficulty));
    return ['All', ...Array.from(set)];
  }, [moduleData.items]);

  const moduleStats = useMemo(() => {
    let masteredCount = 0;
    let flaggedCount = 0;
    let mcqTotal = 0;
    let mcqAnswered = 0;
    let mcqCorrect = 0;

    for (const item of moduleData.items) {
      const cid = `${moduleData.id}::${item.id}`;
      if (mastered[cid]) masteredCount++;
      if (flagged[cid]) flaggedCount++;
      if (item.kind === 'mcq' && item.options?.length) {
        mcqTotal++;
        const chosen = mcqChoices[cid];
        if (chosen) {
          mcqAnswered++;
          if (chosen === item.correctOption) mcqCorrect++;
        }
      }
    }
    return { masteredCount, flaggedCount, mcqTotal, mcqAnswered, mcqCorrect };
  }, [moduleData, mastered, flagged, mcqChoices]);

  const filteredItems = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return moduleData.items.filter((item) => {
      const cid = `${moduleData.id}::${item.id}`;
      if (selectedDifficulty !== 'All' && item.difficulty !== selectedDifficulty) return false;
      if (statusFilter === 'mastered' && !mastered[cid]) return false;
      if (statusFilter === 'flagged' && !flagged[cid]) return false;
      if (statusFilter === 'unseen' && (mastered[cid] || flagged[cid])) return false;
      if (kw) {
        const hay = `${item.number} ${item.question} ${item.answerMarkdown} ${item.section}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [moduleData, selectedDifficulty, statusFilter, keyword, mastered, flagged]);

  const progressPct =
    moduleData.items.length > 0
      ? Math.round((moduleStats.masteredCount / moduleData.items.length) * 100)
      : 0;

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-6 space-y-5">
      {/* Clean White Module Header */}
      <header className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-7 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <span className="text-xs font-semibold text-blue-600">{moduleData.topicTitle}</span>
          <span className="text-xs font-medium text-slate-400">
            {moduleData.items.length} Questions
          </span>
        </div>

        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          {moduleData.title}
        </h1>

        {/* Slim Completion Bar */}
        <div className="mt-4 flex items-center gap-3">
          <div className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full bg-emerald-500 rounded-full transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="text-xs font-semibold text-slate-600 tabular-nums">
            {moduleStats.masteredCount} / {moduleData.items.length} completed
          </span>
        </div>

        {/* Mode & Action Controls */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200/70">
              <button
                type="button"
                onClick={() => setStudyMode('read')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  studyMode === 'read'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Study Guide
              </button>
              <button
                type="button"
                onClick={() => setStudyMode('practice')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  studyMode === 'practice'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Brain className="w-3.5 h-3.5" />
                <span key={moduleData.kind}>{moduleData.kind === 'mcq' ? 'Interactive Quiz' : 'Flashcard Recall'}</span>
              </button>
            </div>

            {studyMode === 'practice' && moduleData.kind !== 'mcq' && (
              <button
                type="button"
                onClick={() => setForceRevealAll((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
              >
                {forceRevealAll ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span key={forceRevealAll ? 'ha' : 'ra'}>{forceRevealAll ? 'Hide All' : 'Reveal All'}</span>
              </button>
            )}

            {moduleStats.mcqTotal > 0 && moduleStats.mcqAnswered > 0 && (
              <button
                type="button"
                onClick={() => onResetModuleMcqs(moduleData.id)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Quiz
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs font-medium">
            {moduleStats.mcqTotal > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-violet-50 text-violet-700 border border-violet-200">
                <Sparkles className="w-3.5 h-3.5" />
                Score: {moduleStats.mcqCorrect}/{moduleStats.mcqAnswered || moduleStats.mcqTotal}
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-emerald-700">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {moduleStats.masteredCount} done
            </span>
            {moduleStats.flaggedCount > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-600">
                <Bookmark className="w-3.5 h-3.5" />
                {moduleStats.flaggedCount}
              </span>
            )}
          </div>
        </div>
      </header>

      {/* Module Classification & Comparison Tables */}
      {moduleData.introMarkdown && moduleData.introMarkdown.length > 40 && (
        <div className="rounded-xl bg-white border border-slate-200 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
          <button
            type="button"
            onClick={() => setShowIntro((s) => !s)}
            className="w-full px-5 py-3.5 flex items-center justify-between text-left text-xs font-bold uppercase tracking-wider text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <Table2 className="w-4 h-4 text-blue-600" />
              Topic Classification & Comparison Tables
            </span>
            <ChevronDown
              className={`w-4 h-4 text-slate-400 transition-transform ${
                showIntro ? 'rotate-180' : ''
              }`}
            />
          </button>
          {showIntro && (
            <div className="px-5 pb-5 pt-3 border-t border-slate-100">
              <MarkdownContent markdown={moduleData.introMarkdown} />
            </div>
          )}
        </div>
      )}

      {/* Clean White Filter Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3 shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
        <div className="flex flex-wrap items-center gap-1.5">
          {difficulties.length > 2 &&
            difficulties.map((diff) => (
              <button
                key={diff}
                type="button"
                onClick={() => setSelectedDifficulty(diff)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  selectedDifficulty === diff
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                {diff}
              </button>
            ))}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            aria-label="Filter by completion status"
            className="px-2.5 py-1 rounded-md text-xs font-semibold bg-slate-50 border border-slate-200 text-slate-700 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            <option value="all">All ({moduleData.items.length})</option>
            <option value="unseen">Unseen</option>
            <option value="flagged">Bookmarked ({moduleStats.flaggedCount})</option>
            <option value="mastered">Completed ({moduleStats.masteredCount})</option>
          </select>
        </div>

        <div className="relative sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Filter in this module..."
            aria-label="Filter in this module"
            className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500"
          />
        </div>
      </div>

      {/* Question List */}
      {filteredItems.length === 0 ? (
        <div className="rounded-xl bg-white border border-slate-200 p-10 text-center">
          <p className="text-sm font-medium text-slate-600">
            No questions match the selected filters.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedDifficulty('All');
              setStatusFilter('all');
              setKeyword('');
            }}
            className="mt-3 px-4 py-2 rounded-lg text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-100 cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredItems.map((item) => {
            const cid = `${moduleData.id}::${item.id}`;
            return (
              <QuestionCard
                key={cid}
                item={item}
                compositeId={cid}
                studyMode={studyMode}
                forceRevealAll={forceRevealAll}
                isMastered={Boolean(mastered[cid])}
                isFlagged={Boolean(flagged[cid])}
                selectedMcqOption={mcqChoices[cid]}
                highlighted={focusItemId === item.id}
                onToggleMastered={onToggleMastered}
                onToggleFlagged={onToggleFlagged}
                onSelectMcqOption={onSelectMcqOption}
              />
            );
          })}
        </div>
      )}

      {/* Prev / Next Module Footer */}
      <footer className="pt-4 pb-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        {prevModule ? (
          <button
            type="button"
            onClick={() => onSelectModule(prevModule.id)}
            className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-left transition-colors cursor-pointer sm:max-w-[48%]"
          >
            <ChevronLeft className="w-5 h-5 text-slate-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Previous
              </div>
              <div className="text-sm font-semibold text-slate-900 truncate">
                {prevModule.title}
              </div>
            </div>
          </button>
        ) : (
          <div />
        )}

        {nextModule && (
          <button
            type="button"
            onClick={() => onSelectModule(nextModule.id)}
            className="flex items-center justify-end gap-3 px-4 py-3 rounded-xl bg-white border border-slate-200 hover:border-blue-400 text-right transition-colors cursor-pointer sm:max-w-[48%]"
          >
            <div className="min-w-0">
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Next
              </div>
              <div className="text-sm font-semibold text-slate-900 truncate">
                {nextModule.title}
              </div>
            </div>
            <ChevronRight className="w-5 h-5 text-slate-400 shrink-0" />
          </button>
        )}
      </footer>

      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll back to top"
          title="Back to top"
          className="fixed bottom-6 right-6 z-40 p-3 rounded-full bg-white border border-slate-200 text-slate-700 hover:text-blue-600 hover:border-blue-300 shadow-lg transition-all cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
