import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Code,
  Terminal,
  Lightbulb,
  CheckCircle2,
  XCircle,
  Play,
  RotateCcw,
  Sparkles,
  HelpCircle,
  Bug,
  Cpu,
  ExternalLink,
} from 'lucide-react';
import { CodingExerciseItem, ExerciseSubmitResult } from '../../types';
import { api } from '../../services/api';

interface CodingExerciseCardProps {
  pathId: number;
  lessonId: number;
  exercise: CodingExerciseItem;
  isCompleted: boolean;
  onExerciseSuccess?: (result: ExerciseSubmitResult) => void;
}

export const CodingExerciseCard: React.FC<CodingExerciseCardProps> = ({
  pathId,
  lessonId,
  exercise,
  isCompleted,
  onExerciseSuccess,
}) => {
  const navigate = useNavigate();
  const [userCode, setUserCode] = useState<string>(exercise.starter_code || '');
  const [prediction, setPrediction] = useState<string>('');
  const [showHints, setShowHints] = useState<boolean>(false);
  const [showSolution, setShowSolution] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [result, setResult] = useState<ExerciseSubmitResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isOutputPrediction = exercise.type === 'output_prediction';

  const handleSubmit = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.submitLessonExercise(pathId, lessonId, {
        code: userCode,
        prediction: isOutputPrediction ? prediction : undefined,
      });
      setResult(res);
      if (res.passed && onExerciseSuccess) {
        onExerciseSuccess(res);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit exercise. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setUserCode(exercise.starter_code || '');
    setPrediction('');
    setResult(null);
    setErrorMsg(null);
  };

  const getTypeBadge = () => {
    switch (exercise.type) {
      case 'output_prediction':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-100 text-purple-800 dark:bg-purple-950/40 dark:text-purple-300 border border-purple-200 dark:border-purple-800">
            <Terminal className="w-3 h-3" />
            Output Prediction
          </span>
        );
      case 'bug_fixing':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
            <Bug className="w-3 h-3" />
            Bug Fixing
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
            <Cpu className="w-3 h-3" />
            Code Completion
          </span>
        );
    }
  };

  return (
    <div className="rounded-2xl border border-rv-beige dark:border-stone-800 bg-white dark:bg-stone-900/80 shadow-sm overflow-hidden space-y-0">
      {/* Exercise Header */}
      <div className="p-5 border-b border-rv-beige/70 dark:border-stone-800 bg-rv-beige/20 dark:bg-stone-900/90 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-rv-gold/15 dark:bg-amber-500/15 text-rv-gold dark:text-amber-400">
            <Code className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-rv-brown/70 dark:text-stone-400">
                Section D • Practical Exercise
              </span>
              {getTypeBadge()}
            </div>
            <h3 className="text-base font-bold text-rv-brown dark:text-rv-darkText mt-0.5">
              {exercise.title}
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              navigate(`/workspace/python?mode=learning&pathId=${pathId}&lessonId=${lessonId}&type=exercise`)
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1E1E1E] hover:bg-[#2D2D2D] text-[#4FC1FF] border border-[#333333] transition-colors"
            title="Open this exercise in the full Python IDE"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Open in Python Workspace</span>
            <ExternalLink className="w-3 h-3" />
          </button>

          {isCompleted && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Exercise Completed
            </span>
          )}
        </div>
      </div>

      <div className="p-5 space-y-4">
        {/* Problem Statement & Instructions */}
        <div className="space-y-1.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Instructions
          </h4>
          <p className="text-sm text-stone-800 dark:text-stone-200 leading-relaxed">
            {exercise.instructions}
          </p>
        </div>

        {/* Expected Behavior */}
        {exercise.expected_behavior && (
          <div className="p-3 rounded-xl bg-rv-beige/30 dark:bg-stone-800/40 border border-rv-beige/60 dark:border-stone-800 text-xs text-rv-brown dark:text-stone-300">
            <span className="font-bold text-rv-gold dark:text-amber-400 mr-1.5">Expected Behavior:</span>
            {exercise.expected_behavior}
          </div>
        )}

        {/* Interactive Workspace */}
        {isOutputPrediction ? (
          <div className="space-y-2">
            <label className="block text-xs font-bold text-stone-700 dark:text-stone-300 uppercase tracking-wider">
              Predicted Program Output
            </label>
            <div className="relative">
              <input
                type="text"
                value={prediction}
                onChange={(e) => setPrediction(e.target.value)}
                placeholder="Type the exact expected output string..."
                className="w-full px-4 py-2.5 font-mono text-sm rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-rv-gold dark:focus:ring-amber-500"
              />
            </div>
            {exercise.starter_code && (
              <div className="mt-2 rounded-xl bg-stone-950 p-3 font-mono text-xs text-stone-300 border border-stone-800">
                <div className="text-[10px] uppercase font-bold text-stone-500 mb-1">Code Context</div>
                <pre className="overflow-x-auto">{exercise.starter_code}</pre>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
              <span className="font-bold uppercase tracking-wider">Code Editor (Python)</span>
              <span className="text-[11px] font-mono">AST-Verified Static Validation</span>
            </div>
            <div className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-950 overflow-hidden shadow-inner">
              <div className="px-3 py-1.5 bg-stone-900/90 border-b border-stone-800 flex items-center justify-between text-[11px] font-mono text-stone-400">
                <span>solution.py</span>
                <span>Python 3.x</span>
              </div>
              <textarea
                value={userCode}
                onChange={(e) => setUserCode(e.target.value)}
                rows={Math.max(6, (userCode.split('\n').length || 6) + 1)}
                spellCheck={false}
                className="w-full p-4 font-mono text-xs text-stone-100 bg-transparent focus:outline-none resize-y leading-relaxed"
                placeholder="# Write your solution here..."
              />
            </div>
          </div>
        )}

        {/* Test Cases Checklist */}
        {exercise.test_cases && exercise.test_cases.length > 0 && (
          <div className="space-y-2 pt-1">
            <span className="text-xs font-bold text-stone-600 dark:text-stone-400 uppercase tracking-wider">
              Verification Test Cases
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {exercise.test_cases.map((tc, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-900/50 text-xs flex items-center justify-between"
                >
                  <span className="font-medium text-stone-700 dark:text-stone-300">
                    {tc.name || `Test Case ${idx + 1}`}
                  </span>
                  {tc.expected_token && (
                    <code className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-stone-200/60 dark:bg-stone-800 text-stone-600 dark:text-stone-400">
                      {tc.expected_token}
                    </code>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Hints and Solution Actions */}
        <div className="flex flex-wrap items-center gap-4 pt-1">
          {exercise.hints && exercise.hints.length > 0 && (
            <button
              onClick={() => setShowHints(!showHints)}
              className="flex items-center gap-1.5 text-xs font-semibold text-rv-gold dark:text-amber-400 hover:underline"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>{showHints ? 'Hide Hints' : 'Need a hint? Click here'}</span>
            </button>
          )}

          {exercise.solution && (
            <button
              onClick={() => setShowSolution(!showSolution)}
              className="flex items-center gap-1.5 text-xs font-semibold text-stone-600 dark:text-stone-300 hover:underline"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>{showSolution ? 'Hide Solution' : 'Show Solution'}</span>
            </button>
          )}
        </div>

        {showHints && exercise.hints && exercise.hints.length > 0 && (
          <div className="p-3.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/50 space-y-1.5 text-xs text-amber-900 dark:text-amber-200">
            <span className="font-bold block">Exercise Hints:</span>
            <ul className="list-disc list-inside space-y-1 pl-1">
              {exercise.hints.map((hint, hIdx) => (
                <li key={hIdx}>{hint}</li>
              ))}
            </ul>
          </div>
        )}

        {showSolution && exercise.solution && (
          <div className="p-4 rounded-xl bg-stone-900 border border-stone-800 space-y-2 text-xs">
            <div className="flex items-center justify-between text-stone-300 font-bold">
              <span className="flex items-center gap-1.5 text-amber-400">
                <Sparkles className="w-3.5 h-3.5" />
                Verified Reference Solution
              </span>
              <span className="text-[10px] text-stone-500 font-normal">Review and try to implement yourself</span>
            </div>
            <pre className="p-3 rounded-lg bg-stone-950 text-emerald-400 font-mono text-xs overflow-x-auto leading-relaxed">
              {exercise.solution}
            </pre>
            {exercise.explanation && (
              <p className="text-stone-400 text-xs leading-relaxed italic">
                {exercise.explanation}
              </p>
            )}
          </div>
        )}

        {/* Submission Feedback & Test Results */}
        {result && (
          <div
            className={`p-4 rounded-xl border ${
              result.passed
                ? 'bg-emerald-50 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/25 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
            } space-y-2`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                {result.passed ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Exercise Passed! ({result.score}%)</span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    <span>Check Failed ({result.score}%)</span>
                  </>
                )}
              </div>
            </div>

            <p className="text-xs leading-relaxed">{result.feedback}</p>

            {result.details && result.details.length > 0 && (
              <div className="pt-2 border-t border-black/10 dark:border-white/10 space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider block">
                  Detailed Check Assertions:
                </span>
                <div className="space-y-1">
                  {result.details.map((d, dIdx) => (
                    <div key={dIdx} className="flex items-center gap-2 text-xs">
                      {d.passed ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                      )}
                      <span className={d.passed ? 'text-emerald-800 dark:text-emerald-300' : 'text-rose-800 dark:text-rose-300'}>
                        {d.assertion}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex items-center justify-between pt-2">
          <button
            onClick={handleReset}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-stone-300 dark:border-stone-700 text-xs text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset</span>
          </button>

          <button
            onClick={handleSubmit}
            disabled={submitting || (isOutputPrediction && !prediction.trim()) || (!isOutputPrediction && !userCode.trim())}
            className="flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold text-white bg-rv-gold hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm transition-all"
          >
            {submitting ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Evaluating...</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>Check Solution</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
