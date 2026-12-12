import { useState, useEffect, useMemo, useRef } from 'react';
import { Search, X, Loader2, ArrowRight } from 'lucide-react';
import type { SearchEntry } from '../types';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectResult: (
    moduleId: string,
    itemId: string,
    targetTab?: 'notes' | 'scenarios' | 'qa' | 'mcq'
  ) => void;
}

export function GlobalSearchModal({
  isOpen,
  onClose,
  onSelectResult,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [entries, setEntries] = useState<SearchEntry[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTimeout(() => inputRef.current?.focus(), 40);

    if (entries !== null || loading) return;
    setLoading(true);
    fetch('./data/search-index.json')
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load search index');
        return res.json() as Promise<SearchEntry[]>;
      })
      .then((data) => {
        setEntries(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load search index');
        setLoading(false);
      });
  }, [isOpen, entries, loading]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const results = useMemo(() => {
    if (!entries) return [];
    const terms = query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (terms.length === 0) return entries.slice(0, 20);

    const matched: SearchEntry[] = [];
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const hay = `${e.question} ${e.topicTitle} ${e.moduleTitle} ${e.difficulty}`.toLowerCase();
      let ok = true;
      for (const t of terms) {
        if (!hay.includes(t)) {
          ok = false;
          break;
        }
      }
      if (ok) {
        matched.push(e);
        if (matched.length >= 60) break;
      }
    }
    return matched;
  }, [entries, query]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-3 sm:pt-[8vh] px-3 sm:px-4 bg-slate-900/25 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Search all questions"
    >
      <div
        className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search across all questions (e.g. overlay2, rebase, etcd quorum, Terraform state)..."
            className="flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-2 py-0.5 text-[11px] font-mono rounded bg-slate-100 text-slate-500 border border-slate-200 cursor-pointer"
          >
            ESC
          </button>
        </div>

        <div className="max-h-[74dvh] sm:max-h-[60vh] overflow-y-auto divide-y divide-slate-100">
          {loading && (
            <div className="p-8 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
              <span>Loading search index...</span>
            </div>
          )}

          {error && <div className="p-6 text-sm text-rose-600 text-center">{error}</div>}

          {!loading && !error && results.length === 0 && (
            <div className="p-8 text-center text-sm text-slate-500">
              No matching questions found for "{query}".
            </div>
          )}

          {!loading &&
            !error &&
            results.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectResult(item.moduleId, item.itemId, item.targetTab);
                  onClose();
                }}
                className="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-0.5">
                    <span className="font-mono font-semibold text-blue-600">
                      {item.number}
                    </span>
                    <span>•</span>
                    <span className="truncate font-medium">{item.topicTitle}</span>
                    <span>•</span>
                    <span className="truncate">{item.moduleTitle}</span>
                  </div>
                  <div className="text-sm font-medium text-slate-900 line-clamp-1 group-hover:text-blue-600">
                    {item.question.replace(/\*\*/g, '').replace(/`/g, '')}
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
              </button>
            ))}
        </div>
      </div>
    </div>
  );
}
