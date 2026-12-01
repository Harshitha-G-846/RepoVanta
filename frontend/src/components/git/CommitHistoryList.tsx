import React, { useState } from 'react';
import { CommitListItem } from '../../types';
import {
  GitCommit,
  User,
  Clock,
  Search,
  Filter,
  FileText,
  Plus,
  Minus,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  ExternalLink,
} from 'lucide-react';

interface CommitHistoryListProps {
  commits: CommitListItem[];
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (newPage: number) => void;
  onSearchChange: (search: string) => void;
  onAuthorChange: (author: string) => void;
  onSelectCommit: (hash: string) => void;
  authors: string[];
  selectedAuthor?: string;
  searchQuery?: string;
  loading?: boolean;
}

export const CommitHistoryList: React.FC<CommitHistoryListProps> = ({
  commits,
  total,
  page,
  pageSize,
  onPageChange,
  onSearchChange,
  onAuthorChange,
  onSelectCommit,
  authors,
  selectedAuthor = '',
  searchQuery = '',
  loading = false,
}) => {
  const [expandedCommitId, setExpandedCommitId] = useState<number | null>(null);

  const totalPages = Math.ceil(total / pageSize) || 1;

  const toggleExpand = (id: number) => {
    setExpandedCommitId(expandedCommitId === id ? null : id);
  };

  const formatDate = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5 shadow-sm space-y-4">
      {/* Top Filter Bar */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search commits by message or hash..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-sm bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-lg text-stone-900 dark:text-stone-100 placeholder-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-stone-400" />
          <select
            value={selectedAuthor}
            onChange={(e) => onAuthorChange(e.target.value)}
            className="px-3 py-2 text-sm bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-lg text-stone-800 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
          >
            <option value="">All Authors ({authors.length})</option>
            {authors.map((author) => (
              <option key={author} value={author}>
                {author}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Commit List / Cards */}
      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center text-sm text-stone-500 dark:text-stone-400">
          <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-amber-600 mb-2" />
          <span>Loading commit history...</span>
        </div>
      ) : commits.length === 0 ? (
        <div className="py-12 flex flex-col items-center justify-center text-stone-400 dark:text-stone-600 text-center">
          <GitCommit className="w-10 h-10 mb-2 opacity-50" />
          <p className="text-sm font-medium">No commits match your filters.</p>
          <p className="text-xs mt-1">Try broadening your search term or selecting all authors.</p>
        </div>
      ) : (
        <div className="divide-y divide-stone-100 dark:divide-stone-800/80">
          {commits.map((commit) => {
            const messageLines = (commit.message || '').split('\n').filter(Boolean);
            const firstLine = messageLines[0] || 'No commit message';
            const hasMoreLines = messageLines.length > 1;
            const isExpanded = expandedCommitId === commit.id;

            return (
              <div
                key={commit.commit_hash}
                className="py-3.5 first:pt-0 last:pb-0 hover:bg-stone-50/60 dark:hover:bg-stone-800/40 rounded-lg px-2 -mx-2 transition-colors"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  {/* Left: Hash badge & Title */}
                  <div className="flex items-start gap-2.5 min-w-0 flex-1">
                    <button
                      onClick={() => onSelectCommit(commit.commit_hash)}
                      title="Inspect commit details"
                      className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs px-2 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20 font-medium transition-colors"
                    >
                      <GitCommit className="w-3.5 h-3.5" />
                      {commit.short_hash || commit.commit_hash.slice(0, 7)}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <button
                          onClick={() => onSelectCommit(commit.commit_hash)}
                          className="font-medium text-sm text-stone-900 dark:text-stone-100 hover:text-amber-600 dark:hover:text-amber-400 text-left truncate max-w-xl transition-colors"
                        >
                          {firstLine}
                        </button>
                        {hasMoreLines && (
                          <button
                            onClick={() => toggleExpand(commit.id)}
                            className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200"
                            title={isExpanded ? 'Collapse description' : 'Expand full description'}
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                      </div>

                      {/* Expandable description body */}
                      {isExpanded && hasMoreLines && (
                        <div className="mt-2 p-2.5 bg-stone-100 dark:bg-stone-950 rounded text-xs text-stone-700 dark:text-stone-300 font-mono whitespace-pre-wrap border border-stone-200 dark:border-stone-800">
                          {messageLines.slice(1).join('\n')}
                        </div>
                      )}

                      {/* Metadata row */}
                      <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-stone-500 dark:text-stone-400">
                        <span className="flex items-center gap-1 font-medium text-stone-700 dark:text-stone-300">
                          <User className="w-3 h-3 text-stone-400" />
                          {commit.author_name}
                        </span>
                        <span className="flex items-center gap-1 text-stone-400">
                          <Clock className="w-3 h-3" />
                          {formatDate(commit.commit_date)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: Metrics & Action */}
                  <div className="flex items-center gap-3 self-end sm:self-center shrink-0">
                    <span className="inline-flex items-center gap-1 text-xs text-stone-500 dark:text-stone-400" title="Files changed">
                      <FileText className="w-3 h-3" />
                      {commit.changed_files_count}
                    </span>

                    <div className="flex items-center gap-1.5 font-mono text-xs">
                      <span className="inline-flex items-center text-emerald-600 dark:text-emerald-400 font-medium">
                        <Plus className="w-3 h-3" />
                        {commit.insertions}
                      </span>
                      <span className="inline-flex items-center text-rose-600 dark:text-rose-400 font-medium">
                        <Minus className="w-3 h-3" />
                        {commit.deletions}
                      </span>
                    </div>

                    <button
                      onClick={() => onSelectCommit(commit.commit_hash)}
                      className="px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-400 bg-amber-500/10 hover:bg-amber-500/20 rounded-md transition-colors flex items-center gap-1"
                    >
                      <span>Details</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Controls */}
      <div className="flex items-center justify-between pt-3 border-t border-stone-200 dark:border-stone-800 text-xs text-stone-500 dark:text-stone-400">
        <div>
          Showing {Math.min(page * pageSize + 1, total)} to {Math.min((page + 1) * pageSize, total)} of{' '}
          <span className="font-semibold text-stone-800 dark:text-stone-200">{total}</span> commits
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={() => onPageChange(page - 1)}
            disabled={page === 0 || loading}
            className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-800 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2 font-medium text-stone-700 dark:text-stone-300">
            {page + 1} / {totalPages}
          </span>
          <button
            onClick={() => onPageChange(page + 1)}
            disabled={page >= totalPages - 1 || loading}
            className="p-1.5 rounded-lg border border-stone-200 dark:border-stone-800 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};