import { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Award,
  RotateCcw,
  Eye,
  ListChecks,
  LayoutGrid,
  Send,
} from 'lucide-react';
import type { QAItem } from '../types';
import { MarkdownContent } from './MarkdownContent';

interface QuizRunnerProps {
  title: string;
  mcqs: QAItem[];
  moduleId: string;
  mcqChoices: Record<string, string>;
  flagged: Record<string, boolean>;
  onSelectMcqOption: (compositeId: string, key: string) => void;
  onToggleFlagged: (compositeId: string) => void;
  onResetQuiz: () => void;
  onClose?: () => void;
}

function formatSeconds(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function QuizRunner({
  title,
  mcqs,
  moduleId,
  mcqChoices,
  flagged,
  onSelectMcqOption,
  onToggleFlagged,
  onResetQuiz,
  onClose,
}: QuizRunnerProps) {
  const [viewMode, setViewMode] = useState<'exam' | 'list'>('exam');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [revealCurrent, setRevealCurrent] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  // Reset local exam state when switching modules or quiz sets
  useEffect(() => {
    setCurrentIdx(0);
    setSubmitted(false);
    setRevealCurrent(false);
    setElapsedSec(0);
  }, [moduleId, mcqs.length]);

  // Live exam timer while in active unsubmitted exam
  useEffect(() => {
    if (viewMode !== 'exam' || submitted || mcqs.length === 0) return;
    const id = setInterval(() => setElapsedSec((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [viewMode, submitted, mcqs.length]);

  const currentItem = mcqs[currentIdx];

  // Keyboard navigation in Exam Mode (Left/Right arrows, A/B/C/D or 1/2/3/4)
  useEffect(() => {
    if (viewMode !== 'exam' || submitted || !currentItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if (e.key === 'ArrowRight') {
        setCurrentIdx((i) => Math.min(mcqs.length - 1, i + 1));
        setRevealCurrent(false);
      } else if (e.key === 'ArrowLeft') {
        setCurrentIdx((i) => Math.max(0, i - 1));
        setRevealCurrent(false);
      } else {
        const keyMap: Record<string, string> = {
          a: 'A', '1': 'A',
          b: 'B', '2': 'B',
          c: 'C', '3': 'C',
          d: 'D', '4': 'D',
        };
        const optKey = keyMap[e.key.toLowerCase()];
        if (optKey && currentItem.options?.some((o) => o.key === optKey)) {
          onSelectMcqOption(`${moduleId}::${currentItem.id}`, optKey);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, submitted, currentItem, mcqs.length, moduleId, onSelectMcqOption]);

  const stats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    let incorrect = 0;
    for (const q of mcqs) {
      const cid = `${moduleId}::${q.id}`;
      const chosen = mcqChoices[cid];
      if (chosen) {
        answered++;
        if (chosen === q.correctOption) correct++;
        else incorrect++;
      }
    }
    const unanswered = mcqs.length - answered;
    const scorePct = mcqs.length > 0 ? Math.round((correct / mcqs.length) * 100) : 0;
    return { answered, correct, incorrect, unanswered, scorePct };
  }, [mcqs, moduleId, mcqChoices]);

  const handleRetake = () => {
    onResetQuiz();
    setSubmitted(false);
    setRevealCurrent(false);
    setCurrentIdx(0);
    setElapsedSec(0);
  };

  if (mcqs.length === 0) {
    return (
      <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
        No multiple-choice questions are available in this unit yet.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Exam Control Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200/70">
            <button
              type="button"
              onClick={() => setViewMode('exam')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'exam'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Exam Simulator
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              All Questions ({mcqs.length})
            </button>
          </div>

          <span className="text-xs font-medium text-slate-500 hidden sm:inline">
            {title}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {viewMode === 'exam' && (
            <div className="notranslate inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono font-semibold text-slate-700" translate="no">
              <Clock className="w-3.5 h-3.5 text-blue-600" />
              <span>{formatSeconds(elapsedSec)}</span>
            </div>
          )}

          <span className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-100 tabular-nums">
            {stats.answered} / {mcqs.length} Answered
          </span>

          <button
            type="button"
            onClick={handleRetake}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Exit Exam
            </button>
          )}
        </div>
      </div>

      {/* MODE 1: AUTHENTIC EXAM SIMULATOR */}
      {viewMode === 'exam' && !submitted && currentItem && (
        <div className="grid grid-cols-1 xl:grid-cols-[1fr_280px] gap-4 sm:gap-5 items-start">
          {/* Active Question Card */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden min-w-0">
            {/* Progress Strip */}
            <div className="h-1.5 w-full bg-slate-100">
              <div
                className="h-full bg-blue-600 transition-all duration-300"
                style={{ width: `${((currentIdx + 1) / mcqs.length) * 100}%` }}
              />
            </div>

            <div className="p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6">
              {/* Top Question Meta */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="notranslate px-2.5 py-1 rounded-md text-xs font-bold bg-blue-50 text-blue-700 border border-blue-100 font-mono" translate="no">
                    Question {currentIdx + 1} of {mcqs.length}
                  </span>
                  {currentItem.section && (
                    <span className="text-xs text-slate-400">{currentItem.section}</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleFlagged(`${moduleId}::${currentItem.id}`)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                      flagged[`${moduleId}::${currentItem.id}`]
                        ? 'bg-amber-50 border-amber-200 text-amber-700'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Bookmark
                      className={`w-3.5 h-3.5 ${
                        flagged[`${moduleId}::${currentItem.id}`] ? 'fill-current' : ''
                      }`}
                    />
                    <span>Flag for Review</span>
                  </button>
                </div>
              </div>

              {/* Prompt */}
              <h3 className="text-base sm:text-lg lg:text-xl font-bold text-slate-900 leading-relaxed break-words">
                <MarkdownContent markdown={currentItem.question} inline />
              </h3>

              {/* Options */}
              <div className="space-y-3">
                {currentItem.options?.map((opt) => {
                  const cid = `${moduleId}::${currentItem.id}`;
                  const isSelected = mcqChoices[cid] === opt.key;
                  const isCorrect = currentItem.correctOption === opt.key;

                  let cardClass =
                    'border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/30 text-slate-800';
                  let keyClass = 'bg-slate-100 text-slate-700 border border-slate-200';

                  if (revealCurrent) {
                    if (isCorrect) {
                      cardClass = 'border-emerald-400 bg-emerald-50/70 text-slate-900';
                      keyClass = 'bg-emerald-600 text-white border-emerald-600';
                    } else if (isSelected && !isCorrect) {
                      cardClass = 'border-rose-400 bg-rose-50/70 text-slate-900';
                      keyClass = 'bg-rose-600 text-white border-rose-600';
                    }
                  } else if (isSelected) {
                    cardClass = 'border-blue-600 bg-blue-50/60 text-slate-900 ring-1 ring-blue-600/20';
                    keyClass = 'bg-blue-600 text-white border-blue-600';
                  }

                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => onSelectMcqOption(cid, opt.key)}
                      className={`w-full text-left px-4 py-3.5 rounded-xl border text-[15px] transition-all flex items-start gap-3.5 cursor-pointer ${cardClass}`}
                    >
                      <span
                        translate="no"
                        className={`notranslate w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 transition-colors ${keyClass}`}
                      >
                        {opt.key}
                      </span>
                      <span className="flex-1 leading-relaxed">
                        <MarkdownContent markdown={opt.text} inline />
                      </span>
                      {revealCurrent && isCorrect && (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      )}
                      {revealCurrent && isSelected && !isCorrect && (
                        <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Optional Check Answer Reveal */}
              {revealCurrent && currentItem.answerMarkdown && (
                <div className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                    Correct Answer: Option {currentItem.correctOption}
                  </div>
                  <MarkdownContent markdown={currentItem.answerMarkdown} />
                </div>
              )}

              {/* Footer Controls */}
              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentIdx === 0}
                    onClick={() => {
                      setCurrentIdx((i) => Math.max(0, i - 1));
                      setRevealCurrent(false);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold text-slate-700 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Previous
                  </button>

                  <button
                    type="button"
                    onClick={() => setRevealCurrent((r) => !r)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span key={revealCurrent ? 'hide' : 'chk'}>
                      {revealCurrent ? 'Hide Explanation' : 'Check Answer'}
                    </span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {currentIdx < mcqs.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentIdx((i) => Math.min(mcqs.length - 1, i + 1));
                        setRevealCurrent(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
                    >
                      Next Question
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSubmitted(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Submit Exam
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right Question Palette Sidebar */}
          <aside className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Question Navigator
              </h4>
              <span className="text-[11px] font-medium text-slate-400">
                Keys: A-D / ← →
              </span>
            </div>

            <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 xl:grid-cols-5 gap-2">
              {mcqs.map((q, idx) => {
                const cid = `${moduleId}::${q.id}`;
                const isAnswered = Boolean(mcqChoices[cid]);
                const isFlagged = Boolean(flagged[cid]);
                const isActive = idx === currentIdx;

                return (
                  <button
                    key={cid}
                    type="button"
                    onClick={() => {
                      setCurrentIdx(idx);
                      setRevealCurrent(false);
                    }}
                    className={`relative h-9 rounded-lg text-xs font-bold transition-all cursor-pointer tabular-nums border ${
                      isActive
                        ? 'ring-2 ring-blue-600 border-blue-600 bg-blue-50 text-blue-700'
                        : isAnswered
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {idx + 1}
                    {isFlagged && (
                      <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-500 border-2 border-white" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-1.5 text-[11px] text-slate-500">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-blue-600 inline-block" />
                <span>Answered ({stats.answered})</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded bg-slate-100 border border-slate-200 inline-block" />
                <span>Remaining ({stats.unanswered})</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-full bg-amber-500 inline-block" />
                <span>Flagged for review</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setSubmitted(true)}
              className="w-full py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              Finish & Grade Exam
            </button>
          </aside>
        </div>
      )}

      {/* MODE 2: OFFICIAL SCORECARD + FULL REVIEW */}
      {viewMode === 'exam' && submitted && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div
                  className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                    stats.scorePct >= 70
                      ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                      : 'bg-amber-50 text-amber-600 border border-amber-200'
                  }`}
                >
                  <Award className="w-7 h-7" />
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Assessment Result
                  </div>
                  <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
                    Score: {stats.scorePct}%{' '}
                    <span
                      className={`text-sm font-semibold ml-2 px-2.5 py-0.5 rounded-full ${
                        stats.scorePct >= 70
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {stats.scorePct >= 70 ? 'Passed' : 'Needs Review'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Completed in {formatSeconds(elapsedSec)} • {stats.correct} correct out of {mcqs.length} questions
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRetake}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                Retake Exam
              </button>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-3 gap-2 sm:gap-4 text-center">
              <div className="p-2.5 sm:p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                <div className="text-[11px] sm:text-xs font-medium text-emerald-700">Correct</div>
                <div className="text-lg sm:text-xl font-bold text-emerald-800 tabular-nums">{stats.correct}</div>
              </div>
              <div className="p-2.5 sm:p-3 rounded-xl bg-rose-50/70 border border-rose-200/70">
                <div className="text-[11px] sm:text-xs font-medium text-rose-700">Incorrect</div>
                <div className="text-lg sm:text-xl font-bold text-rose-800 tabular-nums">{stats.incorrect}</div>
              </div>
              <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] sm:text-xs font-medium text-slate-600">Skipped</div>
                <div className="text-lg sm:text-xl font-bold text-slate-800 tabular-nums">{stats.unanswered}</div>
              </div>
            </div>
          </div>

          {/* Full Answer Key & Explanations Review */}
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
              Detailed Question Review
            </h4>
            {mcqs.map((q, idx) => {
              const cid = `${moduleId}::${q.id}`;
              const chosen = mcqChoices[cid];
              const isCorrect = chosen === q.correctOption;

              return (
                <div
                  key={cid}
                  className={`rounded-2xl bg-white border p-6 space-y-4 ${
                    isCorrect
                      ? 'border-emerald-200'
                      : chosen
                      ? 'border-rose-200'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold font-mono text-slate-500">
                      Question {idx + 1}
                    </span>
                    <span
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-md ${
                        isCorrect
                          ? 'bg-emerald-50 text-emerald-700'
                          : chosen
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {isCorrect ? 'Correct' : chosen ? `Wrong (Selected ${chosen})` : 'Skipped'}
                    </span>
                  </div>

                  <h5 className="text-base font-bold text-slate-900">
                    <MarkdownContent markdown={q.question} inline />
                  </h5>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {q.options?.map((opt) => {
                      const right = opt.key === q.correctOption;
                      const pickedWrong = opt.key === chosen && !right;
                      return (
                        <div
                          key={opt.key}
                          className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                            right
                              ? 'border-emerald-300 bg-emerald-50/70 text-slate-900 font-medium'
                              : pickedWrong
                              ? 'border-rose-300 bg-rose-50/70 text-slate-900'
                              : 'border-slate-100 bg-slate-50/50 text-slate-600'
                          }`}
                        >
                          <span className="font-bold font-mono">{opt.key})</span>
                          <span className="flex-1">
                            <MarkdownContent markdown={opt.text} inline />
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {q.answerMarkdown && (
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 text-sm">
                      <MarkdownContent markdown={q.answerMarkdown} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODE 3: ALL-IN-ONE LIST MODE */}
      {viewMode === 'list' && (
        <div className="space-y-4">
          {mcqs.map((q, idx) => {
            const cid = `${moduleId}::${q.id}`;
            const chosen = mcqChoices[cid];
            const hasAnswered = Boolean(chosen);
            return (
              <article
                key={cid}
                id={`q-${q.id}`}
                className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="notranslate px-2.5 py-0.5 rounded-md text-xs font-bold bg-violet-50 text-violet-700 border border-violet-200 font-mono" translate="no">
                    Q{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => onToggleFlagged(cid)}
                    className={`p-1.5 rounded-lg border text-xs cursor-pointer ${
                      flagged[cid]
                        ? 'bg-amber-50 border-amber-200 text-amber-600'
                        : 'bg-white border-slate-200 text-slate-400 hover:text-slate-700'
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${flagged[cid] ? 'fill-current' : ''}`} />
                  </button>
                </div>

                <h3 className="text-lg font-bold text-slate-900">
                  <MarkdownContent markdown={q.question} inline />
                </h3>

                <div className="space-y-2">
                  {q.options?.map((opt) => {
                    const isSelected = chosen === opt.key;
                    const isCorrect = q.correctOption === opt.key;
                    let cls =
                      'border-slate-200 bg-slate-50/50 hover:border-blue-400 hover:bg-blue-50/40 text-slate-800';
                    if (hasAnswered) {
                      if (isCorrect) cls = 'border-emerald-300 bg-emerald-50/70 text-slate-900';
                      else if (isSelected) cls = 'border-rose-300 bg-rose-50/70 text-slate-900';
                    }
                    return (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => onSelectMcqOption(cid, opt.key)}
                        className={`w-full text-left px-4 py-3 rounded-xl border text-sm flex items-start gap-3 cursor-pointer ${cls}`}
                      >
                        <span className="font-bold font-mono">{opt.key})</span>
                        <span className="flex-1">
                          <MarkdownContent markdown={opt.text} inline />
                        </span>
                      </button>
                    );
                  })}
                </div>

                {hasAnswered && q.answerMarkdown && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100">
                    <div className="text-xs font-bold text-emerald-700 mb-1">
                      Correct Answer: Option {q.correctOption}
                    </div>
                    <MarkdownContent markdown={q.answerMarkdown} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
