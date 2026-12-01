import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  GitCommit,
  GitBranch,
  FolderGit2,
  Users,
  UserCheck,
  FileCode,
  TrendingUp,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Plus,
  Minus,
  Clock,
  Flame,
  Award,
  ChevronDown,
} from 'lucide-react';
import { api } from '../services/api';
import {
  Repository,
  GitSummaryResponse,
  CommitActivityPoint,
  CommitListItem,
  CommitDetailResponse,
  ContributorStats,
  ContributorDetailResponse,
  FrequentlyChangedFile,
} from '../types';
import { CommitActivityChart } from '../components/git/CommitActivityChart';
import { CommitHistoryList } from '../components/git/CommitHistoryList';
import { CommitDetailsModal } from '../components/git/CommitDetailsModal';
import { ContributorLeaderboard } from '../components/git/ContributorLeaderboard';
import { FrequentlyChangedFiles } from '../components/git/FrequentlyChangedFiles';

export const GitInsightsPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Repositories state
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);

  // Git Data state
  const [summary, setSummary] = useState<GitSummaryResponse | null>(null);
  const [activity, setActivity] = useState<CommitActivityPoint[]>([]);
  const [timeRange, setTimeRange] = useState<string>('all');
  const [commits, setCommits] = useState<CommitListItem[]>([]);
  const [totalCommits, setTotalCommits] = useState<number>(0);
  const [contributors, setContributors] = useState<ContributorStats[]>([]);
  const [frequentlyChangedFiles, setFrequentlyChangedFiles] = useState<FrequentlyChangedFile[]>([]);

  // Selected Commit & Contributor Details
  const [selectedCommitHash, setSelectedCommitHash] = useState<string | null>(null);
  const [commitDetail, setCommitDetail] = useState<CommitDetailResponse | null>(null);
  const [isCommitModalOpen, setIsCommitModalOpen] = useState(false);
  const [loadingCommitDetail, setLoadingCommitDetail] = useState(false);

  const [selectedContributor, setSelectedContributor] = useState<ContributorDetailResponse | null>(null);

  // Filters & Pagination for Commits
  const [commitSearch, setCommitSearch] = useState<string>('');
  const [selectedAuthor, setSelectedAuthor] = useState<string>('');
  const [page, setPage] = useState<number>(0);
  const pageSize = 15;

  // Tabs: 'history' | 'contributors' | 'hotspots'
  const [activeTab, setActiveTab] = useState<'history' | 'contributors' | 'hotspots'>('history');

  // Loading & Action states
  const [loading, setLoading] = useState<boolean>(false);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // 1. Fetch repositories on mount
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

  // Update URL param when selectedRepoId changes
  const handleSelectRepo = (id: number) => {
    setSelectedRepoId(id);
    setSearchParams({ repo: id.toString() });
    setPage(0);
    setCommitSearch('');
    setSelectedAuthor('');
    setSelectedContributor(null);
  };

  // 2. Fetch Git Data for selected repo
  const loadGitData = useCallback(async () => {
    if (!selectedRepoId) return;

    try {
      setLoading(true);
      setErrorMsg(null);

      // Load Summary
      try {
        const sum = await api.getGitSummary(selectedRepoId);
        setSummary(sum);
      } catch {
        setSummary(null);
      }

      // Load Activity
      try {
        const act = await api.getCommitActivity(selectedRepoId, timeRange);
        setActivity(act);
      } catch {
        setActivity([]);
      }

      // Load Commits History
      try {
        const commRes = await api.getCommitsHistory(selectedRepoId, {
          search: commitSearch.trim() || undefined,
          author: selectedAuthor || undefined,
          skip: page * pageSize,
          limit: pageSize,
        });
        setCommits(commRes.commits);
        setTotalCommits(commRes.total);
      } catch {
        setCommits([]);
        setTotalCommits(0);
      }

      // Load Contributors
      try {
        const contribs = await api.getContributors(selectedRepoId);
        setContributors(contribs);
      } catch {
        setContributors([]);
      }

      // Load Frequently Changed Files
      try {
        const files = await api.getFrequentlyChangedFiles(selectedRepoId, 25);
        setFrequentlyChangedFiles(files);
      } catch {
        setFrequentlyChangedFiles([]);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load Git history data.');
    } finally {
      setLoading(false);
    }
  }, [selectedRepoId, timeRange, commitSearch, selectedAuthor, page]);

  useEffect(() => {
    loadGitData();
  }, [loadGitData]);

  // 3. Trigger Git History Sync
  const handleSyncGit = async () => {
    if (!selectedRepoId || syncing) return;

    try {
      setSyncing(true);
      setErrorMsg(null);
      setSuccessMsg(null);

      const res = await api.syncGitHistory(selectedRepoId);
      if (res.success) {
        setSuccessMsg(res.message);
        await loadGitData();
      } else {
        setErrorMsg(res.message || 'Failed to synchronize Git history.');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Error occurred while synchronizing Git history.');
    } finally {
      setSyncing(false);
    }
  };

  // 4. Load single commit detail modal
  const handleInspectCommit = async (hash: string) => {
    if (!selectedRepoId) return;
    try {
      setSelectedCommitHash(hash);
      setIsCommitModalOpen(true);
      setLoadingCommitDetail(true);
      const detail = await api.getCommitDetails(selectedRepoId, hash);
      setCommitDetail(detail);
    } catch (err: any) {
      console.error('Failed to load commit detail', err);
    } finally {
      setLoadingCommitDetail(false);
    }
  };

  // 5. Load single contributor details
  const handleSelectContributor = async (authorName: string) => {
    if (!selectedRepoId) return;
    try {
      const detail = await api.getContributorDetails(selectedRepoId, authorName);
      setSelectedContributor(detail);
    } catch (err) {
      console.error('Failed to load contributor details', err);
    }
  };

  const handleNavigateToFile = (filePath: string) => {
    if (!selectedRepoId) return;
    setIsCommitModalOpen(false);
    navigate(`/explorer/${selectedRepoId}?file=${encodeURIComponent(filePath)}`);
  };

  const currentRepo = repositories.find((r) => r.id === selectedRepoId);
  const authorNames = contributors.map((c) => c.author_name);

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header & Repository Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl">
              <GitBranch className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
                Git Insights & Evolution
              </h1>
              <p className="text-sm text-stone-500 dark:text-stone-400">
                Understand repository progression, track code churn, and identify development hotspots.
              </p>
            </div>
          </div>
        </div>

        {/* Repository selector & Sync action */}
        <div className="flex flex-wrap items-center gap-3">
          {repositories.length > 0 && (
            <div className="relative">
              <select
                value={selectedRepoId || ''}
                onChange={(e) => handleSelectRepo(Number(e.target.value))}
                className="appearance-none pl-9 pr-8 py-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg text-sm font-medium text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50 shadow-xs cursor-pointer"
              >
                {repositories.map((repo) => (
                  <option key={repo.id} value={repo.id}>
                    {repo.name} ({repo.default_branch || 'main'})
                  </option>
                ))}
              </select>
              <FolderGit2 className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <ChevronDown className="w-4 h-4 text-stone-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          )}

          <button
            onClick={handleSyncGit}
            disabled={!selectedRepoId || syncing}
            className="flex items-center gap-2 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-sm font-medium transition-all shadow-sm hover:shadow disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing...' : 'Sync Git History'}</span>
          </button>
        </div>
      </div>

      {/* Notifications / Alerts */}
      {errorMsg && (
        <div className="flex items-center gap-2.5 p-3.5 bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-400 rounded-xl text-sm animate-in fade-in">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-xs underline hover:no-underline">
            Dismiss
          </button>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2.5 p-3.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-400 rounded-xl text-sm animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="flex-1">{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="text-xs underline hover:no-underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Overview Metrics Cards */}
      {summary && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {/* Card 1: Total Commits */}
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-stone-500 mb-1">
              <span className="text-xs font-medium">Total Commits</span>
              <GitCommit className="w-4 h-4 text-amber-600" />
            </div>
            <div className="text-2xl font-bold text-stone-900 dark:text-stone-100">
              {summary.total_commits.toLocaleString()}
            </div>
            <div className="text-[11px] text-stone-400 mt-1 truncate">
              Branch: {summary.default_branch}
            </div>
          </div>

          {/* Card 2: Total Contributors */}
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-stone-500 mb-1">
              <span className="text-xs font-medium">Contributors</span>
              <Users className="w-4 h-4 text-blue-600" />
            </div>
            <div className="text-2xl font-bold text-stone-900 dark:text-stone-100">
              {summary.total_contributors}
            </div>
            <div className="text-[11px] text-stone-400 mt-1">Total unique authors</div>
          </div>

          {/* Card 3: Active Contributors (30d) */}
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-stone-500 mb-1">
              <span className="text-xs font-medium">Active (30d)</span>
              <UserCheck className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold text-stone-900 dark:text-stone-100">
              {summary.active_contributors_30d}
            </div>
            <div className="text-[11px] text-stone-400 mt-1">Active in project window</div>
          </div>

          {/* Card 4: Files Changed */}
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-stone-500 mb-1">
              <span className="text-xs font-medium">Files Touched</span>
              <FileCode className="w-4 h-4 text-purple-600" />
            </div>
            <div className="text-2xl font-bold text-stone-900 dark:text-stone-100">
              {summary.total_files_changed.toLocaleString()}
            </div>
            <div className="text-[11px] text-stone-400 mt-1">Unique files in commits</div>
          </div>

          {/* Card 5: Insertions */}
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-stone-500 mb-1">
              <span className="text-xs font-medium">Additions</span>
              <Plus className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 font-mono">
              +{summary.total_insertions.toLocaleString()}
            </div>
            <div className="text-[11px] text-stone-400 mt-1">Lines added</div>
          </div>

          {/* Card 6: Deletions */}
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-4 shadow-xs">
            <div className="flex items-center justify-between text-stone-500 mb-1">
              <span className="text-xs font-medium">Deletions</span>
              <Minus className="w-4 h-4 text-rose-600" />
            </div>
            <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 font-mono">
              -{summary.total_deletions.toLocaleString()}
            </div>
            <div className="text-[11px] text-stone-400 mt-1">Lines removed</div>
          </div>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-6 border-b border-stone-200 dark:border-stone-800 text-sm">
        <button
          onClick={() => setActiveTab('history')}
          className={`pb-3 font-semibold flex items-center gap-2 border-b-2 -mb-px transition-colors ${
            activeTab === 'history'
              ? 'border-amber-600 text-amber-600 dark:text-amber-400'
              : 'border-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          <span>Commit Activity & History</span>
        </button>

        <button
          onClick={() => setActiveTab('contributors')}
          className={`pb-3 font-semibold flex items-center gap-2 border-b-2 -mb-px transition-colors ${
            activeTab === 'contributors'
              ? 'border-amber-600 text-amber-600 dark:text-amber-400'
              : 'border-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
          }`}
        >
          <Award className="w-4 h-4" />
          <span>Contributors ({contributors.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('hotspots')}
          className={`pb-3 font-semibold flex items-center gap-2 border-b-2 -mb-px transition-colors ${
            activeTab === 'hotspots'
              ? 'border-amber-600 text-amber-600 dark:text-amber-400'
              : 'border-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
          }`}
        >
          <Flame className="w-4 h-4" />
          <span>Hotspot Files ({frequentlyChangedFiles.length})</span>
        </button>
      </div>

      {/* Tab 1: Commit Activity & History */}
      {activeTab === 'history' && (
        <div className="space-y-6">
          <CommitActivityChart
            activity={activity}
            timeRange={timeRange}
            onRangeChange={setTimeRange}
            loading={loading}
          />

          <CommitHistoryList
            commits={commits}
            total={totalCommits}
            page={page}
            pageSize={pageSize}
            onPageChange={setPage}
            onSearchChange={setCommitSearch}
            onAuthorChange={setSelectedAuthor}
            onSelectCommit={handleInspectCommit}
            authors={authorNames}
            selectedAuthor={selectedAuthor}
            searchQuery={commitSearch}
            loading={loading}
          />
        </div>
      )}

      {/* Tab 2: Contributors */}
      {activeTab === 'contributors' && (
        <ContributorLeaderboard
          contributors={contributors}
          onSelectContributor={handleSelectContributor}
          selectedContributor={selectedContributor}
          onCloseContributorDetail={() => setSelectedContributor(null)}
          onSelectCommit={handleInspectCommit}
          loading={loading}
        />
      )}

      {/* Tab 3: Hotspot Files */}
      {activeTab === 'hotspots' && (
        <FrequentlyChangedFiles
          files={frequentlyChangedFiles}
          repoId={selectedRepoId || 0}
          loading={loading}
        />
      )}

      {/* Commit Details Modal */}
      <CommitDetailsModal
        commit={commitDetail}
        isOpen={isCommitModalOpen}
        onClose={() => setIsCommitModalOpen(false)}
        loading={loadingCommitDetail}
        onNavigateToFile={handleNavigateToFile}
      />
    </div>
  );
};