import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { 
  ShieldAlert, 
  ShieldCheck, 
  FolderGit2, 
  ChevronDown, 
  RefreshCw, 
  AlertCircle, 
  CheckCircle2, 
  Search, 
  Filter, 
  Code2, 
  Lock,
  AlertTriangle,
  Info
} from 'lucide-react';
import { api } from '../services/api';
import { Repository, AnalysisFinding, AnalysisSummary } from '../types';
import { FindingCard } from '../components/analysis/FindingCard';

export const SecurityPage: React.FC = () => {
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
  const [excludeTests, setExcludeTests] = useState<boolean>(false);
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

  // 2. Fetch summary & findings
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

      // Load Bandit Findings
      const res = await api.getFindings(selectedRepoId, {
        tool: 'bandit',
        severity: severityFilter === 'all' ? undefined : severityFilter,
        exclude_tests: excludeTests,
        file_path: fileSearch.trim() || undefined,
        skip: page * pageSize,
        limit: pageSize,
      });

      setFindings(res.findings);
      setTotalFindings(res.total);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load security findings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setPage(0);
  }, [selectedRepoId, severityFilter, excludeTests, fileSearch]);

  useEffect(() => {
    loadFindings();
  }, [selectedRepoId, severityFilter, excludeTests, fileSearch, page]);

  // 3. Trigger Bandit Analysis
  const handleRunBandit = async () => {
    if (!selectedRepoId || analyzing) return;

    try {
      setAnalyzing(true);
      setErrorMsg(null);
      setSuccessMsg(null);

      const res = await api.runBanditAnalysis(selectedRepoId);

      if (res.success) {
        setSuccessMsg(res.message);
        await loadFindings();
      } else {
        setErrorMsg(res.error || res.message || 'Bandit security analysis failed.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to trigger Bandit analysis.');
    } finally {
      setAnalyzing(false);
    }
  };

  const currentRepo = repositories.find((r) => r.id === selectedRepoId);
  const totalPages = Math.ceil(totalFindings / pageSize);

  const highCount = summary?.high_security_findings || 0;
  const mediumCount = summary?.severity_breakdown?.['medium'] || 0;
  const lowCount = summary?.severity_breakdown?.['low'] || 0;

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col overflow-hidden bg-rv-ivory dark:bg-rv-darkBg">
      {/* Top Header Bar */}
      <div className="h-14 px-4 border-b border-rv-beige/70 dark:border-rv-darkBorder bg-rv-ivory dark:bg-rv-darkSurface flex items-center justify-between gap-4 flex-shrink-0 z-10">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400" />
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
            onClick={handleRunBandit}
            disabled={analyzing || !selectedRepoId}
            className="flex items-center gap-2 px-4 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? 'animate-spin' : ''}`} />
            <span>{analyzing ? 'Scanning with Bandit...' : 'Run Bandit Security Scan'}</span>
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
                Total Security Findings
              </p>
              <p className="text-2xl font-bold font-mono text-rv-brown dark:text-rv-darkText mt-1">
                {summary?.security_findings || totalFindings}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-red-300 dark:border-red-900 bg-red-100/50 dark:bg-red-950/40 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-red-800 dark:text-red-300">
                  High Severity
                </p>
                <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
              </div>
              <p className="text-2xl font-bold font-mono text-red-800 dark:text-red-300 mt-1">
                {highCount}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/50 dark:bg-amber-950/20 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Medium Severity
                </p>
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="text-2xl font-bold font-mono text-amber-700 dark:text-amber-400 mt-1">
                {mediumCount}
              </p>
            </div>

            <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 shadow-xs">
              <div className="flex items-center justify-between">
                <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                  Low Severity
                </p>
                <Info className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <p className="text-2xl font-bold font-mono text-blue-700 dark:text-blue-400 mt-1">
                {lowCount}
              </p>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <div className="p-3 rounded-xl border border-rv-beige/70 dark:border-rv-darkBorder bg-white/70 dark:bg-rv-darkSurface flex flex-wrap items-center justify-between gap-3 shadow-xs">
            {/* Severity Tabs & Exclude Tests Toggle */}
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <span className="text-[11px] font-bold uppercase tracking-wider text-rv-brown/50 dark:text-rv-darkMuted mr-1">
                  Severity:
                </span>
                {(['all', 'high', 'medium', 'low'] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setSeverityFilter(s)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition-colors ${
                      severityFilter === s
                        ? 'bg-red-600 text-white shadow-xs'
                        : 'text-rv-brown/70 dark:text-rv-darkMuted hover:bg-rv-beige/40 dark:hover:bg-rv-darkSurface2'
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-1.5 text-xs text-rv-brown/80 dark:text-rv-darkText cursor-pointer select-none font-medium">
                <input
                  type="checkbox"
                  checked={excludeTests}
                  onChange={(e) => setExcludeTests(e.target.checked)}
                  className="rounded border-rv-beige dark:border-rv-darkBorder text-red-600 focus:ring-red-500 w-3.5 h-3.5 cursor-pointer"
                />
                <span className="text-[11px]">Hide tests / fixtures</span>
              </label>
            </div>

            {/* File Filter Input */}
            <div className="relative min-w-[200px] flex-1 sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-rv-brown/40 dark:text-rv-darkMuted absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={fileSearch}
                onChange={(e) => setFileSearch(e.target.value)}
                placeholder="Filter by file path..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-white dark:bg-rv-darkSurface2 text-xs text-rv-brown dark:text-rv-darkText placeholder-rv-brown/40 dark:placeholder-rv-darkMuted focus:outline-none focus:ring-1 focus:ring-red-500"
              />
            </div>
          </div>

          {/* Findings List */}
          {loading ? (
            <div className="py-16 text-center text-rv-brown/50 dark:text-rv-darkMuted flex flex-col items-center gap-2">
              <RefreshCw className="w-5 h-5 animate-spin text-red-600 dark:text-red-400" />
              <span className="text-xs font-mono">Loading security findings...</span>
            </div>
          ) : findings.length === 0 ? (
            <div className="p-12 text-center rounded-2xl border border-rv-beige/60 dark:border-rv-darkBorder bg-white/40 dark:bg-rv-darkSurface/50 space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-rv-brown dark:text-rv-darkText">
                {summary ? 'No Security Issues Detected' : 'Security Scan Not Run Yet'}
              </h3>
              <p className="text-xs text-rv-brown/60 dark:text-rv-darkMuted max-w-sm mx-auto">
                {summary 
                  ? 'Bandit identified no potential security issues (such as hardcoded credentials or unsafe subprocesses) matching the current criteria.'
                  : 'Click "Run Bandit Security Scan" above to scan for hardcoded secrets, unsafe deserialization, and potential security issues.'}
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
                    Showing {page * pageSize + 1}–{Math.min((page + 1) * pageSize, totalFindings)} of {totalFindings} security findings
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
