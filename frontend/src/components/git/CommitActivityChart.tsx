import React, { useState } from 'react';
import { CommitActivityPoint } from '../../types';
import { Calendar, GitCommit, TrendingUp, Plus, Minus } from 'lucide-react';

interface CommitActivityChartProps {
  activity: CommitActivityPoint[];
  timeRange: string;
  onRangeChange: (range: string) => void;
  loading?: boolean;
}

export const CommitActivityChart: React.FC<CommitActivityChartProps> = ({
  activity,
  timeRange,
  onRangeChange,
  loading = false,
}) => {
  const [hoveredPoint, setHoveredPoint] = useState<CommitActivityPoint | null>(null);
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null);

  const ranges = [
    { label: 'Last 7 Days', value: '7d' },
    { label: 'Last 30 Days', value: '30d' },
    { label: 'Last 90 Days', value: '90d' },
    { label: 'All History', value: 'all' },
  ];

  const maxCommits = Math.max(...activity.map((p) => p.commits), 1);
  const totalCommitsInRange = activity.reduce((sum, p) => sum + p.commits, 0);
  const totalAdditions = activity.reduce((sum, p) => sum + p.insertions, 0);
  const totalDeletions = activity.reduce((sum, p) => sum + p.deletions, 0);

  // Chart dimensions
  const chartHeight = 160;
  const paddingBottom = 24;
  const paddingTop = 16;
  const availableHeight = chartHeight - paddingTop - paddingBottom;

  return (
    <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-xl p-5 shadow-sm">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg">
              <TrendingUp className="w-4 h-4" />
            </div>
            <h3 className="font-semibold text-stone-900 dark:text-stone-100">Commit Activity</h3>
            <span className="text-xs text-stone-500 dark:text-stone-400">
              ({totalCommitsInRange} {totalCommitsInRange === 1 ? 'commit' : 'commits'})
            </span>
          </div>
          <div className="flex items-center gap-4 mt-1 text-xs text-stone-500 dark:text-stone-400">
            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
              <Plus className="w-3 h-3" />
              {totalAdditions.toLocaleString()} lines
            </span>
            <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium">
              <Minus className="w-3 h-3" />
              {totalDeletions.toLocaleString()} lines
            </span>
          </div>
        </div>

        {/* Range Selector */}
        <div className="inline-flex rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950 p-1 self-start sm:self-auto">
          {ranges.map((r) => (
            <button
              key={r.value}
              onClick={() => onRangeChange(r.value)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                timeRange === r.value
                  ? 'bg-amber-600 text-white shadow-sm'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chart Canvas */}
      {loading ? (
        <div className="h-44 flex items-center justify-center text-sm text-stone-500 dark:text-stone-400">
          <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-amber-600 mr-2" />
          Loading activity trends...
        </div>
      ) : activity.length === 0 ? (
        <div className="h-44 flex flex-col items-center justify-center text-stone-400 dark:text-stone-600 text-center py-6">
          <GitCommit className="w-8 h-8 mb-2 opacity-50" />
          <p className="text-sm">No commit activity found for the selected time range.</p>
        </div>
      ) : (
        <div className="relative">
          {/* Tooltip */}
          {hoveredPoint && tooltipPos && (
            <div
              className="absolute z-20 pointer-events-none transform -translate-x-1/2 -translate-y-full mb-2 bg-stone-900/95 dark:bg-stone-800/95 text-white border border-stone-700 rounded-lg px-3 py-2 text-xs shadow-lg backdrop-blur-sm"
              style={{
                left: `${tooltipPos.x}px`,
                top: `${tooltipPos.y - 8}px`,
              }}
            >
              <div className="font-semibold text-stone-200 flex items-center gap-1.5 mb-1">
                <Calendar className="w-3 h-3 text-amber-400" />
                {new Date(hoveredPoint.date + 'T00:00:00').toLocaleDateString(undefined, {
                  weekday: 'short',
                  year: 'numeric',
                  month: 'short',
                  day: 'numeric',
                })}
              </div>
              <div className="flex items-center justify-between gap-4 text-stone-300">
                <span>Commits:</span>
                <span className="font-bold text-amber-400">{hoveredPoint.commits}</span>
              </div>
              <div className="flex items-center justify-between gap-4 text-emerald-400">
                <span>Additions:</span>
                <span>+{hoveredPoint.insertions.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between gap-4 text-rose-400">
                <span>Deletions:</span>
                <span>-{hoveredPoint.deletions.toLocaleString()}</span>
              </div>
            </div>
          )}

          {/* SVG Bar Chart */}
          <div className="w-full overflow-x-auto pb-1">
            <svg
              className="w-full"
              height={chartHeight}
              viewBox={`0 0 ${Math.max(activity.length * 36, 400)} ${chartHeight}`}
              preserveAspectRatio="none"
              style={{ minWidth: '100%' }}
            >
              {/* Grid guide lines */}
              <line
                x1="0"
                y1={paddingTop}
                x2="100%"
                y2={paddingTop}
                stroke="currentColor"
                strokeDasharray="3 3"
                className="text-stone-200 dark:text-stone-800"
              />
              <line
                x1="0"
                y1={paddingTop + availableHeight / 2}
                x2="100%"
                y2={paddingTop + availableHeight / 2}
                stroke="currentColor"
                strokeDasharray="3 3"
                className="text-stone-200 dark:text-stone-800"
              />
              <line
                x1="0"
                y1={chartHeight - paddingBottom}
                x2="100%"
                y2={chartHeight - paddingBottom}
                stroke="currentColor"
                className="text-stone-300 dark:text-stone-700"
              />

              {/* Bars */}
              {activity.map((point, index) => {
                const totalPoints = activity.length;
                const totalSvgWidth = Math.max(totalPoints * 36, 400);
                const step = totalSvgWidth / totalPoints;
                const barWidth = Math.max(Math.min(step * 0.65, 24), 6);
                const x = index * step + (step - barWidth) / 2;

                const barHeight = point.commits > 0
                  ? Math.max((point.commits / maxCommits) * availableHeight, 4)
                  : 2;
                const y = chartHeight - paddingBottom - barHeight;

                const isHovered = hoveredPoint?.date === point.date;

                return (
                  <g
                    key={point.date}
                    className="cursor-pointer transition-opacity"
                    onMouseEnter={(e) => {
                      setHoveredPoint(point);
                      const rect = (e.currentTarget.parentElement?.parentElement as HTMLElement)?.getBoundingClientRect();
                      const clientX = e.clientX - (rect?.left || 0);
                      setTooltipPos({ x: clientX, y: 30 });
                    }}
                    onMouseLeave={() => setHoveredPoint(null)}
                  >
                    {/* Background hit area for easy hovering */}
                    <rect
                      x={index * step}
                      y={0}
                      width={step}
                      height={chartHeight}
                      fill="transparent"
                    />

                    {/* Commit Bar */}
                    <rect
                      x={x}
                      y={y}
                      width={barWidth}
                      height={barHeight}
                      rx={3}
                      className={`transition-colors duration-150 ${
                        point.commits > 0
                          ? isHovered
                            ? 'fill-amber-500 dark:fill-amber-400'
                            : 'fill-amber-600/80 dark:fill-amber-500/80'
                          : 'fill-stone-200 dark:fill-stone-800'
                      }`}
                    />

                    {/* Date label at bottom for selected intervals */}
                    {(index === 0 ||
                      index === totalPoints - 1 ||
                      totalPoints <= 14 ||
                      index % Math.ceil(totalPoints / 7) === 0) && (
                      <text
                        x={x + barWidth / 2}
                        y={chartHeight - 6}
                        textAnchor="middle"
                        className="text-[10px] fill-stone-500 dark:fill-stone-400 select-none font-mono"
                      >
                        {point.date.slice(5)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}
    </div>
  );
};