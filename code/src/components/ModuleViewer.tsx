import { useState, useMemo, useEffect } from 'react';
import {
  BookOpen,
  Brain,
  Eye,
  EyeOff,
  Search,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Bookmark,
  ChevronDown,
  Table2,
  ArrowUp,
  FileText,
  Wrench,
  HelpCircle,
  ClipboardCheck,
  Layers,
} from 'lucide-react';
import type { ModulePayload, ModuleSummary, StudyMode, StudySection } from '../types';
import { QuestionCard } from './QuestionCard';
import { MarkdownContent } from './MarkdownContent';
import { QuizRunner } from './QuizRunner';

interface ModuleViewerProps {
  moduleData: ModulePayload;
  prevModule: ModuleSummary | null;
  nextModule: ModuleSummary | null;
  focusItemId: string | null;
  focusAnchor?: string | null;
  focusNonce?: number;
  initialTab?: 'notes' | 'scenarios' | 'qa' | 'mcq' | null;
  mastered: Record<string, boolean>;
  flagged: Record<string, boolean>;
  mcqChoices: Record<string, string>;
  onSelectModule: (moduleId: string) => void;
  onToggleMastered: (compositeId: string) => void;
  onToggleFlagged: (compositeId: string) => void;
  onSelectMcqOption: (compositeId: string, key: string) => void;
  onResetModuleMcqs: (moduleId: string) => void;
}

type ActiveTab = 'notes' | 'scenarios' | 'qa' | 'mcq';

export function ModuleViewer({
  moduleData,
  prevModule,
  nextModule,
  focusItemId,
  focusAnchor = null,
  focusNonce = 0,
  initialTab,
  mastered,
  flagged,
  mcqChoices,
  onSelectModule,
  onToggleMastered,
  onToggleFlagged,
  onSelectMcqOption,
  onResetModuleMcqs,
}: ModuleViewerProps) {
  const notes = moduleData.notes || [];
  const scenarios = moduleData.scenarios || [];
  const mcqs = moduleData.mcqs || [];
  const isStudyUnit = moduleData.kind === 'study-unit';

  const defaultTab = useMemo<ActiveTab>(() => {
    if (initialTab) {
      if (initialTab === 'notes' && notes.length > 0) return 'notes';
      if (initialTab === 'scenarios' && scenarios.length > 0) return 'scenarios';
      if (initialTab === 'qa' && moduleData.items.length > 0) return 'qa';
      if (initialTab === 'mcq' && mcqs.length > 0) return 'mcq';
    }
    if (isStudyUnit) {
      if (notes.length > 0) return 'notes';
      if (moduleData.items.length > 0) return 'qa';
      if (scenarios.length > 0) return 'scenarios';
      if (mcqs.length > 0) return 'mcq';
    }
    if (moduleData.kind === 'mcq') return 'mcq';
    return 'qa';
  }, [initialTab, isStudyUnit, notes.length, scenarios.length, moduleData.items.length, mcqs.length, moduleData.kind]);

  const [activeTab, setActiveTab] = useState<ActiveTab>(defaultTab);
  const [selectedNoteIdx, setSelectedNoteIdx] = useState<number | 'all'>(0);
  const [selectedNoteTrack, setSelectedNoteTrack] = useState<string>('ALL');
  const [studyMode, setStudyMode] = useState<StudyMode>('read');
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
    setActiveTab(defaultTab);
    setSelectedNoteIdx(0);
    setSelectedNoteTrack('ALL');
    setSelectedDifficulty('All');
    setStatusFilter('all');
    setKeyword('');
    setForceRevealAll(false);
    setShowIntro(false);
    setStudyMode(moduleData.kind === 'mcq' ? 'practice' : 'read');
  }, [moduleData.id, moduleData.kind]);

  // Navigate to a specific note, scenario, tab, or heading anchor when requested via deep-link/search
  useEffect(() => {
    let matchedNote = false;
    if (focusItemId) {
      const noteMatchIdx = notes.findIndex((n) => n.id === focusItemId);
      if (noteMatchIdx !== -1) {
        setActiveTab('notes');
        const matchedTrack = notes[noteMatchIdx]?.track;
        if (matchedTrack) setSelectedNoteTrack(matchedTrack);
        setSelectedNoteIdx(noteMatchIdx);
        matchedNote = true;
      } else {
        const scenMatchIdx = scenarios.findIndex((s) => s.id === focusItemId);
        if (scenMatchIdx !== -1) {
          setActiveTab('scenarios');
        } else if (initialTab) {
          setActiveTab(initialTab);
        }
      }
    } else if (initialTab) {
      if (initialTab === 'notes' && notes.length > 0) setActiveTab('notes');
      else if (initialTab === 'scenarios' && scenarios.length > 0) setActiveTab('scenarios');
      else if (initialTab === 'qa' && moduleData.items.length > 0) setActiveTab('qa');
      else if (initialTab === 'mcq' && mcqs.length > 0) setActiveTab('mcq');
    }

    if (!focusItemId && !focusAnchor && !initialTab) return;

    const timer = setTimeout(() => {
      if (focusAnchor) {
        let decodedAnchor = focusAnchor;
        try {
          decodedAnchor = decodeURIComponent(focusAnchor);
        } catch {
          // keep raw anchor
        }
        const anchorEl =
          document.getElementById(decodedAnchor) ||
          document.getElementById(decodedAnchor.toLowerCase());
        if (anchorEl) {
          anchorEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
      }
      if (matchedNote) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      if (focusItemId) {
        const el = document.getElementById(`q-${focusItemId}`);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
      }
      if (initialTab) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [focusNonce, focusItemId, focusAnchor, initialTab, moduleData.id, notes, scenarios, moduleData.items.length, mcqs.length]);

  const difficulties = useMemo(() => {
    const set = new Set(moduleData.items.map((i) => i.difficulty));
    return ['All', ...Array.from(set)];
  }, [moduleData.items]);

  const moduleStats = useMemo(() => {
    let masteredCount = 0;
    let flaggedCount = 0;
    for (const item of moduleData.items) {
      const cid = `${moduleData.id}::${item.id}`;
      if (mastered[cid]) masteredCount++;
      if (flagged[cid]) flaggedCount++;
    }
    return { masteredCount, flaggedCount };
  }, [moduleData, mastered, flagged]);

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

  const allMcqs = useMemo(() => {
    if (mcqs.length > 0) return mcqs;
    if (moduleData.kind === 'mcq') return moduleData.items;
    return [];
  }, [mcqs, moduleData]);

  const progressPct =
    moduleData.items.length > 0
      ? Math.round((moduleStats.masteredCount / moduleData.items.length) * 100)
      : 0;

  const renderStudySections = (sections: StudySection[], allowSingleSelect: boolean) => {
    const trackGroups: { track: string; label: string; items: { sec: StudySection; origIdx: number }[] }[] = [];
    const seenTrackMap = new Map<string, number>();

    sections.forEach((sec, origIdx) => {
      const tKey = sec.track || 'GENERAL';
      const tLabel = sec.trackLabel || tKey;
      if (!seenTrackMap.has(tKey)) {
        seenTrackMap.set(tKey, trackGroups.length);
        trackGroups.push({ track: tKey, label: tLabel, items: [] });
      }
      trackGroups[seenTrackMap.get(tKey)!].items.push({ sec, origIdx });
    });

    const hasMultipleTracks = allowSingleSelect && trackGroups.filter((g) => g.track !== 'GENERAL').length > 1;
    const activeTrack =
      hasMultipleTracks && selectedNoteTrack !== 'ALL' && seenTrackMap.has(selectedNoteTrack)
        ? selectedNoteTrack
        : 'ALL';

    const visibleEntries =
      activeTrack === 'ALL'
        ? sections.map((sec, origIdx) => ({ sec, origIdx }))
        : (trackGroups.find((g) => g.track === activeTrack)?.items || []);

    const showSingle = allowSingleSelect && selectedNoteIdx !== 'all' && visibleEntries.length > 0;
    const activeVisiblePos =
      showSingle
        ? Math.max(
            0,
            visibleEntries.findIndex((e) => e.origIdx === (selectedNoteIdx as number))
          )
        : -1;
    const activeEntry = showSingle ? visibleEntries[activeVisiblePos] || visibleEntries[0] : null;
    const activeNote = activeEntry ? activeEntry.sec : null;

    const handleSelectTrack = (track: string) => {
      setSelectedNoteTrack(track);
      if (track === 'ALL') {
        if (selectedNoteIdx === 'all') return;
        setSelectedNoteIdx(0);
      } else {
        const grp = trackGroups.find((g) => g.track === track);
        if (grp && grp.items.length > 0 && selectedNoteIdx !== 'all') {
          setSelectedNoteIdx(grp.items[0].origIdx);
        }
      }
    };

    const getTrackBadgeClass = (track?: string, active = false) => {
      if (active) return 'bg-white/20 text-white border-white/30';
      if (track === 'AZ-104') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      if (track === 'AZ-900') return 'bg-sky-50 text-sky-700 border-sky-200';
      return 'bg-slate-100 text-slate-700 border-slate-200';
    };

    return (
      <div className="space-y-5">
        {sections.length > 1 && allowSingleSelect && (
          <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.03)] space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-blue-600" />
                <span>
                  Lessons &amp; Reference Sheets ({visibleEntries.length}
                  {activeTrack !== 'ALL' ? ` in ${activeTrack}` : ''})
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setSelectedNoteIdx((idx) =>
                    idx === 'all' ? (visibleEntries[0]?.origIdx ?? 0) : 'all'
                  )
                }
                className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
              >
                {selectedNoteIdx === 'all' ? 'Focus Single Lesson' : 'View All Combined'}
              </button>
            </div>

            {hasMultipleTracks && (
              <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-slate-100">
                <button
                  type="button"
                  onClick={() => handleSelectTrack('ALL')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                    activeTrack === 'ALL'
                      ? 'bg-slate-900 text-white border-slate-900 shadow-2xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  All Notes ({sections.length})
                </button>
                {trackGroups
                  .filter((g) => g.track !== 'GENERAL')
                  .map((grp) => {
                    const isTrackSelected = activeTrack === grp.track;
                    const activeColor =
                      grp.track === 'AZ-104'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-blue-600 text-white border-blue-600 shadow-2xs';
                    return (
                      <button
                        key={grp.track}
                        type="button"
                        onClick={() => handleSelectTrack(grp.track)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                          isTrackSelected
                            ? activeColor
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {grp.label} ({grp.items.length})
                      </button>
                    );
                  })}
              </div>
            )}

            {hasMultipleTracks ? (
              <div className="space-y-4">
                {trackGroups
                  .filter((grp) => activeTrack === 'ALL' || grp.track === activeTrack)
                  .map((grp, grpIdx) => {
                    const headerAccent =
                      grp.track === 'AZ-104'
                        ? 'text-indigo-700 bg-indigo-50 border-indigo-200'
                        : 'text-blue-700 bg-blue-50 border-blue-200';
                    const activeBtnColor =
                      grp.track === 'AZ-104'
                        ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                        : 'bg-blue-600 text-white border-blue-600 shadow-2xs';
                    return (
                      <div
                        key={grp.track}
                        className={grpIdx > 0 ? 'pt-3 border-t border-slate-200/80 space-y-2.5' : 'space-y-2.5'}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider border ${headerAccent}`}
                          >
                            {grp.label}
                          </span>
                          <span className="text-[11px] font-semibold text-slate-400">
                            {grp.items.length} Notes
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {grp.items.map(({ sec, origIdx }, localIdx) => {
                            const isActive = selectedNoteIdx === origIdx;
                            return (
                              <button
                                key={sec.id}
                                type="button"
                                onClick={() => setSelectedNoteIdx(origIdx)}
                                className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border text-left whitespace-normal max-w-full ${
                                  isActive
                                    ? activeBtnColor
                                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                                }`}
                              >
                                <span className="font-mono mr-1.5 opacity-75">
                                  {String(localIdx + 1).padStart(2, '0')}
                                </span>
                                {sec.title}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {sections.map((sec, idx) => {
                  const isActive = selectedNoteIdx === idx;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setSelectedNoteIdx(idx)}
                      className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border text-left whitespace-normal max-w-full ${
                        isActive
                          ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <span className="font-mono mr-1.5 opacity-75">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      {sec.title}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {activeNote ? (
          <article className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 lg:p-8 shadow-[0_1px_3px_rgba(15,23,42,0.03)] space-y-5 min-w-0">
            <div className="pb-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeNote.track && (
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${getTrackBadgeClass(activeNote.track)}`}
                    >
                      {activeNote.track}
                    </span>
                  )}
                  <span className="text-xs font-semibold text-blue-600 uppercase tracking-wider">
                    Lesson {activeVisiblePos + 1} of {visibleEntries.length}
                  </span>
                </div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mt-1">
                  {activeNote.title}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activeVisiblePos <= 0}
                  onClick={() => {
                    const prev = visibleEntries[Math.max(0, activeVisiblePos - 1)];
                    if (prev) setSelectedNoteIdx(prev.origIdx);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={activeVisiblePos >= visibleEntries.length - 1}
                  onClick={() => {
                    const next =
                      visibleEntries[Math.min(visibleEntries.length - 1, activeVisiblePos + 1)];
                    if (next) setSelectedNoteIdx(next.origIdx);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <MarkdownContent markdown={activeNote.markdown} />
          </article>
        ) : (
          visibleEntries.map(({ sec }, idx) => (
            <article
              key={sec.id}
              id={`q-${sec.id}`}
              className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 lg:p-8 shadow-[0_1px_3px_rgba(15,23,42,0.03)] space-y-4 min-w-0"
            >
              <div className="pb-3 border-b border-slate-100 flex items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    {sec.track && (
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold border ${getTrackBadgeClass(sec.track)}`}
                      >
                        {sec.track}
                      </span>
                    )}
                    <span className="text-xs font-semibold text-blue-600 uppercase tracking-wider">
                      Part {idx + 1}
                    </span>
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 mt-1">{sec.title}</h2>
                </div>
              </div>
              <MarkdownContent markdown={sec.markdown} />
            </article>
          ))
        )}
      </div>
    );
  };

  return (
    <div className="w-full px-3.5 sm:px-6 lg:px-10 py-5 sm:py-6 space-y-5 min-w-0">
      {/* Clean White Module Header */}
      <header className="rounded-2xl bg-white border border-slate-200 p-4 sm:p-6 lg:p-7 shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
          <span className="text-xs font-semibold text-blue-600">{moduleData.topicTitle}</span>
          <span className="text-xs font-medium text-slate-400">
            {notes.length > 0 && `${notes.length} Study Notes · `}
            {scenarios.length > 0 &&
              `${scenarios.length} ${moduleData.collectionId === 'certifications' ? 'Hands-On Labs' : 'Scenario Guides'} · `}
            {moduleData.items.length > 0 && `${moduleData.items.length} Q&As · `}
            {allMcqs.length > 0 && `${allMcqs.length} MCQs`}
          </span>
        </div>

        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          {moduleData.title}
        </h1>

        {moduleData.items.length > 0 && (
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
        )}

        {/* Section Tabs for Study Units (Notes / Scenarios / Q&A / Exam Quiz) */}
        {(isStudyUnit || allMcqs.length > 0) && (
          <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {notes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('notes')}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                    activeTab === 'notes'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Study Notes ({notes.length})</span>
                </button>
              )}

              {scenarios.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('scenarios')}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                    activeTab === 'scenarios'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Wrench className="w-3.5 h-3.5" />
                  <span>
                    {moduleData.collectionId === 'certifications'
                      ? `Hands-On Labs (${scenarios.length})`
                      : `Scenarios & Triage (${scenarios.length})`}
                  </span>
                </button>
              )}

              {moduleData.items.length > 0 && moduleData.kind !== 'mcq' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('qa')}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                    activeTab === 'qa'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <HelpCircle className="w-3.5 h-3.5" />
                  <span>Interview Q&A ({moduleData.items.length})</span>
                </button>
              )}

              {allMcqs.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveTab('mcq')}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                    activeTab === 'mcq'
                      ? 'bg-violet-600 text-white border-violet-600 shadow-xs'
                      : 'bg-violet-50 text-violet-700 border-violet-200 hover:bg-violet-100'
                  }`}
                >
                  <ClipboardCheck className="w-3.5 h-3.5" />
                  <span>
                    {moduleData.collectionId === 'certifications'
                      ? `Exam Quiz (${allMcqs.length})`
                      : `Exam Quiz (${allMcqs.length})`}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Q&A Read / Flashcard Controls when viewing Q&As */}
        {activeTab === 'qa' && moduleData.items.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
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
                  <span>Flashcard Recall</span>
                </button>
              </div>

              {studyMode === 'practice' && (
                <button
                  type="button"
                  onClick={() => setForceRevealAll((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
                >
                  {forceRevealAll ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  <span key={forceRevealAll ? 'ha' : 'ra'}>
                    {forceRevealAll ? 'Hide All' : 'Reveal All'}
                  </span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs font-medium">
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
        )}
      </header>

      {/* TAB 1: STUDY NOTES */}
      {activeTab === 'notes' && notes.length > 0 && renderStudySections(notes, true)}

      {/* TAB 2: SCENARIOS & TROUBLESHOOTING */}
      {activeTab === 'scenarios' && scenarios.length > 0 && renderStudySections(scenarios, false)}

      {/* TAB 3: AUTHENTIC EXAM QUIZ RUNNER */}
      {activeTab === 'mcq' && (
        <QuizRunner
          title={moduleData.title}
          mcqs={allMcqs}
          moduleId={moduleData.id}
          mcqChoices={mcqChoices}
          flagged={flagged}
          onSelectMcqOption={onSelectMcqOption}
          onToggleFlagged={onToggleFlagged}
          onResetQuiz={() => onResetModuleMcqs(moduleData.id)}
        />
      )}

      {/* TAB 4: INTERVIEW Q&As */}
      {activeTab === 'qa' && (
        <>
          {moduleData.introMarkdown && moduleData.introMarkdown.length > 40 && (
            <div className="rounded-2xl bg-white border border-slate-200 overflow-hidden shadow-[0_1px_2px_rgba(15,23,42,0.02)]">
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
                <div className="px-6 pb-6 pt-3 border-t border-slate-100">
                  <MarkdownContent markdown={moduleData.introMarkdown} />
                </div>
              )}
            </div>
          )}

          {moduleData.items.length > 0 && (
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
          )}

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
        </>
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
