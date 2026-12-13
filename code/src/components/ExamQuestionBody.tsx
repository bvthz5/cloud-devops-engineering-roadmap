import { useState, Fragment } from 'react';
import {
  CheckCircle2,
  XCircle,
  ArrowUp,
  ArrowDown,
  Plus,
  X,
  FileText,
  Layers,
  Check,
} from 'lucide-react';
import type { CaseStudyBrief } from '../types';
import {
  parseMultiChoice,
  parseReorderChoice,
  parseDropdownChoice,
  type PreparedExamQuestion,
} from '../utils/examEngine';
import { MarkdownContent } from './MarkdownContent';

interface ExamQuestionBodyProps {
  prepared: PreparedExamQuestion;
  rawChoice?: string;
  revealResult: boolean;
  onChangeChoice: (nextVal: string) => void;
}

export function ExamQuestionBody({
  prepared,
  rawChoice,
  revealResult,
  onChangeChoice,
}: ExamQuestionBodyProps) {
  const { item, displayOptions, shuffledActions, shuffledSlots } = prepared;
  const qType = item.questionType || 'single';

  if (qType === 'multi') {
    const selected = parseMultiChoice(rawChoice);
    const selectedSet = new Set(selected);
    const correctSet = new Set(item.correctOptions || []);
    const maxSelect = item.selectCount || correctSet.size || 2;

    const handleToggle = (sourceKey: string) => {
      if (revealResult) return;
      const next = new Set(selected);
      if (next.has(sourceKey)) {
        next.delete(sourceKey);
      } else {
        if (next.size >= maxSelect) return;
        next.add(sourceKey);
      }
      onChangeChoice(Array.from(next).sort().join(','));
    };

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-600">
            Select <span className="text-blue-700 font-bold">{maxSelect}</span> answer choices:
          </span>
          <span
            className={`px-2 py-0.5 rounded-md font-semibold tabular-nums border ${
              selected.length === maxSelect
                ? 'bg-blue-50 text-blue-700 border-blue-200'
                : 'bg-slate-50 text-slate-500 border-slate-200'
            }`}
          >
            Selected {selected.length} / {maxSelect}
          </span>
        </div>

        {selected.length >= maxSelect && !revealResult && (
          <div className="text-[11px] text-slate-500">
            Maximum selections reached — uncheck an option to pick a different choice.
          </div>
        )}

        <div className="space-y-2.5">
          {displayOptions.map((opt) => {
            const isSelected = selectedSet.has(opt.sourceKey);
            const isCorrect = correctSet.has(opt.sourceKey);

            let cardClass =
              'border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/30 text-slate-800';
            let boxClass = 'border-slate-300 bg-white text-transparent';

            if (revealResult) {
              if (isCorrect && isSelected) {
                cardClass = 'border-emerald-400 bg-emerald-50/70 text-slate-900';
                boxClass = 'border-emerald-600 bg-emerald-600 text-white';
              } else if (isCorrect && !isSelected) {
                cardClass = 'border-amber-400 bg-amber-50/60 text-slate-900';
                boxClass = 'border-amber-600 bg-white text-amber-600';
              } else if (!isCorrect && isSelected) {
                cardClass = 'border-rose-400 bg-rose-50/70 text-slate-900';
                boxClass = 'border-rose-600 bg-rose-600 text-white';
              }
            } else if (isSelected) {
              cardClass = 'border-blue-600 bg-blue-50/60 text-slate-900 ring-1 ring-blue-600/20';
              boxClass = 'border-blue-600 bg-blue-600 text-white';
            }

            return (
              <button
                key={opt.sourceKey}
                type="button"
                disabled={revealResult}
                onClick={() => handleToggle(opt.sourceKey)}
                className={`w-full text-left px-4 py-3.5 rounded-xl border text-[15px] transition-all flex items-start gap-3.5 cursor-pointer disabled:cursor-default ${cardClass}`}
              >
                <span
                  className={`w-5 h-5 rounded flex items-center justify-center border shrink-0 mt-0.5 transition-colors ${boxClass}`}
                >
                  <Check className="w-3.5 h-3.5 stroke-[3]" />
                </span>
                <span className="notranslate font-bold font-mono text-xs text-slate-500 mt-1 shrink-0" translate="no">
                  {opt.displayKey}.
                </span>
                <span className="flex-1 leading-relaxed">
                  <MarkdownContent markdown={opt.text} inline />
                </span>
                {revealResult && isCorrect && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                )}
                {revealResult && isSelected && !isCorrect && (
                  <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (qType === 'reorder' && item.reorderConfig) {
    const selectedOrder = parseReorderChoice(rawChoice);
    const expectedOrder = item.reorderConfig.correctOrder;
    const slotCount = item.reorderConfig.slotCount || expectedOrder.length;
    const selectedSet = new Set(selectedOrder);
    const available = shuffledActions.filter((a) => !selectedSet.has(a.id));
    const actionMap = new Map(shuffledActions.map((a) => [a.id, a]));

    const saveOrder = (next: string[]) => {
      onChangeChoice(next.length > 0 ? JSON.stringify(next) : '');
    };

    const addStep = (id: string) => {
      if (revealResult || selectedOrder.includes(id)) return;
      saveOrder([...selectedOrder, id]);
    };

    const removeStep = (idx: number) => {
      if (revealResult) return;
      saveOrder(selectedOrder.filter((_, i) => i !== idx));
    };

    const moveStep = (idx: number, dir: -1 | 1) => {
      if (revealResult) return;
      const targetIdx = idx + dir;
      if (targetIdx < 0 || targetIdx >= selectedOrder.length) return;
      const copy = [...selectedOrder];
      const tmp = copy[idx];
      copy[idx] = copy[targetIdx];
      copy[targetIdx] = tmp;
      saveOrder(copy);
    };

    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-600">
            Move exactly <span className="text-blue-700 font-bold">{slotCount}</span> actions in correct top-to-bottom sequence:
          </span>
          <span className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 font-semibold text-slate-600 tabular-nums">
            {selectedOrder.length} / {slotCount} placed
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Left: Candidate Actions */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 px-1">
              Actions ({available.length} available)
            </div>
            {available.length === 0 ? (
              <div className="text-xs text-slate-400 italic py-4 text-center">
                All actions moved to Answer Area
              </div>
            ) : (
              <div className="space-y-2">
                {available.map((act) => (
                  <button
                    key={act.id}
                    type="button"
                    disabled={revealResult}
                    onClick={() => addStep(act.id)}
                    className="w-full text-left px-3 py-2.5 rounded-lg bg-white border border-slate-200 hover:border-blue-400 hover:bg-blue-50/40 text-xs sm:text-sm text-slate-800 flex items-center justify-between gap-2 transition-colors cursor-pointer disabled:cursor-default"
                  >
                    <span className="flex-1 leading-snug">
                      <MarkdownContent markdown={act.text} inline />
                    </span>
                    {!revealResult && (
                      <span className="inline-flex items-center gap-0.5 px-2 py-1 rounded bg-blue-50 text-blue-700 font-semibold text-[11px] shrink-0">
                        <Plus className="w-3 h-3" />
                        Add
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Answer Area */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/20 p-3 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-blue-700 px-1">
              Answer Area (Top → Bottom Order)
            </div>
            {selectedOrder.length === 0 ? (
              <div className="text-xs text-slate-400 border border-dashed border-slate-300 rounded-lg py-8 text-center">
                Click actions on the left to build the exact execution sequence
              </div>
            ) : (
              <div className="space-y-2">
                {selectedOrder.map((id, idx) => {
                  const act = actionMap.get(id);
                  const isRightPos = expectedOrder[idx] === id;
                  const isInExpected = expectedOrder.includes(id);

                  let cardCls = 'border-slate-200 bg-white text-slate-800';
                  if (revealResult) {
                    if (isRightPos) cardCls = 'border-emerald-400 bg-emerald-50/70 text-slate-900';
                    else if (isInExpected) cardCls = 'border-amber-400 bg-amber-50/60 text-slate-900';
                    else cardCls = 'border-rose-400 bg-rose-50/70 text-slate-900';
                  }

                  return (
                    <div
                      key={id}
                      className={`px-3 py-2.5 rounded-lg border text-xs sm:text-sm flex items-center gap-2.5 ${cardCls}`}
                    >
                      <span className="w-6 h-6 rounded-md bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <span className="flex-1 leading-snug">
                        <MarkdownContent markdown={act?.text || id} inline />
                      </span>
                      {!revealResult && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveStep(idx, -1)}
                            title="Move up"
                            className="p-1 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === selectedOrder.length - 1}
                            onClick={() => moveStep(idx, 1)}
                            title="Move down"
                            className="p-1 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => removeStep(idx)}
                            title="Remove"
                            className="p-1 rounded border border-slate-200 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (qType === 'dropdown' && item.dropdownConfig) {
    const selections = parseDropdownChoice(rawChoice);
    const slotMap = new Map(shuffledSlots.map((s) => [s.id, s]));

    const setSlotValue = (slotId: string, val: string) => {
      if (revealResult) return;
      const next = { ...selections };
      if (!val) delete next[slotId];
      else next[slotId] = val;
      onChangeChoice(Object.keys(next).length > 0 ? JSON.stringify(next) : '');
    };

    const template = item.dropdownConfig.promptTemplate || '';
    const tokens = template.split(/(\[[A-Za-z0-9_-]+\])/g);
    const hasInlineTokens = tokens.some((t) => /^\[[A-Za-z0-9_-]+\]$/.test(t) && slotMap.has(t.slice(1, -1)));

    return (
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 sm:p-5 text-sm leading-loose text-slate-800 font-normal">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
            Active Screen / Configuration Area
          </div>
          {hasInlineTokens ? (
            <div className="whitespace-pre-wrap font-mono text-[13px] leading-7">
              {tokens.map((part, idx) => {
                if (/^\[[A-Za-z0-9_-]+\]$/.test(part)) {
                  const slotId = part.slice(1, -1);
                  const slot = slotMap.get(slotId);
                  if (slot) {
                    const val = selections[slot.id] || '';
                    const isRight = val === slot.correct;
                    let selCls = 'border-blue-400 bg-white text-slate-900';
                    if (revealResult) {
                      selCls = isRight
                        ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                        : 'border-rose-500 bg-rose-50 text-rose-900';
                    }
                    return (
                      <Fragment key={`${slot.id}-${idx}`}>
                        <select
                          aria-label={slot.label || slot.id}
                          value={val}
                          disabled={revealResult}
                          onChange={(e) => setSlotValue(slot.id, e.target.value)}
                          className={`inline-block mx-1 my-0.5 px-2.5 py-1 rounded-lg border-2 text-xs font-sans font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 max-w-full ${selCls}`}
                        >
                          <option value="">-- Select --</option>
                          {slot.options.map((optVal) => (
                            <option key={optVal} value={optVal}>
                              {optVal}
                            </option>
                          ))}
                        </select>
                      </Fragment>
                    );
                  }
                }
                return <Fragment key={idx}>{part}</Fragment>;
              })}
            </div>
          ) : (
            <MarkdownContent markdown={template} />
          )}
        </div>

        {(!hasInlineTokens || shuffledSlots.some((s) => s.label)) && (
          <div className="space-y-2.5">
            {shuffledSlots.map((slot) => {
              const val = selections[slot.id] || '';
              const isRight = val === slot.correct;
              return (
                <div
                  key={slot.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-4 py-3 rounded-xl border border-slate-200 bg-white"
                >
                  <span className="text-xs font-semibold text-slate-700">
                    {slot.label || slot.id}
                  </span>
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={slot.label || slot.id}
                      value={val}
                      disabled={revealResult}
                      onChange={(e) => setSlotValue(slot.id, e.target.value)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-blue-500 ${
                        revealResult
                          ? isRight
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-900'
                            : 'border-rose-500 bg-rose-50 text-rose-900'
                          : 'border-slate-300 bg-slate-50 text-slate-900'
                      }`}
                    >
                      <option value="">-- Choose option --</option>
                      {slot.options.map((optVal) => (
                        <option key={optVal} value={optVal}>
                          {optVal}
                        </option>
                      ))}
                    </select>
                    {revealResult && !isRight && (
                      <span className="text-[11px] font-semibold text-emerald-700">
                        Expected: {slot.correct}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // Default: Single Choice (radio cards with shuffled A/B/C/D mapped to sourceKey)
  return (
    <div className="space-y-3">
      {displayOptions.map((opt) => {
        const isSelected = rawChoice === opt.sourceKey;
        const isCorrect = item.correctOption === opt.sourceKey;

        let cardClass =
          'border-slate-200 bg-white hover:border-blue-400 hover:bg-blue-50/30 text-slate-800';
        let keyClass = 'bg-slate-100 text-slate-700 border border-slate-200';

        if (revealResult) {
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
            key={opt.sourceKey}
            type="button"
            disabled={revealResult}
            onClick={() => onChangeChoice(opt.sourceKey)}
            className={`w-full text-left px-4 py-3.5 rounded-xl border text-[15px] transition-all flex items-start gap-3.5 cursor-pointer disabled:cursor-default ${cardClass}`}
          >
            <span
              translate="no"
              className={`notranslate w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 transition-colors ${keyClass}`}
            >
              {opt.displayKey}
            </span>
            <span className="flex-1 leading-relaxed">
              <MarkdownContent markdown={opt.text} inline />
            </span>
            {revealResult && isCorrect && (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            )}
            {revealResult && isSelected && !isCorrect && (
              <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            )}
          </button>
        );
      })}
    </div>
  );
}

export function CaseStudyPane({ caseStudy }: { caseStudy: CaseStudyBrief }) {
  const [activeSecIdx, setActiveSecIdx] = useState<number | 'all'>(0);

  const sections = caseStudy.sections || [];
  const activeSec = activeSecIdx === 'all' ? null : sections[activeSecIdx] || sections[0];

  return (
    <div className="rounded-2xl bg-white border border-slate-200 shadow-[0_1px_3px_rgba(15,23,42,0.03)] overflow-hidden flex flex-col max-h-[75vh]">
      <div className="px-4 py-3 bg-slate-900 text-white flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-blue-400 shrink-0" />
          <span className="text-xs font-bold tracking-wide truncate">{caseStudy.title}</span>
        </div>
        <button
          type="button"
          onClick={() => setActiveSecIdx((v) => (v === 'all' ? 0 : 'all'))}
          className="text-[11px] font-semibold text-blue-300 hover:text-white cursor-pointer shrink-0"
        >
          {activeSecIdx === 'all' ? 'Section Tabs' : 'Expand All'}
        </button>
      </div>

      {/* Case Study Contents TOC */}
      <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 shrink-0">
        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
          <Layers className="w-3 h-3" />
          Case Study Contents
        </div>
        <div className="flex flex-wrap gap-1.5">
          {sections.map((sec, idx) => {
            const isActive = activeSecIdx === idx;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSecIdx(idx)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer border ${
                  isActive
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {sec.title}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Case Content */}
      <div className="p-4 sm:p-5 overflow-y-auto space-y-5 flex-1">
        {activeSec ? (
          <div>
            <h4 className="text-sm font-bold text-slate-900 pb-2 mb-3 border-b border-slate-100">
              {activeSec.title}
            </h4>
            <MarkdownContent markdown={activeSec.markdown} />
          </div>
        ) : (
          sections.map((sec) => (
            <div key={sec.id} className="pb-4 border-b border-slate-100 last:border-0">
              <h4 className="text-sm font-bold text-slate-900 mb-2">{sec.title}</h4>
              <MarkdownContent markdown={sec.markdown} />
            </div>
          ))
        )}
      </div>
    </div>
  );
}
