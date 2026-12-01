import React, { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Lightbulb,
  Play,
  RotateCcw,
  Send,
  XCircle,
} from 'lucide-react';
import type { WorkspaceExerciseEvaluateResult, WorkspaceExerciseLaunch } from '../../types';
import { getWorkspaceThemeTokens, type WorkspaceThemeMode } from './workspaceTheme';

interface IdeLearningDrawerProps {
  exercise: WorkspaceExerciseLaunch;
  evaluation: WorkspaceExerciseEvaluateResult | null;
  prediction: string;
  onChangePrediction: (val: string) => void;
  isRunning: boolean;
  isEvaluating: boolean;
  onRunCode: () => void;
  onSubmitSolution: () => void;
  onResetStarter: () => void;
  onBackToLesson: () => void;
  onSwitchToIndependent: () => void;
  theme: WorkspaceThemeMode;
}

export const IdeLearningDrawer: React.FC<IdeLearningDrawerProps> = ({
  exercise,
  evaluation,
  prediction,
  onChangePrediction,
  isRunning,
  isEvaluating,
  onRunCode,
  onSubmitSolution,
  onResetStarter,
  onBackToLesson,
  onSwitchToIndependent,
  theme,
}) => {
  const t = getWorkspaceThemeTokens(theme);
  const [showHints, setShowHints] = useState(false);

  const isPredictionExercise = exercise.activity_kind === 'output_prediction';

  return (
    <aside
      style={{
        backgroundColor: t.sidebarBg,
        borderColor: t.border,
        color: t.primaryText,
      }}
      className="w-80 xl:w-96 shrink-0 border-l flex flex-col overflow-hidden transition-colors"
    >
      {/* Header */}
      <div style={{ borderColor: t.border }} className="px-3.5 py-2.5 border-b space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span
            style={{
              color: t.symbolAccent,
              borderColor: t.accent,
              backgroundColor: theme === 'light' ? 'rgba(0, 122, 204, 0.08)' : 'rgba(0, 122, 204, 0.2)',
            }}
            className="px-2 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wider border"
          >
            Learning Mode · {exercise.activity_kind.replace(/_/g, ' ')}
          </span>
          {exercise.is_completed || evaluation?.passed ? (
            <span
              style={{ color: t.success }}
              className="inline-flex items-center gap-1 text-[11px] font-medium"
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Completed
            </span>
          ) : null}
        </div>
        <div style={{ color: t.secondaryText }} className="text-[11px] truncate">
          {exercise.repository_name}
          {exercise.level_number ? ` · Level ${exercise.level_number}` : ''} · {exercise.lesson_title}
        </div>
        <h2 style={{ color: t.headingText }} className="text-sm font-semibold leading-snug">
          {exercise.title}
        </h2>
      </div>

      {/* Scrollable instructions & tests */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
        <div className="space-y-1.5">
          <div style={{ color: t.secondaryText }} className="text-[11px] font-semibold uppercase tracking-wider">
            Instructions
          </div>
          <p className="whitespace-pre-wrap leading-relaxed">{exercise.instructions}</p>
        </div>

        {exercise.scenario && (
          <div
            style={{ backgroundColor: t.editorBg, borderColor: t.border }}
            className="border rounded p-2.5 space-y-1"
          >
            <div style={{ color: t.secondaryText }} className="text-[11px] font-semibold">
              Scenario
            </div>
            <p className="leading-relaxed">{exercise.scenario}</p>
          </div>
        )}

        {exercise.expected_behavior && (
          <div
            style={{ backgroundColor: t.editorBg, borderColor: t.border }}
            className="border rounded p-2.5 space-y-1"
          >
            <div style={{ color: t.secondaryText }} className="text-[11px] font-semibold">
              Expected Output / Behavior
            </div>
            <p className="font-mono text-[11px] whitespace-pre-wrap">{exercise.expected_behavior}</p>
          </div>
        )}

        {isPredictionExercise && (
          <div
            style={{ backgroundColor: t.editorBg, borderColor: t.accent }}
            className="border rounded p-2.5 space-y-2"
          >
            <label style={{ color: t.symbolAccent }} className="block text-[11px] font-semibold">
              Predict the Output Before Running
            </label>
            <textarea
              rows={3}
              value={prediction}
              onChange={(e) => onChangePrediction(e.target.value)}
              placeholder="Write what you expect this program to print..."
              style={{
                backgroundColor: t.inputBg,
                borderColor: t.border,
                color: t.primaryText,
              }}
              className="w-full border rounded p-2 text-xs font-mono outline-none"
            />
          </div>
        )}

        {exercise.hints.length > 0 && (
          <div style={{ backgroundColor: t.editorBg, borderColor: t.border }} className="border rounded">
            <button
              type="button"
              onClick={() => setShowHints((prev) => !prev)}
              style={{ color: t.warning }}
              className="w-full px-2.5 py-2 flex items-center justify-between text-left text-[11px] font-semibold"
            >
              <span className="inline-flex items-center gap-1.5">
                <Lightbulb className="w-3.5 h-3.5" /> Hints ({exercise.hints.length})
              </span>
              {showHints ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
            </button>
            {showHints && (
              <ul className="px-3 pb-2.5 space-y-1.5 list-disc list-inside text-[11px]">
                {exercise.hints.map((h, i) => (
                  <li key={i}>{h}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {exercise.visible_test_cases.length > 0 && (
          <div className="space-y-1.5">
            <div style={{ color: t.secondaryText }} className="text-[11px] font-semibold uppercase tracking-wider">
              Visible Checks
            </div>
            <div className="space-y-1.5">
              {exercise.visible_test_cases.map((tc, i) => (
                <div
                  key={i}
                  style={{ backgroundColor: t.editorBg, borderColor: t.border }}
                  className="border rounded p-2 text-[11px] font-mono space-y-0.5"
                >
                  {tc.description && <div className="font-sans">{tc.description}</div>}
                  {tc.input !== undefined && (
                    <div style={{ color: t.secondaryText }}>input: {tc.input || '(none)'}</div>
                  )}
                  {(tc.expected || tc.expected_stdout) && (
                    <div style={{ color: t.success }}>
                      expected: {tc.expected ?? tc.expected_stdout}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Evaluation Feedback */}
        {evaluation && (
          <div
            style={{
              backgroundColor: evaluation.passed ? t.successSurface : t.errorSurface,
              borderColor: evaluation.passed ? t.success : t.error,
            }}
            className="rounded border p-3 space-y-2"
          >
            <div className="flex items-center justify-between">
              <span
                style={{ color: evaluation.passed ? t.success : t.error }}
                className="inline-flex items-center gap-1.5 font-semibold"
              >
                {evaluation.passed ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <XCircle className="w-4 h-4" />
                )}
                {evaluation.passed ? 'All Checks Passed' : 'Needs Fixes'}
              </span>
              <span className="text-[11px] font-mono">
                {evaluation.passed_tests}/{evaluation.total_tests} · {Math.round(evaluation.score)}%
              </span>
            </div>

            <p className="whitespace-pre-wrap leading-relaxed">{evaluation.feedback}</p>

            {evaluation.visible_results.length > 0 && (
              <div className="space-y-1 pt-1">
                {evaluation.visible_results.map((vr, idx) => (
                  <div key={idx} className="flex items-start gap-1.5 text-[11px]">
                    {vr.passed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: t.success }} />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: t.error }} />
                    )}
                    <span className="break-words">
                      {vr.description || `Check ${idx + 1}`}
                      {!vr.passed && vr.expected ? ` (expected: ${vr.expected})` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {evaluation.hidden_summary.total > 0 && (
              <div
                style={{ color: t.secondaryText, borderColor: t.border }}
                className="text-[11px] border-t pt-1.5"
              >
                Hidden tests: {evaluation.hidden_summary.passed}/{evaluation.hidden_summary.total} passed
              </div>
            )}

            <div style={{ color: t.symbolAccent }} className="text-[11px] font-medium">
              Learning Path Progress: {Math.round(evaluation.progress_percent)}%
            </div>
          </div>
        )}
      </div>

      {/* Sticky Action Bar */}
      <div
        style={{ backgroundColor: t.editorBg, borderColor: t.border }}
        className="p-3 border-t space-y-2"
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isRunning}
            onClick={onRunCode}
            style={{ backgroundColor: t.runButton }}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded hover:opacity-90 disabled:opacity-50 text-white text-xs font-medium"
          >
            <Play className="w-3.5 h-3.5" />
            {isRunning ? 'Running...' : 'Run Code'}
          </button>

          <button
            type="button"
            disabled={isEvaluating || (isPredictionExercise && !prediction.trim())}
            onClick={onSubmitSolution}
            style={{ backgroundColor: t.accent }}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded hover:opacity-90 disabled:opacity-50 text-white text-xs font-medium"
          >
            <Send className="w-3.5 h-3.5" />
            {isEvaluating ? 'Checking...' : 'Submit'}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px]">
          <button
            type="button"
            onClick={onResetStarter}
            style={{ color: t.secondaryText }}
            className="inline-flex items-center gap-1 hover:opacity-80"
          >
            <RotateCcw className="w-3 h-3" /> Reset Starter
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onSwitchToIndependent}
              style={{ color: t.secondaryText }}
              className="inline-flex items-center gap-1 hover:opacity-80"
            >
              <Code2 className="w-3 h-3" /> Workspace Mode
            </button>
            <button
              type="button"
              onClick={onBackToLesson}
              style={{ color: t.symbolAccent }}
              className="inline-flex items-center gap-1 hover:underline"
            >
              <ArrowLeft className="w-3 h-3" /> Back to Lesson
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
