import type { QAItem } from '../types';

export type ExamDomainId = 'D1' | 'D2' | 'D3' | 'D4' | 'D5';

export interface ExamDomainMeta {
  id: ExamDomainId;
  title: string;
  weightRange: string;
  targetCount: number;
}

export interface ExamTrackConfig {
  id: string;
  shortTitle: string;
  fullTitle: string;
  durationSeconds: number;
  targetQuestions: number;
  domains: ExamDomainMeta[];
}

export const AZ900_DURATION_SECONDS = 45 * 60;
export const AZ900_TARGET_QUESTIONS = 45;

export const AZ900_DOMAINS: ExamDomainMeta[] = [
  { id: 'D1', title: 'Describe Cloud Concepts', weightRange: '25–30%', targetCount: 12 },
  { id: 'D2', title: 'Describe Azure Architecture & Services', weightRange: '35–40%', targetCount: 18 },
  { id: 'D3', title: 'Describe Azure Management & Governance', weightRange: '30–35%', targetCount: 15 },
];

export const AZ104_DURATION_SECONDS = 100 * 60; // Official AZ-104 active exam time: 100 minutes
export const AZ104_TARGET_QUESTIONS = 50; // Real AZ-104 exam range: 40-60 questions (50 stratified)

export const AZ104_DOMAINS: ExamDomainMeta[] = [
  { id: 'D1', title: 'Manage Azure Identities & Governance', weightRange: '20–25%', targetCount: 11 },
  { id: 'D2', title: 'Implement & Manage Storage', weightRange: '15–20%', targetCount: 9 },
  { id: 'D3', title: 'Deploy & Manage Azure Compute', weightRange: '20–25%', targetCount: 12 },
  { id: 'D4', title: 'Implement & Manage Virtual Networking', weightRange: '15–20%', targetCount: 10 },
  { id: 'D5', title: 'Monitor & Maintain Azure Resources', weightRange: '10–15%', targetCount: 8 },
];

export const EXAM_TRACK_CONFIGS: Record<string, ExamTrackConfig> = {
  'AZ-900': {
    id: 'AZ-900',
    shortTitle: 'AZ-900',
    fullTitle: 'AZ-900 · Azure Fundamentals',
    durationSeconds: AZ900_DURATION_SECONDS,
    targetQuestions: AZ900_TARGET_QUESTIONS,
    domains: AZ900_DOMAINS,
  },
  'AZ-104': {
    id: 'AZ-104',
    shortTitle: 'AZ-104',
    fullTitle: 'AZ-104 · Azure Administrator',
    durationSeconds: AZ104_DURATION_SECONDS,
    targetQuestions: AZ104_TARGET_QUESTIONS,
    domains: AZ104_DOMAINS,
  },
};

export function getExamTrackConfig(trackId?: string | null): ExamTrackConfig {
  if (trackId && EXAM_TRACK_CONFIGS[trackId]) {
    return EXAM_TRACK_CONFIGS[trackId];
  }
  return EXAM_TRACK_CONFIGS['AZ-900'];
}

export type ExamDifficultyChoice = 'all' | 'easy' | 'hard';

export interface DisplayOption {
  displayKey: string;
  sourceKey: string;
  text: string;
}

export interface PreparedExamQuestion {
  item: QAItem;
  displayOptions: DisplayOption[];
  shuffledActions: { id: string; text: string }[];
  shuffledSlots: { id: string; label?: string; options: string[]; correct: string }[];
}

export interface ExamAttemptState {
  attemptNumber: number;
  seed: number;
  recentIds: string[];
  lastServedIds: string[];
  lastVariantByGroup: Record<string, string>;
  lastCaseStudyIds: string[];
}

export interface ExamTrackSummary {
  trackId: string;
  config: ExamTrackConfig;
  totalCount: number;
  easyCount: number;
  hardCount: number;
}

const ATTEMPT_STORAGE_KEY = 'prepstudio_exam_attempts_v2';

function readAllAttempts(): Record<string, ExamAttemptState> {
  try {
    const raw = localStorage.getItem(ATTEMPT_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, ExamAttemptState>) : {};
  } catch {
    return {};
  }
}

function writeAllAttempts(map: Record<string, ExamAttemptState>) {
  try {
    localStorage.setItem(ATTEMPT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function attemptKey(moduleId: string, difficulty: ExamDifficultyChoice, examTrack?: string | null): string {
  return examTrack ? `${moduleId}::${examTrack}::${difficulty}` : `${moduleId}::${difficulty}`;
}

export function getOrInitAttemptState(
  moduleId: string,
  difficulty: ExamDifficultyChoice,
  examTrack?: string | null
): ExamAttemptState {
  const map = readAllAttempts();
  const key = attemptKey(moduleId, difficulty, examTrack);
  if (map[key]) return map[key];
  const initial: ExamAttemptState = {
    attemptNumber: 1,
    seed: Math.floor(Math.random() * 1_000_000_000) + 1,
    recentIds: [],
    lastServedIds: [],
    lastVariantByGroup: {},
    lastCaseStudyIds: [],
  };
  map[key] = initial;
  writeAllAttempts(map);
  return initial;
}

export function startNextAttemptState(
  moduleId: string,
  difficulty: ExamDifficultyChoice,
  justServed: QAItem[],
  examTrack?: string | null
): ExamAttemptState {
  const map = readAllAttempts();
  const key = attemptKey(moduleId, difficulty, examTrack);
  const prev = map[key] || getOrInitAttemptState(moduleId, difficulty, examTrack);

  const servedIds = justServed.map((q) => q.id);
  const nextVariants = { ...prev.lastVariantByGroup };
  const csSet = new Set<string>();
  for (const q of justServed) {
    if (q.variantGroup) nextVariants[q.variantGroup] = q.id;
    if (q.caseStudy?.id) csSet.add(q.caseStudy.id);
  }

  const mergedRecent = Array.from(new Set([...servedIds, ...prev.recentIds])).slice(0, 100);
  const next: ExamAttemptState = {
    attemptNumber: prev.attemptNumber + 1,
    seed: ((prev.seed * 1664525 + 1013904223) >>> 0) ^ (Date.now() & 0xfffffff),
    recentIds: mergedRecent,
    lastServedIds: servedIds,
    lastVariantByGroup: nextVariants,
    lastCaseStudyIds: Array.from(csSet),
  };

  map[key] = next;
  writeAllAttempts(map);
  return next;
}

export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWithRng<T>(arr: readonly T[], rng: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function detectExamTracks(mcqs: QAItem[]): ExamTrackSummary[] {
  const map = new Map<string, { total: number; easy: number; hard: number }>();
  for (const q of mcqs) {
    if (!q.examTrack) continue;
    const cur = map.get(q.examTrack) || { total: 0, easy: 0, hard: 0 };
    cur.total++;
    if (q.difficultyLevel === 'easy') cur.easy++;
    else cur.hard++;
    map.set(q.examTrack, cur);
  }
  const order = ['AZ-900', 'AZ-104', 'AZ-400', 'AZ-305'];
  const keys = Array.from(map.keys()).sort((a, b) => {
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  return keys.map((trackId) => {
    const stats = map.get(trackId)!;
    return {
      trackId,
      config: getExamTrackConfig(trackId),
      totalCount: stats.total,
      easyCount: stats.easy,
      hardCount: stats.hard,
    };
  });
}

export function detectDifficultyCapabilities(
  mcqs: QAItem[],
  examTrack?: string | null
): {
  hasLevels: boolean;
  easyCount: number;
  hardCount: number;
  trackPoolCount: number;
} {
  const scoped = examTrack ? mcqs.filter((q) => q.examTrack === examTrack) : mcqs;
  let easyCount = 0;
  let hardCount = 0;
  for (const q of scoped) {
    if (q.difficultyLevel === 'easy') easyCount++;
    else if (q.difficultyLevel === 'hard') hardCount++;
  }
  return {
    hasLevels: easyCount > 0 && hardCount > 0,
    easyCount,
    hardCount,
    trackPoolCount: scoped.length,
  };
}

/**
 * Selects a rotated exam slate strictly for the active examTrack & difficulty
 * so retakes prioritize unseen questions, rotate variantGroups into different
 * question styles, and select different split-pane Case Studies when available.
 */
export function buildExamSlate(
  allMcqs: QAItem[],
  difficulty: ExamDifficultyChoice,
  attempt: ExamAttemptState,
  examTrack?: string | null
): PreparedExamQuestion[] {
  const trackScoped = examTrack
    ? allMcqs.filter((q) => q.examTrack === examTrack)
    : allMcqs;

  const filtered =
    difficulty === 'all'
      ? trackScoped
      : trackScoped.filter((q) => (q.difficultyLevel || 'hard') === difficulty);

  const hasVariantOrMultiFormat = filtered.some(
    (q) =>
      q.variantGroup ||
      q.caseStudy ||
      q.questionType === 'reorder' ||
      q.questionType === 'dropdown' ||
      q.questionType === 'multi'
  );

  // Preserve default behavior for standard single-mode roadmap quizzes
  if (!hasVariantOrMultiFormat && difficulty === 'all' && !examTrack) {
    return filtered.map((item) => ({
      item,
      displayOptions: (item.options || []).map((o) => ({
        displayKey: o.key,
        sourceKey: o.key,
        text: o.text,
      })),
      shuffledActions: item.reorderConfig?.actions || [],
      shuffledSlots: item.dropdownConfig?.slots || [],
    }));
  }

  const trackConfig = getExamTrackConfig(examTrack);
  const rng = createSeededRng(attempt.seed);
  const recentSet = new Set(attempt.recentIds);
  const lastSet = new Set(attempt.lastServedIds);
  const lastCsSet = new Set(attempt.lastCaseStudyIds);

  // 1. Resolve variantGroups: only 1 representative variant per variantGroup per attempt
  const variantGroups = new Map<string, QAItem[]>();
  const nonGrouped: QAItem[] = [];
  for (const q of filtered) {
    if (q.variantGroup) {
      const list = variantGroups.get(q.variantGroup) || [];
      list.push(q);
      variantGroups.set(q.variantGroup, list);
    } else {
      nonGrouped.push(q);
    }
  }

  const variantWinners: QAItem[] = [];
  for (const [vg, list] of variantGroups.entries()) {
    const prevId = attempt.lastVariantByGroup[vg];
    const alt = list.filter((q) => q.id !== prevId);
    const pool = alt.length > 0 ? alt : list;
    const picked = pool[Math.floor(rng() * pool.length)];
    variantWinners.push(picked);
  }

  const candidates = [...nonGrouped, ...variantWinners];

  // 2. Partition Case Studies vs Standalone items
  const caseStudyBuckets = new Map<string, QAItem[]>();
  const standalonePool: QAItem[] = [];
  for (const q of candidates) {
    if (q.caseStudy?.id) {
      const list = caseStudyBuckets.get(q.caseStudy.id) || [];
      list.push(q);
      caseStudyBuckets.set(q.caseStudy.id, list);
    } else {
      standalonePool.push(q);
    }
  }

  // Pick 1–2 Case Studies in Hard mode (prefer unseen case studies from last attempt)
  const csIds = Array.from(caseStudyBuckets.keys());
  const freshCs = shuffleWithRng(
    csIds.filter((id) => !lastCsSet.has(id)),
    rng
  );
  const oldCs = shuffleWithRng(
    csIds.filter((id) => lastCsSet.has(id)),
    rng
  );
  const orderedCsIds = [...freshCs, ...oldCs];

  const selectedCaseStudies =
    difficulty === 'hard'
      ? orderedCsIds.slice(0, Math.min(2, orderedCsIds.length))
      : orderedCsIds.slice(0, Math.min(1, orderedCsIds.length));

  const csQuestions: QAItem[] = [];
  for (const csId of selectedCaseStudies) {
    const qs = caseStudyBuckets.get(csId) || [];
    csQuestions.push(...qs);
  }

  // 3. Prioritize unseen standalone items -> not-in-lastAttempt -> remaining
  const tier1 = shuffleWithRng(
    standalonePool.filter((q) => !recentSet.has(q.id)),
    rng
  );
  const tier2 = shuffleWithRng(
    standalonePool.filter((q) => recentSet.has(q.id) && !lastSet.has(q.id)),
    rng
  );
  const tier3 = shuffleWithRng(
    standalonePool.filter((q) => lastSet.has(q.id)),
    rng
  );

  // Official stratified exam pattern (AZ-900: 45 Qs across 3 domains; AZ-104: 50 Qs across 5 domains)
  const totalAvailable = csQuestions.length + tier1.length + tier2.length + tier3.length;
  const targetTotal = Math.min(trackConfig.targetQuestions, totalAvailable);
  const needStandalone = Math.max(0, targetTotal - csQuestions.length);
  const orderedStandalone = [...tier1, ...tier2, ...tier3];

  const hasDomainTags = orderedStandalone.some((q) => Boolean(q.domainId));
  let pickedStandalone: QAItem[] = [];

  if (hasDomainTags) {
    const baseTotal = trackConfig.domains.reduce((acc, d) => acc + d.targetCount, 0) || targetTotal;
    const quotas: Record<string, number> = {};
    let allocated = 0;

    trackConfig.domains.forEach((dom, idx) => {
      if (idx === trackConfig.domains.length - 1) {
        quotas[dom.id] = Math.max(1, targetTotal - allocated);
      } else {
        const qVal = Math.round((targetTotal * dom.targetCount) / baseTotal);
        quotas[dom.id] = qVal;
        allocated += qVal;
      }
    });

    for (const q of csQuestions) {
      if (q.domainId && quotas[q.domainId] && quotas[q.domainId] > 0) {
        quotas[q.domainId]--;
      }
    }

    // Prioritize format diversity in Hard mode (reorder/dropdown/multi) within domain quotas
    const prioritized =
      difficulty === 'hard'
        ? [
            ...orderedStandalone.filter((q) => q.questionType === 'reorder'),
            ...orderedStandalone.filter((q) => q.questionType === 'dropdown'),
            ...orderedStandalone.filter((q) => q.questionType === 'multi'),
            ...orderedStandalone.filter((q) => (q.questionType || 'single') === 'single'),
          ]
        : orderedStandalone;

    const chosenSet = new Set<string>();
    for (const dom of trackConfig.domains) {
      const domItems = prioritized.filter((q) => (q.domainId || trackConfig.domains[0].id) === dom.id);
      for (const q of domItems) {
        if ((quotas[dom.id] || 0) <= 0) break;
        if (!chosenSet.has(q.id)) {
          chosenSet.add(q.id);
          pickedStandalone.push(q);
          quotas[dom.id]--;
        }
      }
    }

    // Top up if any domain had fewer items than quota
    if (pickedStandalone.length < needStandalone) {
      for (const q of orderedStandalone) {
        if (pickedStandalone.length >= needStandalone) break;
        if (!chosenSet.has(q.id)) {
          chosenSet.add(q.id);
          pickedStandalone.push(q);
        }
      }
    }

    pickedStandalone = shuffleWithRng(pickedStandalone, rng);
  } else if (difficulty === 'hard' && orderedStandalone.length > needStandalone) {
    const reorders = orderedStandalone.filter((q) => q.questionType === 'reorder').slice(0, 5);
    const dropdowns = orderedStandalone.filter((q) => q.questionType === 'dropdown').slice(0, 5);
    const multis = orderedStandalone.filter((q) => q.questionType === 'multi').slice(0, 5);
    const chosenIds = new Set([...reorders, ...dropdowns, ...multis].map((q) => q.id));
    const singles = orderedStandalone.filter((q) => !chosenIds.has(q.id));
    pickedStandalone = [...reorders, ...dropdowns, ...multis, ...singles].slice(0, needStandalone);
    pickedStandalone = shuffleWithRng(pickedStandalone, rng);
  } else {
    pickedStandalone = orderedStandalone.slice(0, needStandalone);
  }

  // Keep standalone questions first, then Case Studies at the end (just like real Pearson VUE exams!)
  const finalItems = [...pickedStandalone, ...csQuestions];

  return finalItems.map((item) => {
    const itemRng = createSeededRng(attempt.seed ^ hashString(item.id));
    const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const rawOpts = item.options || [];
    const shuffledOpts = shuffleWithRng(rawOpts, itemRng);
    const displayOptions: DisplayOption[] = shuffledOpts.map((o, idx) => ({
      displayKey: letters[idx] || String(idx + 1),
      sourceKey: o.key,
      text: o.text,
    }));

    const shuffledActions = item.reorderConfig
      ? shuffleWithRng(item.reorderConfig.actions, itemRng)
      : [];

    const shuffledSlots = item.dropdownConfig
      ? item.dropdownConfig.slots.map((slot, sIdx) => ({
          ...slot,
          options: shuffleWithRng(
            slot.options,
            createSeededRng(attempt.seed ^ hashString(`${item.id}:${slot.id}:${sIdx}`))
          ),
        }))
      : [];

    return {
      item,
      displayOptions,
      shuffledActions,
      shuffledSlots,
    };
  });
}

export function parseMultiChoice(raw?: string): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .sort();
}

export function parseReorderChoice(raw?: string): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function parseDropdownChoice(raw?: string): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function gradeExamItem(
  item: QAItem,
  rawChoice?: string
): { answered: boolean; correct: boolean; expectedText: string } {
  const qType = item.questionType || 'single';

  if (qType === 'multi') {
    const chosen = parseMultiChoice(rawChoice);
    const expected = [...(item.correctOptions || [])].sort();
    const requiredCount = item.selectCount || expected.length || 2;
    const answered = chosen.length >= requiredCount;
    const correct =
      expected.length > 0 &&
      chosen.length === expected.length &&
      expected.every((k, i) => k === chosen[i]);
    return { answered, correct, expectedText: expected.join(', ') };
  }

  if (qType === 'reorder' && item.reorderConfig) {
    const chosenOrder = parseReorderChoice(rawChoice);
    const expectedOrder = item.reorderConfig.correctOrder;
    const requiredSlots = item.reorderConfig.slotCount || expectedOrder.length;
    const answered = chosenOrder.length >= requiredSlots;
    const correct =
      chosenOrder.length === expectedOrder.length &&
      expectedOrder.every((id, i) => id === chosenOrder[i]);
    const textById = new Map(item.reorderConfig.actions.map((a) => [a.id, a.text]));
    return {
      answered,
      correct,
      expectedText: expectedOrder.map((id, i) => `${i + 1}. ${textById.get(id) || id}`).join(' -> '),
    };
  }

  if (qType === 'dropdown' && item.dropdownConfig) {
    const selections = parseDropdownChoice(rawChoice);
    const slots = item.dropdownConfig.slots;
    const answered = slots.length > 0 && slots.every((s) => Boolean(selections[s.id]));
    const correct = slots.length > 0 && slots.every((s) => selections[s.id] === s.correct);
    return {
      answered,
      correct,
      expectedText: slots.map((s) => `${s.label || s.id}: ${s.correct}`).join(' | '),
    };
  }

  // Default: single select
  const answered = Boolean(rawChoice);
  const correct = Boolean(rawChoice && rawChoice === item.correctOption);
  return {
    answered,
    correct,
    expectedText: `Option ${item.correctOption || ''}`,
  };
}
