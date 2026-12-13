import { useState, useMemo } from 'react';
import {
  Terminal,
  Search,
  Copy,
  Check,
  AlertTriangle,
  Info,
  HelpCircle,
  Eye,
  EyeOff,
  Sliders,
  BookOpen,
} from 'lucide-react';
import {
  COMMANDS_DOCS,
  COMMAND_CATEGORIES,
  COMMON_FLAGS_CHEAT_SHEET,
  COMMAND_EXERCISES,
} from '../data/commandsData';

export function CommandsView() {
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [revealedExercises, setRevealedExercises] = useState<Record<number, boolean>>({});

  const q = query.trim().toLowerCase();

  const filteredDocs = useMemo(() => {
    return COMMANDS_DOCS.filter((doc) => {
      if (activeCategory !== 'All' && activeCategory !== 'Common Flags' && activeCategory !== 'Exercises') {
        if (doc.category !== activeCategory) return false;
      }
      if (!q) return true;
      const hay = [
        doc.name,
        doc.syntax,
        doc.category,
        doc.summary,
        ...(doc.details || []),
        doc.warning || '',
        ...doc.flags.map((f) => `${f.flag} ${f.longOption || ''} ${f.meaning}`),
        ...doc.examples,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [activeCategory, q]);

  const filteredCommonFlags = useMemo(() => {
    if (!q) return COMMON_FLAGS_CHEAT_SHEET;
    return COMMON_FLAGS_CHEAT_SHEET.filter((f) =>
      `${f.flag} ${f.meaning} ${f.example}`.toLowerCase().includes(q)
    );
  }, [q]);

  const filteredExercises = useMemo(() => {
    if (!q) return COMMAND_EXERCISES;
    return COMMAND_EXERCISES.filter((ex) =>
      `${ex.prompt} ${ex.answer} ${ex.explanation}`.toLowerCase().includes(q)
    );
  }, [q]);

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(text);
    setTimeout(() => setCopiedKey((cur) => (cur === text ? null : cur)), 1500);
  };

  const jumpToCommand = (id: string) => {
    const el = document.getElementById(`cmd-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const showCommands = activeCategory !== 'Common Flags' && activeCategory !== 'Exercises';
  const showCommonFlags = activeCategory === 'All' || activeCategory === 'Common Flags';
  const showExercises = activeCategory === 'All' || activeCategory === 'Exercises';

  const totalFlagsCount = useMemo(
    () => COMMANDS_DOCS.reduce((acc, d) => acc + d.flags.length, 0),
    []
  );

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header + Search + Category Filter */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-7 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-bold uppercase tracking-wider">
              <Terminal className="w-3.5 h-3.5" />
              <span>GNU / Ubuntu Linux Command Dictionary</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
              Complete Linux &amp; DevOps Commands with All Flags
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Every command documented with exact syntax, full GNU/Ubuntu short &amp; long options, practical examples, and safety notes (`command [options] [arguments]`).
            </p>
          </div>

          <div className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 border border-slate-200 tabular-nums shrink-0">
            {COMMANDS_DOCS.length} Commands · {totalFlagsCount} Documented Flags · {COMMAND_EXERCISES.length} Exercises
          </div>
        </div>

        <div className="relative max-w-xl">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search any command, flag, or long option (e.g. mkdir, --parents, -lah, -tulpn, usermod, chmod, az)..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500"
          />
        </div>

        <div className="flex flex-wrap gap-1.5 pt-1">
          {['All', ...COMMAND_CATEGORIES, 'Common Flags', 'Exercises'].map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveCategory(cat)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                activeCategory === cat
                  ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                  : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Quick Command Jump Index */}
        {showCommands && filteredDocs.length > 1 && (
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
              <span>Quick Jump Index ({filteredDocs.length} Commands)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {filteredDocs.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => jumpToCommand(doc.id)}
                  className="px-2.5 py-1 rounded-md text-xs font-mono font-semibold bg-slate-100/80 text-slate-700 border border-slate-200/80 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200 transition-colors cursor-pointer"
                >
                  {doc.name}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Command Cards with 3-Column GNU Flag Tables & Examples */}
      {showCommands && (
        <div className="space-y-5">
          {filteredDocs.map((doc) => (
            <article
              key={doc.id}
              id={`cmd-${doc.id}`}
              className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4 scroll-mt-20"
            >
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                    {doc.category}
                  </span>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 font-mono">
                    {doc.name}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600">{doc.summary}</p>
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200/80 text-xs font-mono text-slate-800 mt-1">
                    <span className="font-sans text-[11px] font-bold uppercase text-slate-500">
                      Syntax:
                    </span>
                    <span className="notranslate" translate="no">
                      {doc.syntax}
                    </span>
                  </div>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                  {doc.flags.length} Options
                </span>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-[1.35fr_0.65fr] gap-4 items-start">
                {/* 3-Column GNU Flag Table */}
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                        <th className="py-2 px-3 font-bold">Flag</th>
                        <th className="py-2 px-3 font-bold">Long Option</th>
                        <th className="py-2 px-3 font-bold">Explanation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {doc.flags.map((f, idx) => (
                        <tr key={`${doc.id}-${idx}-${f.flag}`} className="hover:bg-slate-50/70">
                          <td className="py-2 px-3 font-mono font-bold text-blue-700 whitespace-nowrap align-top">
                            {f.flag}
                          </td>
                          <td className="py-2 px-3 font-mono text-slate-600 whitespace-nowrap align-top">
                            {f.longOption || '—'}
                          </td>
                          <td className="py-2 px-3 text-slate-700">{f.meaning}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Copyable Examples + Important Details + Safety Warning */}
                <div className="space-y-2.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Examples
                  </div>
                  <div className="space-y-1.5">
                    {doc.examples.map((ex) => {
                      const isCopied = copiedKey === ex;
                      return (
                        <div
                          key={ex}
                          className="group flex items-center justify-between gap-2 rounded-lg bg-slate-900 px-3 py-2 text-xs text-slate-100 font-mono"
                        >
                          <code className="notranslate overflow-x-auto whitespace-nowrap" translate="no">
                            {ex}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopy(ex)}
                            aria-label={`Copy ${ex}`}
                            className="shrink-0 p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                          >
                            {isCopied ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {doc.details && doc.details.length > 0 && (
                    <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-950 space-y-1">
                      <div className="font-bold flex items-center gap-1.5 text-blue-800">
                        <Info className="w-3.5 h-3.5 shrink-0" />
                        <span>Important Details</span>
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {doc.details.map((d) => (
                          <li key={d}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {doc.warning && (
                    <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950 flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                      <span>{doc.warning}</span>
                    </div>
                  )}
                </div>
              </div>
            </article>
          ))}

          {filteredDocs.length === 0 && (
            <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center text-sm text-slate-500">
              No commands matched your filter.
            </div>
          )}
        </div>
      )}

      {/* Common Flags Cheat Sheet */}
      {showCommonFlags && filteredCommonFlags.length > 0 && (
        <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center gap-2">
            <Sliders className="w-5 h-5 text-blue-600" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Most Important Flags to Memorize ({filteredCommonFlags.length})
              </h2>
              <p className="text-xs text-slate-500">
                The same letter can mean completely different things across commands — always confirm with `cmd --help` or `man cmd`.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 px-3.5 font-bold">Flag</th>
                  <th className="py-2 px-3.5 font-bold">Common Meaning</th>
                  <th className="py-2 px-3.5 font-bold">Examples</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCommonFlags.map((row) => (
                  <tr key={row.flag} className="hover:bg-slate-50/70">
                    <td className="py-2 px-3.5 font-mono font-bold text-blue-700 whitespace-nowrap">
                      {row.flag}
                    </td>
                    <td className="py-2 px-3.5 text-slate-700">{row.meaning}</td>
                    <td className="py-2 px-3.5 font-mono text-xs text-slate-600">{row.example}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* 10 Practical Exercises */}
      {showExercises && filteredExercises.length > 0 && (
        <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-indigo-600" />
              <h2 className="text-lg font-bold text-slate-900">
                Practical Linux Command Exercises ({filteredExercises.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                const allRevealed = filteredExercises.every((e) => revealedExercises[e.id]);
                const next: Record<number, boolean> = {};
                filteredExercises.forEach((e) => {
                  next[e.id] = !allRevealed;
                });
                setRevealedExercises(next);
              }}
              className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
            >
              {filteredExercises.every((e) => revealedExercises[e.id]) ? 'Hide All' : 'Reveal All'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredExercises.map((ex) => {
              const isShown = Boolean(revealedExercises[ex.id]);
              return (
                <div
                  key={ex.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-indigo-700">
                      Exercise #{ex.id} · {ex.level}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setRevealedExercises((prev) => ({ ...prev, [ex.id]: !prev[ex.id] }))
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      {isShown ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{isShown ? 'Hide' : 'Reveal Answer'}</span>
                    </button>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{ex.prompt}</p>
                  {isShown && (
                    <div className="space-y-1.5 pt-1">
                      <div className="notranslate p-2.5 rounded-lg bg-slate-900 text-emerald-300 font-mono text-xs" translate="no">
                        {ex.answer}
                      </div>
                      <p className="text-xs text-slate-600">{ex.explanation}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
