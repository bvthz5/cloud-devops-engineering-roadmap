import { useState, useEffect, useMemo } from 'react';
import {
  Clock,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Award,
  RotateCcw,
  Eye,
  ListChecks,
  LayoutGrid,
  Send,
  ShieldAlert,
  Sparkles,
  FileText,
  Sliders,
  Play,
  RefreshCw,
} from 'lucide-react';
import type { QAItem } from '../types';
import { MarkdownContent } from './MarkdownContent';
import { ExamQuestionBody, CaseStudyPane } from './ExamQuestionBody';
import {
  buildExamSlate,
  detectDifficultyCapabilities,
  detectExamTracks,
  getExamTrackConfig,
  getOrInitAttemptState,
  gradeExamItem,
  startNextAttemptState,
  type ExamAttemptState,
  type ExamDifficultyChoice,
} from '../utils/examEngine';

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

function getFormatLabel(q: QAItem): string {
  if (q.caseStudy) {
    if (q.questionType === 'multi') return 'Case Study · Multi-Select';
    if (q.questionType === 'reorder') return 'Case Study · Sequence';
    if (q.questionType === 'dropdown') return 'Case Study · Config';
    return 'Case Study';
  }
  switch (q.questionType) {
    case 'multi':
      return `Multi-Select (${q.selectCount || q.correctOptions?.length || 2})`;
    case 'reorder':
      return 'Build List Reorder';
    case 'dropdown':
      return 'Active Screen';
    default:
      return 'Single Choice';
  }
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
  const examTracks = useMemo(() => detectExamTracks(mcqs), [mcqs]);
  const hasMultipleTracks = examTracks.length > 1;
  const defaultTrackId = examTracks[0]?.trackId || null;

  const [selectedTrack, setSelectedTrack] = useState<string | null>(() => defaultTrackId);
  const activeTrack =
    selectedTrack && examTracks.some((t) => t.trackId === selectedTrack)
      ? selectedTrack
      : defaultTrackId;
  const activeTrackConfig = useMemo(() => getExamTrackConfig(activeTrack), [activeTrack]);
  const capabilities = useMemo(
    () => detectDifficultyCapabilities(mcqs, activeTrack),
    [mcqs, activeTrack]
  );

  const [difficulty, setDifficulty] = useState<ExamDifficultyChoice>(() =>
    capabilities.hasLevels ? 'hard' : 'all'
  );
  const [phase, setPhase] = useState<'welcome' | 'active'>(() =>
    capabilities.hasLevels ? 'welcome' : 'active'
  );
  const [viewMode, setViewMode] = useState<'exam' | 'list'>('exam');
  const [currentIdx, setCurrentIdx] = useState(0);
  const [submitted, setSubmitted] = useState(false);
  const [revealCurrent, setRevealCurrent] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const [attemptState, setAttemptState] = useState<ExamAttemptState>(() =>
    getOrInitAttemptState(moduleId, capabilities.hasLevels ? 'hard' : 'all', activeTrack)
  );

  useEffect(() => {
    const initialTrack = examTracks[0]?.trackId || null;
    const initCaps = detectDifficultyCapabilities(mcqs, initialTrack);
    const defaultDiff: ExamDifficultyChoice = initCaps.hasLevels ? 'hard' : 'all';
    setSelectedTrack(initialTrack);
    setDifficulty(defaultDiff);
    setPhase(initCaps.hasLevels ? 'welcome' : 'active');
    setAttemptState(getOrInitAttemptState(moduleId, defaultDiff, initialTrack));
    setCurrentIdx(0);
    setSubmitted(false);
    setRevealCurrent(false);
    setElapsedSec(0);
  }, [moduleId, mcqs.length]);

  const handleSelectTrack = (nextTrack: string) => {
    if (nextTrack === activeTrack) return;
    onResetQuiz();
    const nextCaps = detectDifficultyCapabilities(mcqs, nextTrack);
    const nextDiff: ExamDifficultyChoice = nextCaps.hasLevels ? (difficulty === 'all' ? 'hard' : difficulty) : 'all';
    setSelectedTrack(nextTrack);
    setDifficulty(nextDiff);
    setPhase(nextCaps.hasLevels ? 'welcome' : 'active');
    setAttemptState(getOrInitAttemptState(moduleId, nextDiff, nextTrack));
    setCurrentIdx(0);
    setSubmitted(false);
    setRevealCurrent(false);
    setElapsedSec(0);
  };

  const handleSelectDifficulty = (nextDiff: ExamDifficultyChoice) => {
    if (nextDiff === difficulty) return;
    onResetQuiz();
    setDifficulty(nextDiff);
    setAttemptState(getOrInitAttemptState(moduleId, nextDiff, activeTrack));
    setCurrentIdx(0);
    setSubmitted(false);
    setRevealCurrent(false);
    setElapsedSec(0);
  };

  const preparedSlate = useMemo(
    () => buildExamSlate(mcqs, difficulty, attemptState, activeTrack),
    [mcqs, difficulty, attemptState, activeTrack]
  );

  // Live exam timer while active and unsubmitted (countdown 45:00 for AZ-900, 100:00 for AZ-104)
  useEffect(() => {
    if (phase !== 'active' || viewMode !== 'exam' || submitted || preparedSlate.length === 0) {
      return;
    }
    const id = setInterval(() => {
      setElapsedSec((t) => {
        const next = t + 1;
        if (capabilities.hasLevels && next >= activeTrackConfig.durationSeconds) {
          setSubmitted(true);
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [phase, viewMode, submitted, preparedSlate.length, capabilities.hasLevels, activeTrackConfig.durationSeconds]);

  const currentPrepared = preparedSlate[currentIdx];
  const currentItem = currentPrepared?.item;

  // Keyboard navigation in single-choice Exam Mode (Left/Right arrows, A/B/C/D or 1/2/3/4)
  useEffect(() => {
    if (phase !== 'active' || viewMode !== 'exam' || submitted || !currentPrepared) return;
    const item = currentPrepared.item;
    const qType = item.questionType || 'single';

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

      if (e.key === 'ArrowRight') {
        setCurrentIdx((i) => Math.min(preparedSlate.length - 1, i + 1));
        setRevealCurrent(false);
      } else if (e.key === 'ArrowLeft') {
        setCurrentIdx((i) => Math.max(0, i - 1));
        setRevealCurrent(false);
      } else if (qType === 'single' && !revealCurrent) {
        const keyMap: Record<string, string> = {
          a: 'A', '1': 'A',
          b: 'B', '2': 'B',
          c: 'C', '3': 'C',
          d: 'D', '4': 'D',
        };
        const dispKey = keyMap[e.key.toLowerCase()];
        const matched = currentPrepared.displayOptions.find((o) => o.displayKey === dispKey);
        if (matched) {
          onSelectMcqOption(`${moduleId}::${item.id}`, matched.sourceKey);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, viewMode, submitted, currentPrepared, preparedSlate.length, moduleId, revealCurrent, onSelectMcqOption]);

  const slateBreakdown = useMemo(() => {
    let standalone = 0;
    let multi = 0;
    let reorder = 0;
    let dropdown = 0;
    const caseIds = new Set<string>();
    let caseQuestions = 0;

    for (const p of preparedSlate) {
      const q = p.item;
      if (q.caseStudy?.id) {
        caseIds.add(q.caseStudy.id);
        caseQuestions++;
      } else {
        standalone++;
      }
      if (q.questionType === 'multi') multi++;
      else if (q.questionType === 'reorder') reorder++;
      else if (q.questionType === 'dropdown') dropdown++;
    }

    return {
      standalone,
      multi,
      reorder,
      dropdown,
      caseStudyCount: caseIds.size,
      caseQuestions,
    };
  }, [preparedSlate]);

  const stats = useMemo(() => {
    let answered = 0;
    let correct = 0;
    let incorrect = 0;
    const byDomain: Record<string, { total: number; correct: number }> = {};
    for (const dom of activeTrackConfig.domains) {
      byDomain[dom.id] = { total: 0, correct: 0 };
    }

    for (const p of preparedSlate) {
      const q = p.item;
      const cid = `${moduleId}::${q.id}`;
      const res = gradeExamItem(q, mcqChoices[cid]);
      if (q.domainId && byDomain[q.domainId]) {
        byDomain[q.domainId].total++;
        if (res.answered && res.correct) {
          byDomain[q.domainId].correct++;
        }
      }
      if (res.answered) {
        answered++;
        if (res.correct) correct++;
        else incorrect++;
      }
    }
    const total = preparedSlate.length;
    const unanswered = total - answered;
    const scorePct = total > 0 ? Math.round((correct / total) * 100) : 0;
    const scaledScore = total > 0 ? Math.round((correct / total) * 1000) : 0;
    return { total, answered, correct, incorrect, unanswered, scorePct, scaledScore, byDomain };
  }, [preparedSlate, moduleId, mcqChoices, activeTrackConfig.domains]);

  const remainingSec = Math.max(0, activeTrackConfig.durationSeconds - elapsedSec);
  const isLowTime = capabilities.hasLevels && remainingSec <= 300;
  const activeDurationMinutes = Math.round(activeTrackConfig.durationSeconds / 60);

  const handleRetake = () => {
    onResetQuiz();
    const nextAttempt = startNextAttemptState(
      moduleId,
      difficulty,
      preparedSlate.map((p) => p.item),
      activeTrack
    );
    setAttemptState(nextAttempt);
    setSubmitted(false);
    setRevealCurrent(false);
    setCurrentIdx(0);
    setElapsedSec(0);
    setPhase('active');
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
      {/* Separate Certification Exam Track Switcher (AZ-900 vs AZ-104) */}
      {hasMultipleTracks && (
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 sm:p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Select Certification Exam Track (Topic-Isolated Banks)
            </span>
            <span className="text-[11px] font-semibold text-slate-400">
              {activeTrackConfig.fullTitle} · {activeDurationMinutes} min · {activeTrackConfig.domains.length} Official Domains
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {examTracks.map((trk) => {
              const isSelected = activeTrack === trk.trackId;
              const activeBorder =
                trk.trackId === 'AZ-104'
                  ? 'border-indigo-600 bg-indigo-50/70 ring-1 ring-indigo-600/20'
                  : 'border-blue-600 bg-blue-50/70 ring-1 ring-blue-600/20';
              const badgeColor =
                trk.trackId === 'AZ-104'
                  ? isSelected
                    ? 'bg-indigo-600 text-white'
                    : 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                  : isSelected
                  ? 'bg-blue-600 text-white'
                  : 'bg-blue-50 text-blue-700 border border-blue-200';
              return (
                <button
                  key={trk.trackId}
                  type="button"
                  onClick={() => handleSelectTrack(trk.trackId)}
                  className={`flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    isSelected
                      ? activeBorder
                      : 'border-slate-200 bg-slate-50/60 hover:bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-md text-xs font-bold ${badgeColor}`}>
                        {trk.trackId}
                      </span>
                      <span className="text-sm font-bold text-slate-900 truncate">
                        {trk.config.fullTitle.replace(`${trk.trackId} · `, '')}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {Math.round(trk.config.durationSeconds / 60)} min · {trk.config.targetQuestions} Qs/exam ·{' '}
                      {trk.config.domains.length} Domains
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs font-bold text-slate-800 tabular-nums">
                      {trk.totalCount} Qs
                    </div>
                    <div className="text-[10px] font-medium text-slate-500 tabular-nums">
                      {trk.easyCount} Easy · {trk.hardCount} Hard
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Top Exam Control Bar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center gap-3">
          {capabilities.hasLevels && (
            <div className="inline-flex rounded-lg bg-slate-100 p-1 border border-slate-200/80">
              <button
                type="button"
                onClick={() => handleSelectDifficulty('easy')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  difficulty === 'easy'
                    ? 'bg-emerald-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                Easy Mode ({capabilities.easyCount})
              </button>
              <button
                type="button"
                onClick={() => handleSelectDifficulty('hard')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  difficulty === 'hard'
                    ? 'bg-rose-600 text-white shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                Hard Mode ({capabilities.hardCount})
              </button>
            </div>
          )}

          {phase === 'active' && (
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
                All Questions ({preparedSlate.length})
              </button>
            </div>
          )}

          {!capabilities.hasLevels && (
            <span className="text-xs font-medium text-slate-500 hidden sm:inline">
              {title}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {capabilities.hasLevels && (
            <span className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 tabular-nums">
              Attempt #{attemptState.attemptNumber}
            </span>
          )}

          {phase === 'active' && viewMode === 'exam' && (
            <div
              className={`notranslate inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-mono font-semibold ${
                isLowTime
                  ? 'bg-rose-50 border-rose-200 text-rose-700'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
              }`}
              translate="no"
              title={
                capabilities.hasLevels
                  ? `Official ${activeTrackConfig.shortTitle} ${activeDurationMinutes}-minute countdown`
                  : 'Elapsed time'
              }
            >
              <Clock className={`w-3.5 h-3.5 ${isLowTime ? 'text-rose-600' : 'text-blue-600'}`} />
              <span>
                {capabilities.hasLevels ? `Time Left: ${formatSeconds(remainingSec)}` : formatSeconds(elapsedSec)}
              </span>
            </div>
          )}

          {phase === 'active' && (
            <span className="text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-100 tabular-nums">
              {stats.answered} / {stats.total} Answered
            </span>
          )}

          {phase === 'active' && (
            <button
              type="button"
              onClick={handleRetake}
              title="Generate a fresh attempt with rotated question styles & shuffled choices"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New Pattern
            </button>
          )}

          {capabilities.hasLevels && phase === 'active' && (
            <button
              type="button"
              onClick={() => setPhase('welcome')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5" />
              Briefing
            </button>
          )}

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

      {/* PEARSON VUE STYLE EXAM WELCOME / BRIEFING SCREEN */}
      {phase === 'welcome' && (
        <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 lg:p-10 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-100">
            <div>
              <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md text-xs font-bold uppercase tracking-wider mb-2 bg-slate-100 text-slate-700">
                {activeTrackConfig.shortTitle} ·{' '}
                {difficulty === 'hard' ? 'Hard Mode · Real Exam Simulation' : 'Easy Mode · Fundamentals Drill'}
              </div>
              <h2 className="text-2xl font-bold text-slate-900">
                {activeTrackConfig.fullTitle} —{' '}
                {difficulty === 'hard' ? 'Hard Exam Simulation' : 'Easy Knowledge Check'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 mt-1">
                100% pure {activeTrackConfig.shortTitle} syllabus topics. Anti-memorization active: every new attempt rotates unseen questions, flips question formats, and permutes every option &amp; dropdown order.
              </p>
            </div>
            <span className="self-start sm:self-center px-3 py-1.5 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-xs font-bold tabular-nums shrink-0">
              Attempt #{attemptState.attemptNumber}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
            <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 flex items-center gap-3.5">
              <Clock className="w-5 h-5 text-slate-600 shrink-0" />
              <div>
                <div className="text-xs text-slate-500">
                  Official {activeTrackConfig.shortTitle} Exam Time
                </div>
                <div className="font-bold text-rose-700">{activeDurationMinutes} minutes (Countdown)</div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 flex items-center gap-3.5">
              <ListChecks className="w-5 h-5 text-slate-600 shrink-0" />
              <div>
                <div className="text-xs text-slate-500">Total Exam Questions</div>
                <div className="font-bold text-rose-700 tabular-nums">{preparedSlate.length}</div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 flex items-center gap-3.5">
              <Award className="w-5 h-5 text-slate-600 shrink-0" />
              <div>
                <div className="text-xs text-slate-500">Minimum Score Required to Pass</div>
                <div className="font-bold text-rose-700 tabular-nums">700 / 1000 (70%)</div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 flex items-center gap-3.5">
              <FileText className="w-5 h-5 text-slate-600 shrink-0" />
              <div>
                <div className="text-xs text-slate-500">Standalone Questions</div>
                <div className="font-bold text-slate-900 tabular-nums">
                  {slateBreakdown.standalone}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    ({slateBreakdown.multi} Multi-Select)
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 flex items-center gap-3.5">
              <LayoutGrid className="w-5 h-5 text-slate-600 shrink-0" />
              <div>
                <div className="text-xs text-slate-500">Split-Pane Case Studies</div>
                <div className="font-bold text-slate-900 tabular-nums">
                  {slateBreakdown.caseStudyCount}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    ({slateBreakdown.caseQuestions} linked questions)
                  </span>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-slate-50/80 border border-slate-200/80 flex items-center gap-3.5">
              <Sliders className="w-5 h-5 text-slate-600 shrink-0" />
              <div>
                <div className="text-xs text-slate-500">Interactive Labs (Sequence & Config)</div>
                <div className="font-bold text-slate-900 tabular-nums">
                  {slateBreakdown.reorder + slateBreakdown.dropdown}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    ({slateBreakdown.reorder} Reorder · {slateBreakdown.dropdown} Active Screen)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Official Stratified Domain Breakdown */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Exam Syllabus Weighting ({activeTrackConfig.shortTitle} Official Pattern · {preparedSlate.length} Questions)
            </div>
            <div
              className={`grid grid-cols-1 gap-3 ${
                activeTrackConfig.domains.length >= 5
                  ? 'md:grid-cols-2 lg:grid-cols-3'
                  : 'md:grid-cols-3'
              }`}
            >
              {activeTrackConfig.domains.map((dom) => (
                <div
                  key={dom.id}
                  className="p-3 rounded-lg bg-white border border-slate-200/80 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-xs font-bold text-slate-800">{dom.title}</div>
                    <div className="text-[11px] text-slate-500">Official weight: {dom.weightRange}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100 text-xs font-bold tabular-nums shrink-0">
                    {stats.byDomain[dom.id]?.total ?? 0} Qs
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-500">
              {activeTrackConfig.shortTitle} Bank Pool: <strong>{capabilities.trackPoolCount}</strong> items ({capabilities.easyCount} Easy ·{' '}
              {capabilities.hardCount} Hard). Retaking after submission pulls fresh unseen items/variants.
            </div>
            <button
              type="button"
              onClick={() => setPhase('active')}
              className={`inline-flex items-center gap-2 px-5 py-3 rounded-xl text-white text-sm font-bold shadow-xs cursor-pointer ${
                activeTrack === 'AZ-104'
                  ? 'bg-indigo-600 hover:bg-indigo-700'
                  : 'bg-blue-600 hover:bg-blue-700'
              }`}
            >
              <Play className="w-4 h-4 fill-current" />
              Start {activeTrackConfig.shortTitle} {difficulty === 'hard' ? 'Hard' : 'Easy'} Exam (Attempt #{attemptState.attemptNumber})
            </button>
          </div>
        </div>
      )}

      {/* MODE 1: AUTHENTIC EXAM SIMULATOR */}
      {phase === 'active' && viewMode === 'exam' && !submitted && currentItem && (
        <div
          className={`grid grid-cols-1 gap-4 sm:gap-5 items-start ${
            currentItem.caseStudy
              ? 'xl:grid-cols-[1.05fr_0.95fr]'
              : 'xl:grid-cols-[1fr_280px]'
          }`}
        >
          {/* Active Question Card */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden min-w-0">
            <div className="h-1.5 w-full bg-slate-100">
              <div
                className="h-full bg-blue-600 transition-all duration-300"
                style={{ width: `${((currentIdx + 1) / preparedSlate.length) * 100}%` }}
              />
            </div>

            <div className="p-4 sm:p-6 lg:p-7 space-y-5">
              {/* Top Meta */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="notranslate px-2.5 py-1 rounded-md text-xs font-bold bg-blue-50 text-blue-700 border border-blue-100 font-mono"
                    translate="no"
                  >
                    Question {currentIdx + 1} of {preparedSlate.length}
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                    {getFormatLabel(currentItem)}
                  </span>
                  {currentItem.section && (
                    <span className="text-xs text-slate-400">{currentItem.section}</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {mcqChoices[`${moduleId}::${currentItem.id}`] && !revealCurrent && (
                    <button
                      type="button"
                      onClick={() => onSelectMcqOption(`${moduleId}::${currentItem.id}`, '')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-600 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Reset Answer
                    </button>
                  )}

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
                    <span>Review later</span>
                  </button>
                </div>
              </div>

              {/* Prompt */}
              <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-relaxed break-words">
                <MarkdownContent markdown={currentItem.question} inline />
              </h3>

              {/* Interactive Body (Single / Multi / Reorder / Dropdown) */}
              <ExamQuestionBody
                prepared={currentPrepared}
                rawChoice={mcqChoices[`${moduleId}::${currentItem.id}`]}
                revealResult={revealCurrent}
                onChangeChoice={(val) => onSelectMcqOption(`${moduleId}::${currentItem.id}`, val)}
              />

              {/* Check Answer Reveal */}
              {revealCurrent && (
                <div className="p-4 sm:p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  {(() => {
                    const grade = gradeExamItem(
                      currentItem,
                      mcqChoices[`${moduleId}::${currentItem.id}`]
                    );
                    return (
                      <div
                        className={`text-xs font-bold uppercase tracking-wider ${
                          grade.correct ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {grade.correct ? 'Correct' : 'Incorrect / Incomplete'} · Correct Answer:{' '}
                        {grade.expectedText}
                      </div>
                    );
                  })()}
                  {currentItem.answerMarkdown && (
                    <MarkdownContent markdown={currentItem.answerMarkdown} />
                  )}
                </div>
              )}

              {/* Footer Nav */}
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
                    Back
                  </button>

                  <button
                    type="button"
                    onClick={() => setRevealCurrent((r) => !r)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{revealCurrent ? 'Hide Explanation' : 'Check Answer'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  {currentIdx < preparedSlate.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setCurrentIdx((i) => Math.min(preparedSlate.length - 1, i + 1));
                        setRevealCurrent(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shadow-xs"
                    >
                      Next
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

              {/* Compact palette below question when Split-Pane Case Study occupies right column */}
              {currentItem.caseStudy && (
                <div className="pt-4 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-bold uppercase tracking-wider">Question Navigator</span>
                    <button
                      type="button"
                      onClick={() => setSubmitted(true)}
                      className="font-semibold text-slate-800 hover:text-blue-700 cursor-pointer"
                    >
                      Finish &amp; Grade Exam →
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {preparedSlate.map((p, idx) => {
                      const cid = `${moduleId}::${p.item.id}`;
                      const isDone = gradeExamItem(p.item, mcqChoices[cid]).answered;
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
                          className={`relative w-8 h-8 rounded-lg text-xs font-bold transition-all cursor-pointer tabular-nums border ${
                            isActive
                              ? 'ring-2 ring-blue-600 border-blue-600 bg-blue-50 text-blue-700'
                              : isDone
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {idx + 1}
                          {isFlagged && (
                            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-500" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* RIGHT PANE: Either Split-Pane Case Study OR Standalone Question Navigator */}
          {currentItem.caseStudy ? (
            <CaseStudyPane caseStudy={currentItem.caseStudy} />
          ) : (
            <aside className="rounded-2xl bg-white border border-slate-200 p-5 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Question Navigator
                </h4>
                <span className="text-[11px] font-medium text-slate-400">
                  {(currentItem.questionType || 'single') === 'single' ? 'Keys: A-D / ← →' : '← →'}
                </span>
              </div>

              <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 xl:grid-cols-5 gap-2">
                {preparedSlate.map((p, idx) => {
                  const cid = `${moduleId}::${p.item.id}`;
                  const isDone = gradeExamItem(p.item, mcqChoices[cid]).answered;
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
                          : isDone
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
                  <span>Review later</span>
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
          )}
        </div>
      )}

      {/* MODE 2: OFFICIAL SCORECARD + FULL REVIEW */}
      {phase === 'active' && viewMode === 'exam' && submitted && (
        <div className="space-y-6">
          <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div
                  className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 ${
                    stats.scaledScore >= 700
                      ? 'bg-emerald-50 text-emerald-600 border border-emerald-200'
                      : 'bg-rose-50 text-rose-600 border border-rose-200'
                  }`}
                >
                  <Award className="w-7 h-7" />
                </div>
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Microsoft-Style Scaled Score (Min Passing: 700)
                  </div>
                  <h3 className="text-2xl font-bold text-slate-900 mt-0.5">
                    {stats.scaledScore} / 1000 ({stats.scorePct}%){' '}
                    <span
                      className={`text-sm font-semibold ml-2 px-2.5 py-0.5 rounded-full ${
                        stats.scaledScore >= 700
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-rose-50 text-rose-700 border border-rose-200'
                      }`}
                    >
                      {stats.scaledScore >= 700 ? 'PASS' : 'FAIL — Needs Review'}
                    </span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Attempt #{attemptState.attemptNumber} • Completed in {formatSeconds(elapsedSec)} •{' '}
                    {stats.correct} correct out of {stats.total} questions
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRetake}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                <RotateCcw className="w-4 h-4" />
                Retake with New Pattern (Attempt #{attemptState.attemptNumber + 1})
              </button>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-100 grid grid-cols-3 gap-2 sm:gap-4 text-center">
              <div className="p-2.5 sm:p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
                <div className="text-[11px] sm:text-xs font-medium text-emerald-700">Correct</div>
                <div className="text-lg sm:text-xl font-bold text-emerald-800 tabular-nums">
                  {stats.correct}
                </div>
              </div>
              <div className="p-2.5 sm:p-3 rounded-xl bg-rose-50/70 border border-rose-200/70">
                <div className="text-[11px] sm:text-xs font-medium text-rose-700">Incorrect</div>
                <div className="text-lg sm:text-xl font-bold text-rose-800 tabular-nums">
                  {stats.incorrect}
                </div>
              </div>
              <div className="p-2.5 sm:p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-[11px] sm:text-xs font-medium text-slate-600">Skipped / Partial</div>
                <div className="text-lg sm:text-xl font-bold text-slate-800 tabular-nums">
                  {stats.unanswered}
                </div>
              </div>
            </div>

            {capabilities.hasLevels && (
              <div className="mt-5 pt-5 border-t border-slate-100 space-y-2.5">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Performance by Official {activeTrackConfig.shortTitle} Domain
                </div>
                <div
                  className={`grid grid-cols-1 gap-3 ${
                    activeTrackConfig.domains.length >= 5
                      ? 'md:grid-cols-2 lg:grid-cols-3'
                      : 'md:grid-cols-3'
                  }`}
                >
                  {activeTrackConfig.domains.map((dom) => {
                    const dStats = stats.byDomain[dom.id] || { total: 0, correct: 0 };
                    const dPct = dStats.total > 0 ? Math.round((dStats.correct / dStats.total) * 100) : 0;
                    return (
                      <div key={dom.id} className="p-3.5 rounded-xl bg-slate-50/70 border border-slate-200/80 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-slate-800 truncate">{dom.title}</span>
                          <span className="font-bold tabular-nums text-slate-900 shrink-0">
                            {dStats.correct}/{dStats.total} ({dPct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${dPct >= 70 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                            style={{ width: `${dPct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Full Review */}
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
              Detailed Question Review
            </h4>
            {preparedSlate.map((p, idx) => {
              const q = p.item;
              const cid = `${moduleId}::${q.id}`;
              const grade = gradeExamItem(q, mcqChoices[cid]);

              return (
                <div
                  key={cid}
                  className={`rounded-2xl bg-white border p-6 space-y-4 ${
                    grade.correct
                      ? 'border-emerald-200'
                      : grade.answered
                      ? 'border-rose-200'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold font-mono text-slate-500">
                        Question {idx + 1}
                      </span>
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                        {getFormatLabel(q)}
                      </span>
                    </div>
                    <span
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-md ${
                        grade.correct
                          ? 'bg-emerald-50 text-emerald-700'
                          : grade.answered
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {grade.correct ? 'Correct' : grade.answered ? 'Incorrect' : 'Skipped / Incomplete'}
                    </span>
                  </div>

                  <h5 className="text-base font-bold text-slate-900">
                    <MarkdownContent markdown={q.question} inline />
                  </h5>

                  <ExamQuestionBody
                    prepared={p}
                    rawChoice={mcqChoices[cid]}
                    revealResult={true}
                    onChangeChoice={() => {}}
                  />

                  {!grade.correct && (
                    <div className="text-xs font-bold text-emerald-700">
                      Expected: {grade.expectedText}
                    </div>
                  )}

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

      {/* MODE 3: ALL-IN-ONE LIST STUDY MODE */}
      {phase === 'active' && viewMode === 'list' && (
        <div className="space-y-4">
          {preparedSlate.map((p, idx) => {
            const q = p.item;
            const cid = `${moduleId}::${q.id}`;
            const grade = gradeExamItem(q, mcqChoices[cid]);
            const showAnswer = grade.answered;

            return (
              <article
                key={cid}
                id={`q-${q.id}`}
                className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="notranslate px-2.5 py-0.5 rounded-md text-xs font-bold bg-violet-50 text-violet-700 border border-violet-200 font-mono"
                      translate="no"
                    >
                      Q{idx + 1}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      {getFormatLabel(q)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    {mcqChoices[cid] && (
                      <button
                        type="button"
                        onClick={() => onSelectMcqOption(cid, '')}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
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
                </div>

                {q.caseStudy && (
                  <details className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <summary className="text-xs font-bold text-blue-700 cursor-pointer">
                      Expand Case Study Brief: {q.caseStudy.title}
                    </summary>
                    <div className="mt-3 space-y-3">
                      {q.caseStudy.sections.map((sec) => (
                        <div key={sec.id}>
                          <div className="text-xs font-bold text-slate-800">{sec.title}</div>
                          <MarkdownContent markdown={sec.markdown} />
                        </div>
                      ))}
                    </div>
                  </details>
                )}

                <h3 className="text-lg font-bold text-slate-900">
                  <MarkdownContent markdown={q.question} inline />
                </h3>

                <ExamQuestionBody
                  prepared={p}
                  rawChoice={mcqChoices[cid]}
                  revealResult={showAnswer}
                  onChangeChoice={(val) => onSelectMcqOption(cid, val)}
                />

                {showAnswer && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>
                        {grade.correct ? 'Correct! ' : 'Incorrect · '}
                        Expected: {grade.expectedText}
                      </span>
                    </div>
                    {q.answerMarkdown && <MarkdownContent markdown={q.answerMarkdown} />}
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
