import React, { useState } from 'react';
import {
  HelpCircle,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Sparkles,
  Award,
  AlertCircle,
} from 'lucide-react';
import { QuizResponse, QuizSubmitResult } from '../../types';

interface LessonQuizCardProps {
  quiz: QuizResponse | null;
  onSubmit: (answers: Record<string, number>) => Promise<QuizSubmitResult>;
  submitting?: boolean;
}

export const LessonQuizCard: React.FC<LessonQuizCardProps> = ({
  quiz,
  onSubmit,
  submitting = false,
}) => {
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<QuizSubmitResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!quiz || !quiz.questions || quiz.questions.length === 0) {
    return null;
  }

  const handleSelectOption = (qIdx: number, optIdx: number) => {
    setSelectedAnswers((prev) => ({
      ...prev,
      [qIdx.toString()]: optIdx,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Object.keys(selectedAnswers).length < quiz.questions.length) {
      setErrorMsg('Please answer all questions before submitting.');
      return;
    }
    setErrorMsg(null);
    try {
      const res = await onSubmit(selectedAnswers);
      setResult(res);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit quiz.');
    }
  };

  const handleRetake = () => {
    setSelectedAnswers({});
    setResult(null);
    setErrorMsg(null);
  };

  const optionLetters = ['A', 'B', 'C', 'D'];

  return (
    <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-sm space-y-6">
      {/* Quiz Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-100 dark:border-stone-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl">
            <HelpCircle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-base text-stone-900 dark:text-stone-100">
              Knowledge Check
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Test your understanding of the patterns and source code covered in this lesson.
            </p>
          </div>
        </div>

        {/* Existing score badge if passed previously */}
        {quiz.score !== null && quiz.score !== undefined && !result && (
          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold ${
                quiz.passed
                  ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20'
              }`}
            >
              Previous Score: {quiz.score}% {quiz.passed ? 'Passed ✓' : 'Retry'}
            </span>
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-400 text-xs rounded-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Result Display Banner */}
      {result && (
        <div
          className={`p-5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
            result.passed
              ? 'bg-emerald-50/60 dark:bg-emerald-950/20 border-emerald-500/30 text-emerald-900 dark:text-emerald-300'
              : 'bg-amber-50/60 dark:bg-amber-950/20 border-amber-500/30 text-amber-900 dark:text-amber-300'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className={`p-2.5 rounded-full ${result.passed ? 'bg-emerald-500/20 text-emerald-600' : 'bg-amber-500/20 text-amber-600'}`}>
              <Award className="w-6 h-6" />
            </div>
            <div>
              <div className="text-lg font-bold">
                {result.passed ? 'Congratulations! Quiz Passed' : 'Keep practicing! Review the lesson and try again'}
              </div>
              <div className="text-xs opacity-90 mt-0.5">
                Score: <strong>{result.score}%</strong> ({result.correct_count} of {result.total_questions} correct)
              </div>
            </div>
          </div>

          <button
            onClick={handleRetake}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 text-xs font-semibold text-stone-800 dark:text-stone-200 hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors shadow-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Retake Quiz</span>
          </button>
        </div>
      )}

      {/* Questions Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        {quiz.questions.map((q, qIdx) => {
          const userChoice = selectedAnswers[qIdx.toString()];
          const resItem = result?.questions_with_explanations?.[qIdx];

          return (
            <div
              key={qIdx}
              className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/30 dark:bg-stone-950/30 space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-stone-200 dark:bg-stone-800 text-stone-700 dark:text-stone-300">
                  Q{qIdx + 1}
                </span>
                <h4 className="font-medium text-sm text-stone-900 dark:text-stone-100 leading-snug">
                  {q.question}
                </h4>
              </div>

              {/* Options */}
              <div className="space-y-2 pt-1">
                {q.options.map((opt, optIdx) => {
                  const isSelected = userChoice === optIdx;
                  let optStyle = 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 hover:border-stone-300 dark:hover:border-stone-700';

                  if (result && resItem) {
                    if (optIdx === resItem.correct_index) {
                      optStyle = 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200';
                    } else if (isSelected && !resItem.is_correct) {
                      optStyle = 'border-rose-500 bg-rose-50/50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200';
                    }
                  } else if (isSelected) {
                    optStyle = 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 ring-1 ring-amber-500/40';
                  }

                  return (
                    <div
                      key={optIdx}
                      onClick={() => !result && handleSelectOption(qIdx, optIdx)}
                      className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-3 transition-all ${
                        result ? 'cursor-default' : 'cursor-pointer'
                      } ${optStyle}`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-5 h-5 rounded-full flex items-center justify-center font-bold text-[10px] bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400 shrink-0">
                          {optionLetters[optIdx]}
                        </span>
                        <span>{opt}</span>
                      </div>

                      {result && resItem && (
                        <div>
                          {optIdx === resItem.correct_index && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          )}
                          {isSelected && !resItem.is_correct && (
                            <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Explanation after submission */}
              {result && resItem && (
                <div className="p-3 bg-stone-100 dark:bg-stone-900 rounded-lg text-xs text-stone-600 dark:text-stone-400 border border-stone-200 dark:border-stone-800 space-y-1">
                  <div className="font-bold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>Explanation</span>
                  </div>
                  <p>{resItem.explanation}</p>
                </div>
              )}
            </div>
          );
        })}

        {!result && (
          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-all shadow-sm disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <div className="animate-spin rounded-full h-3.5 w-3.5 border-b-2 border-white" />
                  <span>Grading Answers...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Submit Quiz Answers</span>
                </>
              )}
            </button>
          </div>
        )}
      </form>
    </div>
  );
};