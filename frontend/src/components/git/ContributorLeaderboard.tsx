import React, { useState } from 'react';
import { ContributorStats, ContributorDetailResponse } from '../../types';
import {
  Award,
  User,
  GitCommit,
  Plus,
  Minus,
  Calendar,
  ChevronRight,
  X,
  Mail,
  History,
} from 'lucide-react';

interface ContributorLeaderboardProps {
  contributors: ContributorStats[];
  onSelectContributor: (authorName: string) => void;
  selectedContributor: ContributorDetailResponse | null;
  onCloseContributorDetail?: () => void;
  onSelectCommit?: (hash: string) => void;
  loading?: boolean;
}

export const ContributorLeaderboard: React.FC<ContributorLeaderboardProps> = ({
  contributors,
  onSelectContributor,
  selectedContributor,
  onCloseContributorDetail,
  onSelectCommit,
  loading = false,
}) => {
  const [activeAuthor, setActiveAuthor] = useState<string | null>(null);

  const getRankBadge = (rank: number) => {
    switch (rank) {
      case 1:
        return (
          <span className="w-6 h-6 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 font-bold text-xs flex items-center justify-center border border-amber-500/30">
            🥇
          </span>
        );
      case 2:
        return (
          <span className="w-6 h-6 rounded-full bg-stone-300/30 text-stone-600 dark:text-stone-300 font-bold text-xs flex items-center justify-center border border-stone-400/30">
            🥈
          </span>
        );
      case 3:
        return (
          <span className="w-6 h-6 rounded-full bg-amber-700/20 text-amber-800 dark:text-amber-600 font-bold text-xs flex items-center justify-center border border-amber-700/30">
            🥉
          </span>
        );
      default:
        return (
          <span className="w-6 h-6 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400 font-medium text-xs flex items-center justify-center">
            #{rank}
          </span>
        );
    }
  };

  const getInitials = (name: string) => {
    const parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const handleAuthorClick = (authorName: string) => {
    setActiveAuthor(authorName);
    onSelectContributor(authorName);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* Contributors List / Leaderboard (2 cols on large screen) */}
      <div className={`space-y-3 ${selectedContributor ? 'lg:col-span-2' : 'lg:col-span-3'}`}>
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <div className="p-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg">
                <Award className="w-4 h-4" />
              </div>
              <h3 className="font-semibold text-stone-900 dark:text-stone-100">
                Contributors ({contributors.length})
              </h3>
            </div>
            <span className="text-xs text-stone-400">Ranked by commits</span>
          </div>

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-sm text-stone-500">
              <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-amber-600 mb-2" />
              <span>Loading contributor leaderboard...</span>
            </div>
          ) : contributors.length === 0 ? (
            <div className="py-10 text-center text-stone-400 text-sm">
              No contributor data available.
            </div>
          ) : (
            <div className="space-y-2.5">
              {contributors.map((contrib, index) => {
                const rank = index + 1;
                const isSelected = activeAuthor === contrib.author_name;

                return (
                  <div
                    key={contrib.author_name}
                    onClick={() => handleAuthorClick(contrib.author_name)}
                    className={`p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isSelected
                        ? 'border-amber-500/60 bg-amber-50/50 dark:bg-amber-950/20 shadow-xs'
                        : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 hover:border-stone-300 dark:hover:border-stone-700 hover:bg-stone-50/50 dark:hover:bg-stone-800/40'
                    }`}
                  >
                    {/* Contributor identity */}
                    <div className="flex items-center gap-3 min-w-0">
                      {getRankBadge(rank)}

                      <div className="w-9 h-9 rounded-full bg-amber-600/10 text-amber-700 dark:text-amber-400 font-semibold text-xs flex items-center justify-center shrink-0 border border-amber-600/20">
                        {getInitials(contrib.author_name)}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-sm text-stone-900 dark:text-stone-100 truncate">
                            {contrib.author_name}
                          </h4>
                        </div>
                        {contrib.author_email && (
                          <p className="text-xs text-stone-400 truncate max-w-xs">{contrib.author_email}</p>
                        )}
                      </div>
                    </div>

                    {/* Stats & Actions */}
                    <div className="flex items-center gap-4 self-end sm:self-center shrink-0">
                      <div className="flex items-center gap-1.5 text-xs text-stone-700 dark:text-stone-300 font-medium">
                        <GitCommit className="w-3.5 h-3.5 text-amber-600" />
                        <span>{contrib.commit_count} commits</span>
                      </div>

                      <div className="flex items-center gap-2 text-xs font-mono">
                        <span className="text-emerald-600 dark:text-emerald-400 flex items-center">
                          <Plus className="w-3 h-3" />
                          {contrib.lines_added.toLocaleString()}
                        </span>
                        <span className="text-rose-600 dark:text-rose-400 flex items-center">
                          <Minus className="w-3 h-3" />
                          {contrib.lines_deleted.toLocaleString()}
                        </span>
                      </div>

                      <ChevronRight
                        className={`w-4 h-4 text-stone-400 transition-transform ${
                          isSelected ? 'transform rotate-90 text-amber-600' : ''
                        }`}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Selected Contributor Drawer / Detail Panel (1 col on large screen) */}
      {selectedContributor && (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5 shadow-sm space-y-4">
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-amber-600/10 text-amber-700 dark:text-amber-400 font-bold text-sm flex items-center justify-center border border-amber-600/20">
                {getInitials(selectedContributor.author_name)}
              </div>
              <div>
                <h4 className="font-bold text-stone-900 dark:text-stone-100 text-sm">
                  {selectedContributor.author_name}
                </h4>
                {selectedContributor.author_email && (
                  <p className="text-xs text-stone-400 flex items-center gap-1">
                    <Mail className="w-3 h-3" />
                    {selectedContributor.author_email}
                  </p>
                )}
              </div>
            </div>

            {onCloseContributorDetail && (
              <button
                onClick={onCloseContributorDetail}
                className="p-1 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Quick Metrics */}
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 bg-stone-50 dark:bg-stone-950 rounded-lg border border-stone-200 dark:border-stone-800">
              <span className="text-stone-400 block mb-0.5">Total Commits</span>
              <span className="font-bold text-stone-900 dark:text-stone-100 text-sm">
                {selectedContributor.commit_count}
              </span>
            </div>
            <div className="p-2.5 bg-stone-50 dark:bg-stone-950 rounded-lg border border-stone-200 dark:border-stone-800">
              <span className="text-stone-400 block mb-0.5">Code Churn</span>
              <span className="font-mono text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                +{selectedContributor.lines_added.toLocaleString()}
              </span>{' '}
              <span className="font-mono text-rose-600 dark:text-rose-400 text-xs">
                -{selectedContributor.lines_deleted.toLocaleString()}
              </span>
            </div>
          </div>

          {/* Timeline Info */}
          {(selectedContributor.first_contribution || selectedContributor.last_contribution) && (
            <div className="p-2.5 bg-stone-50/50 dark:bg-stone-800/30 rounded-lg text-xs text-stone-500 space-y-1">
              {selectedContributor.first_contribution && (
                <div className="flex items-center justify-between">
                  <span>First commit:</span>
                  <span className="font-medium text-stone-700 dark:text-stone-300">
                    {new Date(selectedContributor.first_contribution).toLocaleDateString()}
                  </span>
                </div>
              )}
              {selectedContributor.last_contribution && (
                <div className="flex items-center justify-between">
                  <span>Latest commit:</span>
                  <span className="font-medium text-stone-700 dark:text-stone-300">
                    {new Date(selectedContributor.last_contribution).toLocaleDateString()}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Recent Commits List */}
          <div>
            <div className="flex items-center gap-1.5 mb-2 text-xs font-semibold text-stone-800 dark:text-stone-200">
              <History className="w-3.5 h-3.5 text-amber-600" />
              <span>Recent Commits</span>
            </div>

            <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
              {selectedContributor.recent_commits && selectedContributor.recent_commits.length > 0 ? (
                selectedContributor.recent_commits.map((rc) => (
                  <div
                    key={rc.commit_hash}
                    onClick={() => onSelectCommit && onSelectCommit(rc.commit_hash)}
                    className="p-2 bg-stone-50 dark:bg-stone-950 rounded-lg border border-stone-200 dark:border-stone-800 text-xs hover:border-amber-500/50 cursor-pointer transition-colors"
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-700 dark:text-amber-400">
                        {rc.short_hash || rc.commit_hash.slice(0, 7)}
                      </span>
                      <span className="text-[10px] text-stone-400">
                        {new Date(rc.commit_date).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="font-medium text-stone-900 dark:text-stone-100 truncate" title={rc.message}>
                      {rc.message}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-stone-400 text-center py-3">No recent commits available.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};