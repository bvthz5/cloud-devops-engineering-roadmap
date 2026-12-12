import { useState, useEffect } from 'react';
import {
  CheckCircle2,
  Bookmark,
  Eye,
  EyeOff,
  Check,
  XCircle,
} from 'lucide-react';
import type { QAItem, StudyMode } from '../types';
import { MarkdownContent } from './MarkdownContent';

interface QuestionCardProps {
  item: QAItem;
  compositeId: string;
  studyMode: StudyMode;
  forceRevealAll: boolean;
  isMastered: boolean;
  isFlagged: boolean;
  selectedMcqOption?: string;
  highlighted?: boolean;
  onToggleMastered: (id: string) => void;
  onToggleFlagged: (id: string) => void;
  onSelectMcqOption: (id: string, key: string) => void;
}

function difficultyBadgeClass(diff: string): string {
  switch (diff.toLowerCase()) {
    case 'beginner':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'intermediate':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'advanced':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    case 'scenario':
      return 'bg-orange-50 text-orange-700 border-orange-200';
    case 'mcq':
      return 'bg-violet-50 text-violet-700 border-violet-200';
    case 'rapid-fire':
      return 'bg-sky-50 text-sky-700 border-sky-200';
    default:
      return 'bg-slate-100 text-slate-700 border-slate-200';
  }
}

export function QuestionCard({
  item,
  compositeId,
  studyMode,
  forceRevealAll,
  isMastered,
  isFlagged,
  selectedMcqOption,
  highlighted = false,
  onToggleMastered,
  onToggleFlagged,
  onSelectMcqOption,
}: QuestionCardProps) {
  const [revealed, setRevealed] = useState(studyMode === 'read');

  useEffect(() => {
    if (studyMode === 'read') {
      setRevealed(true);
    } else {
      setRevealed(forceRevealAll);
    }
  }, [studyMode, forceRevealAll]);

  const isMcq = item.kind === 'mcq' && item.options && item.options.length > 0;
  const hasAnsweredMcq = Boolean(selectedMcqOption);
  const showAnswer = isMcq
    ? studyMode === 'read' || hasAnsweredMcq || revealed
    : revealed;

  return (
    <article
      id={`q-${item.id}`}
      className={`rounded-2xl border transition-all bg-white min-w-0 ${
        highlighted
          ? 'border-blue-500 ring-2 ring-blue-500/20 shadow-md'
          : isMastered
          ? 'border-emerald-300 shadow-[0_1px_3px_rgba(15,23,42,0.03)]'
          : 'border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:border-slate-300'
      }`}
    >
      {/* Question Header */}
      <div className="p-4 sm:p-6 lg:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="notranslate px-2.5 py-0.5 rounded-md text-xs font-bold bg-blue-50 text-blue-700 border border-blue-100 font-mono" translate="no">
              {item.number}
            </span>
            <span
              className={`px-2.5 py-0.5 rounded-md text-[11px] font-semibold border ${difficultyBadgeClass(
                item.difficulty
              )}`}
            >
              {item.difficulty}
            </span>
            {item.section && (
              <span className="text-xs text-slate-400 truncate max-w-[300px]" title={item.section}>
                {item.section}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onToggleFlagged(compositeId)}
              aria-label={isFlagged ? 'Remove bookmark' : 'Bookmark question'}
              title={isFlagged ? 'Bookmarked' : 'Bookmark for review'}
              className={`p-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                isFlagged
                  ? 'bg-amber-50 border-amber-200 text-amber-600'
                  : 'bg-white border-slate-200 text-slate-400 hover:text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${isFlagged ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => onToggleMastered(compositeId)}
              aria-label={isMastered ? 'Unmark completed' : 'Mark as completed'}
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                isMastered
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span key={isMastered ? 'done' : 'mark'} className="hidden sm:inline">
                {isMastered ? 'Completed' : 'Mark Done'}
              </span>
            </button>
          </div>
        </div>

        {/* Question Prompt */}
        <h3 className="text-base sm:text-lg lg:text-[19px] font-bold text-slate-900 leading-snug tracking-[-0.01em] break-words">
          <MarkdownContent markdown={item.question} inline />
        </h3>

        {/* Interactive MCQ Options */}
        {isMcq && item.options && (
          <div className="mt-4 space-y-2">
            {item.options.map((opt) => {
              const isSelected = selectedMcqOption === opt.key;
              const isCorrect = item.correctOption === opt.key;
              const revealState = hasAnsweredMcq || studyMode === 'read';

              let optionStyle =
                'border-slate-200 bg-slate-50/50 hover:border-blue-400 hover:bg-blue-50/40 text-slate-800';
              if (revealState) {
                if (isCorrect) {
                  optionStyle = 'border-emerald-300 bg-emerald-50/70 text-slate-900';
                } else if (isSelected && !isCorrect) {
                  optionStyle = 'border-rose-300 bg-rose-50/70 text-slate-900';
                }
              }

              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => onSelectMcqOption(compositeId, opt.key)}
                  className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition-all flex items-start gap-3 cursor-pointer ${optionStyle}`}
                >
                  <span
                    translate="no"
                    className={`notranslate w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                      revealState && isCorrect
                        ? 'bg-emerald-600 text-white'
                        : revealState && isSelected && !isCorrect
                        ? 'bg-rose-600 text-white'
                        : isSelected
                        ? 'bg-blue-600 text-white'
                        : 'bg-white border border-slate-200 text-slate-600'
                    }`}
                  >
                    {opt.key}
                  </span>
                  <span className="flex-1 leading-relaxed">
                    <MarkdownContent markdown={opt.text} inline />
                  </span>
                  {revealState && isCorrect && (
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-1" />
                  )}
                  {revealState && isSelected && !isCorrect && (
                    <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-1" />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Practice Recall Toggle */}
      {studyMode === 'practice' && !isMcq && (
        <div className="px-6 sm:px-7 pb-5">
          <button
            type="button"
            onClick={() => setRevealed((r) => !r)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
          >
            {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span key={revealed ? 'hide' : 'reveal'}>{revealed ? 'Hide Answer' : 'Reveal Answer'}</span>
          </button>
        </div>
      )}

      {/* Answer / Explanation */}
      {showAnswer && item.answerMarkdown && (
        <div className="px-4 sm:px-6 lg:px-7 pb-5 sm:pb-7 pt-4 sm:pt-5 border-t border-slate-100 bg-[#fcfdfe] rounded-b-2xl min-w-0">
          {isMcq && item.correctOption && (
            <div className="mb-2 text-xs font-bold text-emerald-700 uppercase tracking-wide">
              Correct Answer: Option {item.correctOption}
            </div>
          )}
          <MarkdownContent markdown={item.answerMarkdown} />
        </div>
      )}
    </article>
  );
}
