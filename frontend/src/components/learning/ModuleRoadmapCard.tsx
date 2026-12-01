import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Circle,
  PlayCircle,
  Clock,
  ChevronRight,
  Check,
  Lock,
  Award,
  Code,
} from 'lucide-react';
import { ModuleResponse } from '../../types';

interface ModuleRoadmapCardProps {
  module: ModuleResponse;
  pathId: number;
  activeLessonId?: number | null;
  isLocked?: boolean;
  onTakeModuleAssessment?: (module: ModuleResponse) => void;
}

export const ModuleRoadmapCard: React.FC<ModuleRoadmapCardProps> = ({
  module,
  pathId,
  activeLessonId,
  isLocked = false,
  onTakeModuleAssessment,
}) => {
  const navigate = useNavigate();

  const isModuleCompleted =
    Boolean(module.is_completed) ||
    (module.completed_lessons === module.total_lessons &&
      module.total_lessons > 0 &&
      (!module.assessment || module.assessment_passed));

  const progressPct =
    module.total_lessons > 0
      ? Math.round((module.completed_lessons / module.total_lessons) * 100)
      : 0;

  const handleOpenLesson = (lessonId: number) => {
    if (isLocked) return;
    navigate(`/learning/${pathId}/lesson/${lessonId}`);
  };

  return (
    <div
      className={`rounded-2xl p-6 shadow-sm space-y-4 transition-all border ${
        isLocked
          ? 'bg-rv-beige/20 dark:bg-rv-darkSurface/40 border-rv-beige dark:border-rv-darkBorder opacity-75'
          : 'bg-white dark:bg-rv-darkSurface border-rv-beige dark:border-rv-darkBorder hover:border-rv-gold/50 dark:hover:border-rv-gold/40'
      }`}
    >
      {/* Module Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-rv-beige/60 dark:border-rv-darkBorder pb-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-rv-gold/15 text-rv-gold">
              Module {module.order_index + 1}
            </span>
            {isLocked ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-500 dark:text-rv-darkMuted">
                <Lock className="w-3.5 h-3.5" />
                Locked
              </span>
            ) : isModuleCompleted ? (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                <Check className="w-3.5 h-3.5" />
                Completed
              </span>
            ) : null}
          </div>
          <h3 className="font-bold text-base text-rv-brown dark:text-rv-darkText">
            {module.title}
          </h3>
          {module.description && (
            <p className="text-xs text-stone-600 dark:text-rv-darkMuted leading-relaxed max-w-2xl">
              {module.description}
            </p>
          )}
        </div>

        {/* Module Stats */}
        <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
          <div className="text-right">
            <div className="text-xs font-bold text-rv-brown dark:text-rv-darkText">
              {module.completed_lessons} / {module.total_lessons} Lessons
            </div>
            <div className="text-[11px] text-stone-500 dark:text-rv-darkMuted flex items-center justify-end gap-1 mt-0.5">
              <Clock className="w-3 h-3" />
              <span>~{module.estimated_minutes} min</span>
            </div>
          </div>

          <div className="w-12 h-12 relative flex items-center justify-center">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
              <path
                className="text-rv-beige dark:text-rv-darkSurface2"
                strokeWidth="3.5"
                stroke="currentColor"
                fill="none"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
              <path
                className={`${isLocked ? 'text-stone-400' : 'text-rv-gold'} transition-all duration-500`}
                strokeDasharray={`${progressPct}, 100`}
                strokeWidth="3.5"
                strokeLinecap="round"
                stroke="currentColor"
                fill="none"
                d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
              />
            </svg>
            <span className="absolute text-[10px] font-bold text-rv-brown dark:text-rv-darkText">
              {progressPct}%
            </span>
          </div>
        </div>
      </div>

      {/* Lesson List */}
      <div className="space-y-2">
        {module.lessons.map((lesson) => {
          const isActive = activeLessonId === lesson.id;

          return (
            <div
              key={lesson.id}
              onClick={() => handleOpenLesson(lesson.id)}
              className={`p-3.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                isLocked
                  ? 'border-rv-beige/60 dark:border-rv-darkBorder bg-rv-ivory/40 dark:bg-rv-darkBg/40 cursor-not-allowed'
                  : isActive
                  ? 'border-rv-gold bg-rv-gold/10 shadow-xs cursor-pointer'
                  : lesson.is_completed
                  ? 'border-rv-beige dark:border-rv-darkBorder bg-rv-ivory/60 dark:bg-rv-darkBg/60 hover:border-rv-gold/40 cursor-pointer'
                  : 'border-rv-beige dark:border-rv-darkBorder bg-white dark:bg-rv-darkBg hover:border-rv-gold/60 cursor-pointer'
              }`}
            >
              {/* Left: Status & Title */}
              <div className="flex items-center gap-3 min-w-0">
                {isLocked ? (
                  <Lock className="w-4 h-4 text-stone-400 shrink-0" />
                ) : lesson.is_completed ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : isActive ? (
                  <PlayCircle className="w-5 h-5 text-rv-gold shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-stone-300 dark:text-stone-600 shrink-0" />
                )}

                <div className="min-w-0">
                  <div className="font-semibold text-sm text-rv-brown dark:text-rv-darkText truncate">
                    {lesson.title}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-0.5 text-xs text-stone-500 dark:text-rv-darkMuted">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {lesson.estimated_minutes} min
                    </span>
                    {lesson.has_exercise && (
                      <span
                        className={`flex items-center gap-1 text-[11px] font-medium ${
                          lesson.is_exercise_completed
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rv-brownLight dark:text-rv-rose'
                        }`}
                      >
                        <Code className="w-3 h-3" />
                        Exercise {lesson.is_exercise_completed ? '✓' : ''}
                      </span>
                    )}
                    {lesson.has_quiz && (
                      <span
                        className={`flex items-center gap-0.5 text-[11px] font-medium ${
                          lesson.quiz_passed
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rv-gold'
                        }`}
                      >
                        • Quiz {lesson.quiz_passed ? '✓' : ''}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Right: Action */}
              {!isLocked && (
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs font-semibold text-rv-gold hidden sm:inline">
                    {lesson.is_completed ? 'Review' : 'Start'}
                  </span>
                  <ChevronRight className="w-4 h-4 text-stone-400" />
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Module Assessment Row */}
      {module.assessment && (
        <div className="pt-2 border-t border-rv-beige/60 dark:border-rv-darkBorder flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`p-2 rounded-lg shrink-0 ${
                module.assessment_passed
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'bg-rv-gold/10 text-rv-gold'
              }`}
            >
              <Award className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-bold text-rv-brown dark:text-rv-darkText truncate">
                {module.assessment.title}
              </div>
              <div className="text-[11px] text-stone-500 dark:text-rv-darkMuted">
                {module.assessment_passed
                  ? `Passed (${module.assessment_score ?? 100}%)`
                  : `Passing score: ${module.assessment.passing_score}% (${module.assessment.total_questions} questions)`}
              </div>
            </div>
          </div>

          {onTakeModuleAssessment && (
            <button
              type="button"
              disabled={isLocked}
              onClick={() => onTakeModuleAssessment(module)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 ${
                isLocked
                  ? 'bg-stone-200 dark:bg-rv-darkSurface2 text-stone-400 cursor-not-allowed'
                  : module.assessment_passed
                  ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                  : 'bg-rv-gold hover:bg-rv-goldHover text-white shadow-2xs'
              }`}
            >
              {module.assessment_passed ? 'Review / Retake' : 'Take Module Assessment'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
