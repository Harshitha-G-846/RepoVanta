import React, { useState } from 'react';
import { CommitDetailResponse } from '../../types';
import {
  X,
  GitCommit,
  User,
  Clock,
  Copy,
  Check,
  FileCode,
  Plus,
  Minus,
  FileDiff,
  FolderOpen,
  ArrowRight,
} from 'lucide-react';

interface CommitDetailsModalProps {
  commit: CommitDetailResponse | null;
  isOpen: boolean;
  onClose: () => void;
  loading?: boolean;
  onNavigateToFile?: (filePath: string) => void;
}

export const CommitDetailsModal: React.FC<CommitDetailsModalProps> = ({
  commit,
  isOpen,
  onClose,
  loading = false,
  onNavigateToFile,
}) => {
  const [copiedHash, setCopiedHash] = useState(false);
  const [activeTab, setActiveTab] = useState<'files' | 'diff'>('files');

  if (!isOpen) return null;

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

  const getChangeTypeColor = (type: string) => {
    switch (type.toLowerCase()) {
      case 'added':
        return 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 border-emerald-500/20';
      case 'modified':
        return 'text-amber-700 dark:text-amber-400 bg-amber-500/10 border-amber-500/20';
      case 'deleted':
        return 'text-rose-700 dark:text-rose-400 bg-rose-500/10 border-rose-500/20';
      case 'renamed':
        return 'text-indigo-700 dark:text-indigo-400 bg-indigo-500/10 border-indigo-500/20';
      default:
        return 'text-stone-700 dark:text-stone-300 bg-stone-500/10 border-stone-500/20';
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150">
      <div
        className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-950/40">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg">
              <GitCommit className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-stone-900 dark:text-stone-100 text-base truncate">
                  Commit Details
                </h3>
                {commit && (
                  <span className="font-mono text-xs px-2 py-0.5 rounded bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300">
                    {commit.short_hash || commit.commit_hash.slice(0, 7)}
                  </span>
                )}
              </div>
              {commit && (
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-xs font-mono text-stone-400 dark:text-stone-500 truncate max-w-xs sm:max-w-md">
                    {commit.commit_hash}
                  </span>
                  <button
                    onClick={() => copyToClipboard(commit.commit_hash)}
                    className="p-1 hover:text-stone-900 dark:hover:text-stone-100 text-stone-400 transition-colors"
                    title="Copy full hash"
                  >
                    {copiedHash ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        {loading || !commit ? (
          <div className="py-20 flex flex-col items-center justify-center text-sm text-stone-500 dark:text-stone-400">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-600 mb-3" />
            <span>Loading commit metadata and changes...</span>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* Commit Message Box */}
            <div className="p-4 bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 rounded-lg">
              <p className="text-stone-900 dark:text-stone-100 font-medium whitespace-pre-wrap text-sm leading-relaxed">
                {commit.message}
              </p>
            </div>

            {/* Author & Timestamp Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-stone-50/50 dark:bg-stone-800/20 rounded-lg border border-stone-100 dark:border-stone-800/60 text-xs text-stone-600 dark:text-stone-400">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-stone-400 shrink-0" />
                <span className="truncate">
                  <strong className="text-stone-800 dark:text-stone-200">{commit.author_name}</strong>
                  {commit.author_email && ` <${commit.author_email}>`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-stone-400 shrink-0" />
                <span>{new Date(commit.commit_date).toLocaleString()}</span>
              </div>
            </div>

            {/* Stats Overview Pill Strip */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="px-2.5 py-1 text-xs rounded-md bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 font-medium">
                {commit.changed_files_count} files changed
              </span>
              <span className="px-2.5 py-1 text-xs rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-mono font-medium">
                +{commit.insertions.toLocaleString()} additions
              </span>
              <span className="px-2.5 py-1 text-xs rounded-md bg-rose-500/10 text-rose-700 dark:text-rose-400 font-mono font-medium">
                -{commit.deletions.toLocaleString()} deletions
              </span>

              {/* By type counts */}
              {Object.entries(commit.counts_by_type || {}).map(([type, count]) => (
                <span
                  key={type}
                  className={`px-2 py-0.5 text-xs rounded capitalize border ${getChangeTypeColor(type)}`}
                >
                  {count} {type}
                </span>
              ))}
            </div>

            {/* View Switcher Tabs */}
            <div className="border-b border-stone-200 dark:border-stone-800 flex gap-4">
              <button
                onClick={() => setActiveTab('files')}
                className={`pb-2.5 text-sm font-semibold flex items-center gap-1.5 transition-colors border-b-2 -mb-px ${
                  activeTab === 'files'
                    ? 'border-amber-600 text-amber-600 dark:text-amber-400'
                    : 'border-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
                }`}
              >
                <FileCode className="w-4 h-4" />
                Changed Files ({commit.files?.length || 0})
              </button>
              <button
                onClick={() => setActiveTab('diff')}
                className={`pb-2.5 text-sm font-semibold flex items-center gap-1.5 transition-colors border-b-2 -mb-px ${
                  activeTab === 'diff'
                    ? 'border-amber-600 text-amber-600 dark:text-amber-400'
                    : 'border-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
                }`}
              >
                <FileDiff className="w-4 h-4" />
                Diff Preview
              </button>
            </div>

            {/* Tab 1: Changed Files List */}
            {activeTab === 'files' && (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {commit.files && commit.files.length > 0 ? (
                  commit.files.map((file, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-950/50 hover:bg-stone-50 dark:hover:bg-stone-900 text-xs transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider border ${getChangeTypeColor(
                            file.change_type
                          )}`}
                        >
                          {file.change_type}
                        </span>
                        <span className="font-mono text-stone-800 dark:text-stone-200 truncate" title={file.file_path}>
                          {file.file_path}
                        </span>
                        {file.old_path && (
                          <span className="text-stone-400 flex items-center gap-1 text-[11px]">
                            <ArrowRight className="w-3 h-3" /> from {file.old_path}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="font-mono text-[11px] flex items-center gap-1.5">
                          {file.insertions > 0 && (
                            <span className="text-emerald-600 dark:text-emerald-400">+{file.insertions}</span>
                          )}
                          {file.deletions > 0 && (
                            <span className="text-rose-600 dark:text-rose-400">-{file.deletions}</span>
                          )}
                        </div>

                        {onNavigateToFile && file.change_type !== 'deleted' && (
                          <button
                            onClick={() => onNavigateToFile(file.file_path)}
                            className="p-1 hover:text-amber-600 dark:hover:text-amber-400 text-stone-400 transition-colors"
                            title="Open in Code Explorer"
                          >
                            <FolderOpen className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <p className="text-xs text-stone-400 py-4 text-center">No individual file changes recorded.</p>
                )}
              </div>
            )}

            {/* Tab 2: Diff Preview */}
            {activeTab === 'diff' && (
              <div className="space-y-2">
                {commit.diff_preview ? (
                  <div className="bg-stone-950 text-stone-200 rounded-lg p-3 text-xs font-mono max-h-96 overflow-auto border border-stone-800">
                    {commit.diff_preview.split('\n').map((line, idx) => {
                      let lineClass = 'text-stone-300';
                      let bgClass = '';
                      if (line.startsWith('+') && !line.startsWith('+++')) {
                        lineClass = 'text-emerald-400';
                        bgClass = 'bg-emerald-950/40';
                      } else if (line.startsWith('-') && !line.startsWith('---')) {
                        lineClass = 'text-rose-400';
                        bgClass = 'bg-rose-950/40';
                      } else if (line.startsWith('@@')) {
                        lineClass = 'text-cyan-400 font-semibold';
                        bgClass = 'bg-cyan-950/20';
                      } else if (line.startsWith('diff --git') || line.startsWith('index ')) {
                        lineClass = 'text-stone-400 font-bold';
                      }

                      return (
                        <div key={idx} className={`px-1.5 py-0.5 rounded-xs leading-tight ${lineClass} ${bgClass}`}>
                          {line || ' '}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-stone-400 py-6 text-center">Diff preview not available for this commit.</p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="p-3 bg-stone-50 dark:bg-stone-950 border-t border-stone-200 dark:border-stone-800 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-300 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};