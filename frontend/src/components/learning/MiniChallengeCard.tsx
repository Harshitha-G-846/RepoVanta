import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Trophy,
  Award,
  Sparkles,
  CheckCircle2,
  XCircle,
  Lightbulb,
  Send,
  RotateCcw,
  ShieldCheck,
  Check,
  Terminal,
  ExternalLink,
} from 'lucide-react';
import { MiniChallengeItem, ChallengeSubmitResult } from '../../types';
import { api } from '../../services/api';

interface MiniChallengeCardProps {
  pathId: number;
  lessonId: number;
  challenge: MiniChallengeItem;
  isCompleted: boolean;
  onChallengeSuccess?: (result: ChallengeSubmitResult) => void;
}

export const MiniChallengeCard: React.FC<MiniChallengeCardProps> = ({
  pathId,
  lessonId,
  challenge,
  isCompleted,
  onChallengeSuccess,
}) => {
  const navigate = useNavigate();
  const [solution, setSolution] = useState<string>(challenge.starter_code || '');
  const [showHints, setShowHints] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [result, setResult] = useState<ChallengeSubmitResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async () => {
    if (!solution.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await api.submitLessonChallenge(pathId, lessonId, {
        solution: solution.trim(),
      });
      setResult(res);
      if (res.passed && onChallengeSuccess) {
        onChallengeSuccess(res);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit challenge. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setSolution(challenge.starter_code || '');
    setResult(null);
    setErrorMsg(null);
  };

  return (
    <div className="rounded-2xl border-2 border-rv-gold/40 dark:border-amber-500/30 bg-gradient-to-b from-amber-50/20 via-white to-white dark:from-amber-950/10 dark:via-stone-900/80 dark:to-stone-900/80 shadow-md overflow-hidden">
      {/* Header */}
      <div className="p-5 border-b border-rv-gold/20 dark:border-stone-800 bg-amber-500/10 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-rv-gold dark:bg-amber-500 text-white shadow-xs">
            <Trophy className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400">
                Section F • Milestone Mini-Challenge
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-200 text-amber-900 dark:bg-amber-900/60 dark:text-amber-200">
                <Sparkles className="w-3 h-3" />
                Capstone
              </span>
            </div>
            <h3 className="text-base font-bold text-rv-brown dark:text-rv-darkText mt-0.5">
              {challenge.title}
            </h3>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() =>
              navigate(
                `/workspace/python?mode=learning&pathId=${pathId}&lessonId=${lessonId}&type=mini_challenge`
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1E1E1E] hover:bg-[#2D2D2D] text-[#4FC1FF] border border-[#333333] transition-colors"
            title="Solve this mini-challenge in the interactive Python Workspace"
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Open in Python Workspace</span>
            <ExternalLink className="w-3 h-3" />
          </button>

          {isCompleted && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Challenge Completed
            </span>
          )}
        </div>
      </div>

      <div className="p-6 space-y-5">
        {/* Scenario Description */}
        <div className="p-4 rounded-xl bg-white/80 dark:bg-stone-900/80 border border-amber-200/80 dark:border-stone-800 space-y-1.5">
          <span className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" />
            Engineering Scenario
          </span>
          <p className="text-sm text-stone-800 dark:text-stone-200 leading-relaxed">
            {challenge.scenario}
          </p>
        </div>

        {/* Instructions */}
        <div className="space-y-1.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            Challenge Mission
          </h4>
          <p className="text-sm text-stone-800 dark:text-stone-200 leading-relaxed">
            {challenge.instructions}
          </p>
        </div>

        {/* Evaluation Criteria Checklist */}
        {challenge.evaluation_criteria && challenge.evaluation_criteria.length > 0 && (
          <div className="space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Evaluation Criteria
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {challenge.evaluation_criteria.map((crit, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-900/40 text-xs flex items-start gap-2.5"
                >
                  <Award className="w-4 h-4 text-rv-gold dark:text-amber-400 shrink-0 mt-0.5" />
                  <span className="text-stone-700 dark:text-stone-300 leading-normal">{crit}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Interactive Solution Area */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
            <span className="font-bold uppercase tracking-wider">Your Implementation</span>
            <span className="text-[11px] font-mono">Defensive & Modular</span>
          </div>
          <div className="rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-950 overflow-hidden shadow-inner">
            <div className="px-3 py-1.5 bg-stone-900/90 border-b border-stone-800 flex items-center justify-between text-[11px] font-mono text-stone-400">
              <span>challenge_solution.py</span>
              <span>Python 3.x</span>
            </div>
            <textarea
              value={solution}
              onChange={(e) => setSolution(e.target.value)}
              rows={Math.max(7, (solution.split('\n').length || 7) + 1)}
              spellCheck={false}
              className="w-full p-4 font-mono text-xs text-stone-100 bg-transparent focus:outline-none resize-y leading-relaxed"
              placeholder="# Write your implementation here..."
            />
          </div>
        </div>

        {/* Hints Drawer */}
        {challenge.hints && challenge.hints.length > 0 && (
          <div>
            <button
              onClick={() => setShowHints(!showHints)}
              className="flex items-center gap-1.5 text-xs font-semibold text-rv-gold dark:text-amber-400 hover:underline"
            >
              <Lightbulb className="w-3.5 h-3.5" />
              <span>{showHints ? 'Hide Hints' : 'Unlock challenge hints'}</span>
            </button>
            {showHints && (
              <div className="mt-2.5 p-3.5 rounded-xl bg-amber-50/90 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-900/50 space-y-1.5 text-xs text-amber-900 dark:text-amber-200">
                <span className="font-bold block">Challenge Guidance:</span>
                <ul className="list-disc list-inside space-y-1 pl-1">
                  {challenge.hints.map((hint, hIdx) => (
                    <li key={hIdx}>{hint}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Feedback Alert */}
        {result && (
          <div
            className={`p-4 rounded-xl border ${
              result.passed
                ? 'bg-emerald-50 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/25 border-rose-300 dark:border-rose-800 text-rose-900 dark:text-rose-200'
            } space-y-2`}
          >
            <div className="flex items-center gap-2 font-bold text-sm">
              {result.passed ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Challenge Complete!</span>
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                  <span>Needs Refinement</span>
                </>
              )}
            </div>
            <p className="text-xs leading-relaxed">{result.feedback}</p>

            {result.details && result.details.length > 0 && (
              <div className="pt-2 border-t border-black/10 dark:border-white/10 space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider block">
                  Criteria Verification Breakdown:
                </span>
                <div className="space-y-1">
                  {result.details.map((d, dIdx) => (
                    <div key={dIdx} className="flex items-center gap-2 text-xs">
                      {d.passed ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                      )}
                      <span className={d.passed ? 'text-emerald-800 dark:text-emerald-300' : 'text-rose-800 dark:text-rose-300'}>
                        {d.criteria}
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

        {/* Buttons */}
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
            disabled={submitting || !solution.trim()}
            className="flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold text-white bg-rv-gold hover:bg-amber-600 disabled:opacity-50 disabled:cursor-not-allowed shadow-md transition-all"
          >
            {submitting ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                <span>Verifying Solution...</span>
              </>
            ) : (
              <>
                <Send className="w-3.5 h-3.5" />
                <span>Submit Challenge</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
