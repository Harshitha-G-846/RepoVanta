import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { 
  Sparkles, 
  FolderGit2, 
  ChevronDown, 
  RefreshCw, 
  AlertCircle, 
  CheckCircle2, 
  Search, 
  Filter, 
  FileCode2, 
  Code2, 
  ArrowRight,
  ShieldCheck,
  AlertTriangle,
  Info
} from 'lucide-react';
import { api } from '../services/api';
import { Repository, AnalysisFinding, AnalysisSummary } from '../types';
import { FindingCard } from '../components/analysis/FindingCard';

export const CodeQualityPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);

  const [findings, setFindings] = useState<AnalysisFinding[]>([]);
  const [totalFindings, setTotalFindings] = useState(0);
  const [loading, setLoading] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [summary, setSummary] = useState<AnalysisSummary | null>(null);

  // Filters & Pagination
  const [severityFilter, setSeverityFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [fileSearch, setFileSearch] = useState<string>('');
  const [page, setPage] = useState(0);
  const pageSize = 20;

  // 1. Fetch repositories
  useEffect(() => {
    const fetchRepos = async () => {
      try {
        const repos = await api.getRepositories();
        setRepositories(repos);

        const repoParam = searchParams.get('repo');
        if (repoParam) {
          const parsed = parseInt(repoParam, 10);
          if (repos.some((r) => r.id === parsed)) {
            setSelectedRepoId(parsed);
            return;
          }
        }

        if (repos.length > 0) {
          const readyRepo = repos.find((r) => r.status === 'completed' || r.status === 'ready') || repos[0];
          setSelectedRepoId(readyRepo.id);
        }
      } catch (err) {
        console.error('Failed to load repositories', err);
      }
    };
    fetchRepos();
  }, []);

  // 2. Fetch summary & findings when selected repo or filters change
  const loadFindings = async () => {
    if (!selectedRepoId) return;

    try {
      setLoading(true);
      setErrorMsg(null);

      // Load Summary
      try {
        const sum = await api.getAnalysisSummary(selectedRepoId);
        setSummary(sum);
      } catch {
        // Summary might not exist yet if unanalyzed
      }

      // Load Ruff Findings
      const res = await api.getFindings(selectedRepoId, {
        tool: 'ruff',
        severity: severityFilter === 'all' ? undefined : severityFilter,
        category: categoryFilter === 'all' ? undefined : categoryFilter,
        file_path: fileSearch.trim() || undefined,
        skip: page * pageSize,
        limit: pageSize,
      });

      setFindings(res.findings);
      setTotalFindings(res.total);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load code quality findings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPage(0);
  }, [selectedRepoId, severityFilter, categoryFilter, fileSearch]);

  useEffect(() => {
    loadFindings();
  }, [selectedRepoId, severityFilter, categoryFilter, fileSearch, page]);

  // 3. Trigger Ruff Analysis
  const handleRunRuff = async () => {
    if (!selectedRepoId || analyzing) return;

    try {
      setAnalyzing(true);
      setErrorMsg(null);
      setSuccessMsg(null);

      const res = await api.runRuffAnalysis(selectedRepoId);

      if (res.success) {
        setSuccessMsg(res.message);
        await loadFindings();
      } else {
        setErrorMsg(res.error || res.message || 'Ruff analysis failed.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to trigger Ruff analysis.');
    } finally {
      setAnalyzing(false);
    }
  };

  const currentRepo = repositories.find((r) => r.id === selectedRepoId);
  const totalPages = Math.ceil(totalFindings / pageSize);

  const errorCount = summary?.severity_breakdown?.['error'] || 0;
  const warningCount = summary?.severity_breakdown?.['warning'] || 0;
  const infoCount = summary?.severity_breakdown?.['info'] || 0;

  const modernizationCount = summary?.category_breakdown?.['Modernization'] || 0;
  const bugPreventionCount = summary?.category_breakdown?.['Bug Prevention'] || 0;
  const styleAndCleanupCount = 
    (summary?.category_breakdown?.['Unused Symbols'] || 0) + 
    (summary?.category_breakdown?.['Import Sorting'] || 0) + 
    (summary?.category_breakdown?.['Style & Formatting'] || 0);

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col overflow-hidden bg-rv-ivory dark:bg-rv-darkBg">
      {/* Top Header Bar */}
      <div className="h-14 px-4 border-b border-rv-beige/70 dark:border-rv-darkBorder bg-rv-ivory dark:bg-rv-darkSurface flex items-center justify-between gap-4 flex-shrink-0 z-10">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-rv-gold" />
            <span className="text-xs font-bold uppercase tracking-wider text-rv-brown/70 dark:text-rv-darkMuted hidden sm:inline">
              Repository:
            </span>
          </div>

          <div className="relative">
            <select
              value={selectedRepoId || ''}
              onChange={(e) => setSelectedRepoId(Number(e.target.value))}
              className="appearance-none pl-3 pr-8 py-1.5 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-white/80 dark:bg-rv-darkSurface2 text-xs font-bold font-mono text-rv-brown dark:text-rv-darkText focus:outline-none focus:ring-2 focus:ring-rv-gold/50 cursor-pointer"
            >
              {repositories.map((repo) => (
                <option key={repo.id} value={repo.id}>
                  {repo.owner}/{repo.name} ({repo.status})
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-rv-brown/60 dark:text-rv-darkMuted absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {currentRepo && (
            <button
              onClick={() => navigate(`/explorer/${currentRepo.id}`)}
              className="hidden md:flex items-center gap-1 text-xs text-rv-brown/60 hover:text-rv-gold dark:text-rv-darkMuted dark:hover:text-rv-gold transition-colors font-mono"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Explore Code</span>
            </button>
          )}
        </div>

        {/* Action Button */}
        <div className="flex items-center gap-3">
          <button
            onClick={handleRunRuff}
            disabled={analyzing || !selectedRepoId}
            className="flex items-center gap-2 px-4 py-1.5 rounded-lg bg-rv-gold hover:bg-rv-goldHover disabled:opacity-50 text-rv-ivory text-xs font-bold shadow-xs transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? 'animate-spin' : ''}`} />
            <span>{analyzing ? 'Analyzing with Ruff...' : 'Run Ruff Analysis'}</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
        <div className="max-w-6xl mx-auto space-y-6">
          {/* Status Notifications */}
          {successMsg && (
            <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                <span>{successMsg}</span>
              </div>
              <button 
                onClick={() => setSuccessMsg(null)}
                className="text-emerald-700 dark:text-emerald-400 font-bold hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/80 dark:bg-red-950/40 text-rv-rose text-xs flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{errorMsg}</span>
              </div>
              <button 
                onClick={() => setErrorMsg(null)}
                className="text-rv-rose font-bold hover:underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Metric Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
            <div className="p-4 rounded-xl border border-rv-beige/70 dark:border-rv-darkBorder bg-white/70 dark:bg-rv-darkSurface shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-rv-brown/60 dark:text-rv-darkMuted">
                Total Quality Findings
              </p>
              <p className="text-2xl font-bold font-mono text-rv-brown dark:text-rv-darkText mt-1">
                {summary?.quality_findings || totalFindings}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                  Modernization
                </p>
                <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <p className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-400 mt-1">
                {modernizationCount}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Bug Prevention
                </p>
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="text-2xl font-bold font-mono text-amber-700 dark:text-amber-400 mt-1">
                {bugPreventionCount || warningCount}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-purple-200 dark:border-purple-900/60 bg-purple-50/50 dark:bg-purple-950/20 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-purple-700 dark:text-purple-400">
                  Style & Cleanup
                </p>
                <Info className="w-4 h-4 text-purple-600 dark:text-purple-400" />
              </div>
              <p className="text-2xl font-bold font-mono text-purple-700 dark:text-purple-400 mt-1">
                {styleAndCleanupCount}
              </p>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="p-3 rounded-xl border border-rv-beige/70 dark:border-rv-darkBorder bg-white/70 dark:bg-rv-darkSurface space-y-3 shadow-xs">
            {/* Category Filter Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-rv-brown/50 dark:text-rv-darkMuted mr-1">
                Category:
              </span>
              {[
                { id: 'all', label: 'All' },
                { id: 'Modernization', label: 'Modernization' },
                { id: 'Bug Prevention', label: 'Bug Prevention' },
                { id: 'Unused Symbols', label: 'Unused Symbols' },
                { id: 'Import Sorting', label: 'Import Sorting' },
                { id: 'Style & Formatting', label: 'Style & Formatting' },
              ].map((c) => (
                <button
                  key={c.id}
                  onClick={() => setCategoryFilter(c.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    categoryFilter === c.id
                      ? 'bg-rv-gold text-rv-ivory shadow-xs'
                      : 'text-rv-brown/70 dark:text-rv-darkMuted hover:bg-rv-beige/40 dark:hover:bg-rv-darkSurface2'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            {/* Severity Tabs & Search */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-rv-beige/50 dark:border-rv-darkBorder/60">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <span className="text-[11px] font-bold uppercase tracking-wider text-rv-brown/50 dark:text-rv-darkMuted mr-1">
                  Severity:
                </span>
                {(['all', 'warning', 'info', 'error'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setSeverityFilter(s)}
                    className={`px-2.5 py-0.5 rounded-md text-xs font-semibold capitalize transition-colors ${
                      severityFilter === s
                        ? 'bg-rv-brown text-rv-ivory dark:bg-rv-darkText dark:text-rv-darkBg shadow-xs'
                        : 'text-rv-brown/70 dark:text-rv-darkMuted hover:bg-rv-beige/40 dark:hover:bg-rv-darkSurface2'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              {/* File Filter Input */}
              <div className="relative min-w-[200px] flex-1 sm:flex-initial">
                <Search className="w-3.5 h-3.5 text-rv-brown/40 dark:text-rv-darkMuted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fileSearch}
                  onChange={(e) => setFileSearch(e.target.value)}
                  placeholder="Filter by file path..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-white dark:bg-rv-darkSurface2 text-xs text-rv-brown dark:text-rv-darkText placeholder-rv-brown/40 dark:placeholder-rv-darkMuted focus:outline-none focus:ring-1 focus:ring-rv-gold"
                />
              </div>
            </div>
          </div>

          {/* Findings List */}
          {loading ? (
            <div className="py-16 text-center text-rv-brown/50 dark:text-rv-darkMuted flex flex-col items-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-rv-gold" />
              <span className="text-xs font-mono">Loading code quality findings...</span>
            </div>
          ) : findings.length === 0 ? (
            <div className="p-12 text-center rounded-2xl border border-rv-beige/60 dark:border-rv-darkBorder bg-white/40 dark:bg-rv-darkSurface/50 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-rv-brown dark:text-rv-darkText">
                {summary ? 'No Quality Issues Found' : 'Analysis Not Run Yet'}
              </h3>
              <p className="text-xs text-rv-brown/60 dark:text-rv-darkMuted max-w-sm mx-auto">
                {summary 
                  ? 'All inspected Python files meet code-quality standards or no violations match current filters.'
                  : 'Click "Run Ruff Analysis" above to inspect this repository for linting violations, unused imports, and style problems.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {findings.map((f) => (
                <FindingCard 
                  key={f.id} 
                  finding={f} 
                  repoId={selectedRepoId || 0} 
                />
              ))}

              {/* Pagination Controls */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-4 border-t border-rv-beige/70 dark:border-rv-darkBorder text-xs text-rv-brown/70 dark:text-rv-darkMuted">
                  <span>
                    Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, totalFindings)} of {totalFindings} findings
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      disabled={page === 0}
                      className="px-3 py-1 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-white dark:bg-rv-darkSurface hover:bg-rv-beige/30 disabled:opacity-40 font-medium"
                    >
                      Previous
                    </button>
                    <span className="font-mono">
                      Page {page + 1} of {totalPages}
                    </span>
                    <button
                      onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                      disabled={page >= totalPages - 1}
                      className="px-3 py-1 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-white dark:bg-rv-darkSurface hover:bg-rv-beige/30 disabled:opacity-40 font-medium"
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
