import React, { useState, useEffect } from 'react';
import {
  X,
  CheckCircle2,
  XCircle,
  Award,
  AlertCircle,
  Sparkles,
  ArrowRight,
  RotateCcw,
} from 'lucide-react';
import { AssessmentInfo, AssessmentSubmitResult } from '../../types';

interface AssessmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  assessment: AssessmentInfo | null;
  targetLabel: string;
  onSubmitAnswers: (answers: Record<string, number>) => Promise<AssessmentSubmitResult>;
  onUnlockedNextLevel?: (unlockedLevelNum: number) => void;
}

export const AssessmentModal: React.FC<AssessmentModalProps> = ({
  isOpen,
  onClose,
  assessment,
  targetLabel,
  onSubmitAnswers,
  onUnlockedNextLevel,
}) => {
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<AssessmentSubmitResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && assessment) {
      const initial: Record<string, number> = {};
      assessment.questions.forEach((q) => {
        if (q.user_answer !== null && q.user_answer !== undefined) {
          initial[String(q.id)] = q.user_answer;
        }
      });
      setAnswers(initial);
      setResult(null);
      setError(null);
    }
  }, [isOpen, assessment]);

  if (!isOpen || !assessment) return null;

  const allAnswered =
    assessment.questions.length > 0 &&
    assessment.questions.every((q) => answers[String(q.id)] !== undefined);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allAnswered) return;
    try {
      setSubmitting(true);
      setError(null);
      const res = await onSubmitAnswers(answers);
      setResult(res);
    } catch (err: any) {
      setError(err.message || 'Failed to submit assessment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-rv-ivory dark:bg-rv-darkSurface border border-rv-beige dark:border-rv-darkBorder rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-rv-beige dark:border-rv-darkBorder bg-white/70 dark:bg-rv-darkBg/60">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-rv-gold/15 text-rv-gold shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-rv-gold">
                {targetLabel}
              </div>
              <h3 className="text-base font-bold text-rv-brown dark:text-rv-darkText truncate">
                {assessment.title}
              </h3>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-stone-400 hover:text-rv-brown dark:hover:text-rv-darkText hover:bg-rv-beige/40 dark:hover:bg-rv-darkSurface2 transition-colors"
            aria-label="Close assessment"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {assessment.description && (
            <p className="text-xs text-stone-600 dark:text-rv-darkMuted leading-relaxed">
              {assessment.description} (Passing threshold:{' '}
              <span className="font-bold text-rv-brown dark:text-rv-darkText">
                {assessment.passing_score}%
              </span>
              )
            </p>
          )}

          {error && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-400 text-xs">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Result Banner */}
          {result && (
            <div
              className={`p-4 rounded-xl border space-y-2 ${
                result.passed
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold text-sm">
                  {result.passed ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                  )}
                  <span>
                    {result.passed ? 'Assessment Passed!' : 'Assessment Not Passed'} — {result.score}%
                  </span>
                </div>
                <span className="text-xs font-semibold">
                  {result.correct_count}/{result.total_questions} correct
                </span>
              </div>

              {result.completion_message && (
                <p className="text-xs leading-relaxed font-medium">{result.completion_message}</p>
              )}

              {result.unlocked_next_level && result.unlocked_level_number && (
                <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-emerald-500/20">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    <Sparkles className="w-4 h-4" />
                    <span>{result.unlocked_level_title || `Level ${result.unlocked_level_number}`} Unlocked!</span>
                  </div>
                  {onUnlockedNextLevel && (
                    <button
                      type="button"
                      onClick={() => {
                        onUnlockedNextLevel(result.unlocked_level_number!);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rv-gold hover:bg-rv-goldHover text-white text-xs font-bold transition-colors"
                    >
                      <span>Continue Learning</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {result.missing_requirements && result.missing_requirements.length > 0 && !result.unlocked_next_level && (
                <div className="pt-2 border-t border-current/15 text-[11px] space-y-1">
                  <div className="font-bold">Remaining requirements in this level:</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {result.missing_requirements.slice(0, 4).map((req, i) => (
                      <li key={i}>{req}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Questions List */}
          <form id="assessment-form" onSubmit={handleSubmit} className="space-y-4">
            {assessment.questions.map((q, qIdx) => {
              const feedbackItem = result?.questions_with_explanations.find(
                (item) => item.question_id === q.id
              );

              return (
                <div
                  key={q.id}
                  className="p-4 rounded-xl bg-white dark:bg-rv-darkBg border border-rv-beige dark:border-rv-darkBorder space-y-3"
                >
                  <div className="text-sm font-semibold text-rv-brown dark:text-rv-darkText">
                    {qIdx + 1}. {q.question}
                  </div>
                  <div className="space-y-2">
                    {q.options.map((opt, optIdx) => {
                      const isSelected = answers[String(q.id)] === optIdx;
                      const isCorrectOption = feedbackItem && feedbackItem.correct_index === optIdx;
                      const isWrongSelected =
                        feedbackItem && isSelected && !feedbackItem.is_correct;

                      let borderCls =
                        'border-rv-beige dark:border-rv-darkBorder hover:border-rv-gold/60';
                      if (feedbackItem) {
                        if (isCorrectOption) {
                          borderCls = 'border-emerald-500 bg-emerald-500/10';
                        } else if (isWrongSelected) {
                          borderCls = 'border-rose-500 bg-rose-500/10';
                        }
                      } else if (isSelected) {
                        borderCls = 'border-rv-gold bg-rv-gold/10';
                      }

                      return (
                        <label
                          key={optIdx}
                          className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-all ${borderCls}`}
                        >
                          <input
                            type="radio"
                            name={`q-${q.id}`}
                            value={optIdx}
                            checked={isSelected}
                            onChange={() =>
                              setAnswers((prev) => ({ ...prev, [String(q.id)]: optIdx }))
                            }
                            className="mt-0.5 accent-[#B08401]"
                          />
                          <span className="text-stone-700 dark:text-rv-darkText leading-relaxed">
                            {opt}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  {feedbackItem?.explanation && (
                    <div className="text-[11px] text-stone-600 dark:text-rv-darkMuted bg-rv-beige/30 dark:bg-rv-darkSurface2/60 p-2.5 rounded-lg">
                      <span className="font-bold text-rv-brown dark:text-rv-darkText">
                        Explanation:{' '}
                      </span>
                      {feedbackItem.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </form>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-rv-beige dark:border-rv-darkBorder bg-white/70 dark:bg-rv-darkBg/60 flex items-center justify-between gap-3">
          <div className="text-xs text-stone-500 dark:text-rv-darkMuted">
            {Object.keys(answers).length} / {assessment.questions.length} answered
          </div>

          <div className="flex items-center gap-2">
            {result && !result.passed && (
              <button
                type="button"
                onClick={() => setResult(null)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rv-beige dark:border-rv-darkBorder text-xs font-semibold text-rv-brown dark:text-rv-darkText hover:bg-rv-beige/30 dark:hover:bg-rv-darkSurface2"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
            )}
            <button
              type="submit"
              form="assessment-form"
              disabled={!allAnswered || submitting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-rv-gold hover:bg-rv-goldHover disabled:opacity-50 text-white text-xs font-bold shadow-xs transition-all"
            >
              {submitting ? 'Grading...' : result ? 'Resubmit Answers' : 'Submit Assessment'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
