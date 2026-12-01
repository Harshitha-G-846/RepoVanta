import React from 'react';
import { FrequentlyChangedFile } from '../../types';
import {
  Flame,
  FileCode,
  GitCommit,
  Plus,
  Minus,
  ExternalLink,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface FrequentlyChangedFilesProps {
  files: FrequentlyChangedFile[];
  repoId: number;
  loading?: boolean;
}

export const FrequentlyChangedFiles: React.FC<FrequentlyChangedFilesProps> = ({
  files,
  repoId,
  loading = false,
}) => {
  const navigate = useNavigate();

  const handleOpenFile = (filePath: string) => {
    navigate(`/explorer/${repoId}?file=${encodeURIComponent(filePath)}`);
  };

  return (
    <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5 shadow-sm space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="p-1.5 bg-rose-500/10 text-rose-600 dark:text-rose-400 rounded-lg">
            <Flame className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-semibold text-stone-900 dark:text-stone-100">
              Frequently Changed Files (Hotspots)
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Files with the highest commit frequency often reflect core logic or high-churn areas.
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center text-sm text-stone-500">
          <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-amber-600 mb-2" />
          <span>Analyzing file modification hotspots...</span>
        </div>
      ) : files.length === 0 ? (
        <div className="py-10 text-center text-stone-400 text-sm">
          No file change history available.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-stone-200 dark:border-stone-800 text-stone-400 uppercase tracking-wider text-[11px]">
                <th className="py-2.5 px-3 font-semibold">Rank</th>
                <th className="py-2.5 px-3 font-semibold">File Path</th>
                <th className="py-2.5 px-3 font-semibold text-center">Commits</th>
                <th className="py-2.5 px-3 font-semibold">Code Churn</th>
                <th className="py-2.5 px-3 font-semibold">Last Modified</th>
                <th className="py-2.5 px-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800/80">
              {files.map((file, index) => {
                const rank = index + 1;

                return (
                  <tr
                    key={file.file_path}
                    className="hover:bg-stone-50/60 dark:hover:bg-stone-800/40 transition-colors"
                  >
                    <td className="py-2.5 px-3 font-mono font-bold text-stone-500 dark:text-stone-400">
                      {rank <= 3 ? (
                        <span className="text-amber-600 dark:text-amber-400">#{rank}</span>
                      ) : (
                        `#${rank}`
                      )}
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2 max-w-md">
                        <FileCode className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                        <span
                          className="font-mono text-stone-800 dark:text-stone-200 truncate"
                          title={file.file_path}
                        >
                          {file.file_path}
                        </span>
                        {!file.exists_in_repo && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/10 text-rose-600 dark:text-rose-400 shrink-0 font-medium">
                            Deleted
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-center">
                      <span className="inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400">
                        <GitCommit className="w-3 h-3" />
                        {file.commit_count}
                      </span>
                    </td>

                    <td className="py-2.5 px-3 font-mono">
                      <div className="flex items-center gap-2">
                        <span className="text-emerald-600 dark:text-emerald-400 flex items-center">
                          <Plus className="w-3 h-3" />
                          {file.insertions.toLocaleString()}
                        </span>
                        <span className="text-rose-600 dark:text-rose-400 flex items-center">
                          <Minus className="w-3 h-3" />
                          {file.deletions.toLocaleString()}
                        </span>
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-stone-500 dark:text-stone-400">
                      {file.last_modified ? (
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(file.last_modified).toLocaleDateString()}
                        </span>
                      ) : (
                        '-'
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right">
                      {file.exists_in_repo ? (
                        <button
                          onClick={() => handleOpenFile(file.file_path)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 font-medium transition-colors"
                        >
                          <span>Explore</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      ) : (
                        <span
                          className="text-stone-400 text-[11px] italic"
                          title="This file was deleted in recent commits"
                        >
                          Not in tree
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};