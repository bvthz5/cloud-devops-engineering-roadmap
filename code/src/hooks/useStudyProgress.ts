import { useState, useEffect, useCallback } from 'react';

interface ProgressData {
  mastered: Record<string, boolean>;
  flagged: Record<string, boolean>;
  mcqChoices: Record<string, string>;
  recentModuleIds: string[];
}

const STORAGE_KEY = 'devops_qa_studio_progress_v1';

function loadInitialState(): ProgressData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ProgressData>;
      return {
        mastered: parsed.mastered || {},
        flagged: parsed.flagged || {},
        mcqChoices: parsed.mcqChoices || {},
        recentModuleIds: Array.isArray(parsed.recentModuleIds) ? parsed.recentModuleIds : [],
      };
    }
  } catch {
    // ignore storage read error
  }
  return {
    mastered: {},
    flagged: {},
    mcqChoices: {},
    recentModuleIds: [],
  };
}

export function useStudyProgress() {
  const [state, setState] = useState<ProgressData>(loadInitialState);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota error
    }
  }, [state]);

  // Ensure pure white / light mode at all times
  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  const toggleMastered = useCallback((compositeId: string) => {
    setState((prev) => {
      const next = { ...prev.mastered };
      if (next[compositeId]) delete next[compositeId];
      else next[compositeId] = true;
      return { ...prev, mastered: next };
    });
  }, []);

  const toggleFlagged = useCallback((compositeId: string) => {
    setState((prev) => {
      const next = { ...prev.flagged };
      if (next[compositeId]) delete next[compositeId];
      else next[compositeId] = true;
      return { ...prev, flagged: next };
    });
  }, []);

  const setMcqChoice = useCallback((compositeId: string, optionKey: string) => {
    setState((prev) => {
      const next = { ...prev.mcqChoices };
      if (!optionKey) delete next[compositeId];
      else next[compositeId] = optionKey;
      return { ...prev, mcqChoices: next };
    });
  }, []);

  const resetModuleMcqs = useCallback((moduleId: string) => {
    setState((prev) => {
      const next = { ...prev.mcqChoices };
      const prefix = `${moduleId}::`;
      for (const k of Object.keys(next)) {
        if (k.startsWith(prefix)) delete next[k];
      }
      return { ...prev, mcqChoices: next };
    });
  }, []);

  const recordRecentModule = useCallback((moduleId: string) => {
    setState((prev) => {
      const filtered = prev.recentModuleIds.filter((id) => id !== moduleId);
      return {
        ...prev,
        recentModuleIds: [moduleId, ...filtered].slice(0, 8),
      };
    });
  }, []);

  return {
    mastered: state.mastered,
    flagged: state.flagged,
    mcqChoices: state.mcqChoices,
    recentModuleIds: state.recentModuleIds,
    toggleMastered,
    toggleFlagged,
    setMcqChoice,
    resetModuleMcqs,
    recordRecentModule,
    masteredCount: Object.keys(state.mastered).length,
    flaggedCount: Object.keys(state.flagged).length,
  };
}
