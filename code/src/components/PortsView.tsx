import { useState, useMemo } from 'react';
import {
  Network,
  Search,
  Terminal,
  Copy,
  Check,
  Award,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Info,
  RotateCcw,
} from 'lucide-react';
import {
  IANA_PORT_RANGES,
  MUST_MEMORIZE_PORTS,
  PORT_CATEGORIES,
  PORTS_DATA,
  PORT_CHECK_COMMANDS,
  PORT_QUIZ_QUESTIONS,
} from '../data/portsData';

export function PortsView() {
  const [query, setQuery] = useState('');
  const [portCategory, setPortCategory] = useState<string>('All');
  const [protocolFilter, setProtocolFilter] = useState<'All' | 'TCP' | 'UDP'>('All');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  // Interactive 10-question revision quiz state
  const [quizAnswers, setQuizAnswers] = useState<Record<number, string>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const q = query.trim().toLowerCase();

  const filteredPorts = useMemo(() => {
    return PORTS_DATA.filter((p) => {
      if (portCategory === 'Must Memorize') {
        if (!p.mustMemorize) return false;
      } else if (portCategory !== 'All' && p.category !== portCategory) {
        return false;
      }
      if (protocolFilter !== 'All' && !p.protocol.includes(protocolFilter)) return false;
      if (!q) return true;
      return `${p.port} ${p.protocol} ${p.service} ${p.category} ${p.purpose}`
        .toLowerCase()
        .includes(q);
    });
  }, [portCategory, protocolFilter, q]);

  const handleCopy = (text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedCmd(text);
    setTimeout(() => setCopiedCmd((cur) => (cur === text ? null : cur)), 1500);
  };

  const quizScore = useMemo(() => {
    let correct = 0;
    for (const item of PORT_QUIZ_QUESTIONS) {
      if (quizAnswers[item.id] === item.correct) correct++;
    }
    return correct;
  }, [quizAnswers]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Header + Search + Filters */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-7 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold uppercase tracking-wider">
              <Network className="w-3.5 h-3.5" />
              <span>IANA · Linux · Networking · Cloud · DevOps</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
              Complete Network Port Numbers Reference (0–65535)
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              All essential TCP &amp; UDP port numbers across system services, web servers, Linux VPNs, databases, Docker/Kubernetes, monitoring, Active Directory, and email.
            </p>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
            {(['All', 'TCP', 'UDP'] as const).map((proto) => (
              <button
                key={proto}
                type="button"
                onClick={() => setProtocolFilter(proto)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  protocolFilter === proto
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {proto === 'All' ? 'All Protocols' : proto}
              </button>
            ))}
          </div>
        </div>

        {/* IANA 3 Ranges Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {IANA_PORT_RANGES.map((r) => (
            <div
              key={r.range}
              className="p-3.5 rounded-xl bg-slate-50/80 border border-slate-200/80 space-y-0.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-sm font-bold text-blue-700">{r.range}</span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  {r.category}
                </span>
              </div>
              <p className="text-xs text-slate-600">{r.purpose}</p>
            </div>
          ))}
        </div>

        {/* Search + Category Pills */}
        <div className="space-y-3 pt-1">
          <div className="relative max-w-xl">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search port (e.g. 22, 443, 6443, 30000) or service (SSH, BGP, Kerberos, Redis, etcd)..."
              className="w-full pl-10 pr-4 py-2 text-sm rounded-xl bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['All', 'Must Memorize', ...PORT_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setPortCategory(cat)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  portCategory === cat
                    ? cat === 'Must Memorize'
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* First 16 Must-Memorize Ports */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 mr-1">
            Memorize First:
          </span>
          {MUST_MEMORIZE_PORTS.map((portNum) => (
            <button
              key={portNum}
              type="button"
              onClick={() => {
                setPortCategory('All');
                setQuery(portNum);
              }}
              className="px-2 py-0.5 rounded-md font-mono text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 cursor-pointer"
            >
              {portNum}
            </button>
          ))}
        </div>
      </div>

      {/* Main Ports Table */}
      <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Showing {filteredPorts.length} of {PORTS_DATA.length} Port Entries
          </div>
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>Port conventions are defaults; services can listen on custom ports.</span>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-3.5 font-bold">Port</th>
                <th className="py-2.5 px-3.5 font-bold">Protocol</th>
                <th className="py-2.5 px-3.5 font-bold">Service</th>
                <th className="py-2.5 px-3.5 font-bold hidden md:table-cell">Category</th>
                <th className="py-2.5 px-3.5 font-bold">Purpose &amp; Operational Note</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPorts.map((row, idx) => (
                <tr key={`${row.category}-${row.port}-${row.service}-${idx}`} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3.5 font-mono font-bold text-blue-700 whitespace-nowrap">
                    {row.port}
                  </td>
                  <td className="py-2.5 px-3.5 whitespace-nowrap">
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                      {row.protocol}
                    </span>
                  </td>
                  <td className="py-2.5 px-3.5 font-semibold text-slate-900 whitespace-nowrap">
                    {row.service}
                  </td>
                  <td className="py-2.5 px-3.5 text-slate-500 hidden md:table-cell whitespace-nowrap">
                    {row.category}
                  </td>
                  <td className="py-2.5 px-3.5 text-slate-600">{row.purpose}</td>
                </tr>
              ))}
              {filteredPorts.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    No matching ports found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* How to Check Ports in Linux */}
      <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Terminal className="w-5 h-5 text-emerald-600" />
          <h2 className="text-lg font-bold text-slate-900">
            How to Check &amp; Troubleshoot Ports in Linux
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {PORT_CHECK_COMMANDS.map((item) => {
            const isCopied = copiedCmd === item.cmd;
            return (
              <div
                key={item.cmd}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">{item.label}</span>
                  <button
                    type="button"
                    onClick={() => handleCopy(item.cmd)}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span className="text-emerald-700">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <pre className="notranslate p-2.5 rounded-lg bg-slate-900 text-slate-100 text-xs font-mono overflow-x-auto" translate="no">
                  <code>{item.cmd}</code>
                </pre>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive 10-Question Port Revision Quiz */}
      <section className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-indigo-600" />
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Interactive Port-Number Revision Quiz ({PORT_QUIZ_QUESTIONS.length} Questions)
              </h2>
              <p className="text-xs text-slate-500">
                Test instant recall of interview-critical Linux, Database &amp; Kubernetes ports.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {quizSubmitted && (
              <span
                className={`px-3 py-1 rounded-lg text-xs font-bold border ${
                  quizScore >= 8
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                Score: {quizScore} / {PORT_QUIZ_QUESTIONS.length}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                setQuizAnswers({});
                setQuizSubmitted(false);
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={() => setQuizSubmitted(true)}
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
            >
              Submit Quiz
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {PORT_QUIZ_QUESTIONS.map((item) => {
            const chosen = quizAnswers[item.id];
            const isCorrect = chosen === item.correct;
            return (
              <div
                key={item.id}
                className={`p-4 rounded-xl border space-y-2.5 ${
                  quizSubmitted
                    ? isCorrect
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-rose-200 bg-rose-50/40'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-sm font-bold text-slate-900">
                    {item.id}. {item.question}
                  </div>
                  {quizSubmitted && (
                    isCorrect ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                    )
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {item.options.map((opt) => {
                    const isPicked = chosen === opt;
                    const isRightOpt = opt === item.correct;
                    let cls =
                      'border-slate-200 bg-white text-slate-700 hover:border-blue-400';
                    if (quizSubmitted) {
                      if (isRightOpt) cls = 'border-emerald-500 bg-emerald-50 text-emerald-800 font-bold';
                      else if (isPicked) cls = 'border-rose-400 bg-rose-50 text-rose-800';
                    } else if (isPicked) {
                      cls = 'border-blue-600 bg-blue-50 text-blue-800 font-bold';
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        disabled={quizSubmitted}
                        onClick={() =>
                          setQuizAnswers((prev) => ({ ...prev, [item.id]: opt }))
                        }
                        className={`px-3 py-2 rounded-lg border text-xs font-mono transition-colors cursor-pointer disabled:cursor-default ${cls}`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Official IANA Registry Link */}
      <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
        <span>
          <strong>Official Reference:</strong> Authoritative port assignments are maintained by the Internet Assigned Numbers Authority (IANA).
        </span>
        <a
          href="https://www.iana.org/assignments/service-names-port-numbers"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 font-semibold text-blue-600 hover:underline"
        >
          <span>Explore IANA Service Name &amp; Port Registry</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
}
