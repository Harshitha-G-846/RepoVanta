import React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  PlayCircle,
  Lock,
} from 'lucide-react';
import { LearningPathResponse } from '../../types';

interface LearningRoadmapSidebarProps {
  learningPath: LearningPathResponse;
  currentLessonId: number;
}

export const LearningRoadmapSidebar: React.FC<LearningRoadmapSidebarProps> = ({
  learningPath,
  currentLessonId,
}) => {
  const navigate = useNavigate();

  const levels = learningPath.levels && learningPath.levels.length > 0
    ? learningPath.levels
    : [
        {
          id: 0,
          learning_path_id: learningPath.id,
          level_number: 1,
          level_title: 'Level 1 – Core Curriculum',
          difficulty: learningPath.experience_level,
          is_unlocked: true,
          is_completed: false,
          unlock_status: 'available',
          completion_status: 'in_progress',
          modules: learningPath.modules,
        },
      ];

  return (
    <div className="bg-white dark:bg-rv-darkSurface border border-rv-beige dark:border-rv-darkBorder rounded-2xl p-4 shadow-sm flex flex-col space-y-4">
      {/* Back button & Title */}
      <div className="border-b border-rv-beige/70 dark:border-rv-darkBorder pb-3">
        <button
          onClick={() => navigate(`/learning?repo=${learningPath.repository_id}`)}
          className="flex items-center gap-1.5 text-xs font-semibold text-stone-500 dark:text-rv-darkMuted hover:text-rv-gold mb-2 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Course Map</span>
        </button>

        <h3
          className="font-bold text-sm text-rv-brown dark:text-rv-darkText truncate"
          title={learningPath.title}
        >
          {learningPath.title}
        </h3>

        {/* Progress bar */}
        <div className="mt-2 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-rv-darkMuted">
            <span>
              Level {learningPath.current_level_number || 1} of {learningPath.total_levels || levels.length}
            </span>
            <span className="font-bold text-rv-gold">
              {learningPath.completed_lessons} / {learningPath.total_lessons} ({learningPath.progress_percent}%)
            </span>
          </div>
          <div className="w-full h-1.5 bg-rv-beige/50 dark:bg-rv-darkSurface2 rounded-full overflow-hidden">
            <div
              className="h-full bg-rv-gold transition-all duration-300 rounded-full"
              style={{ width: `${learningPath.progress_percent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Levels -> Modules -> Lessons List */}
      <div className="flex-1 overflow-y-auto space-y-5 pr-1 max-h-[65vh]">
        {levels.map((lvl) => {
          const isLocked = !lvl.is_unlocked;

          return (
            <div key={`${lvl.id}-${lvl.level_number}`} className="space-y-2.5">
              {/* Level Header */}
              <div className="flex items-center justify-between gap-2 px-1.5 py-1 rounded-lg bg-rv-ivory dark:bg-rv-darkBg border border-rv-beige/70 dark:border-rv-darkBorder">
                <span className="text-[11px] font-bold text-rv-brown dark:text-rv-darkText truncate">
                  {lvl.level_title}
                </span>
                {isLocked ? (
                  <Lock className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                ) : lvl.is_completed ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                ) : (
                  <span className="text-[10px] font-bold text-rv-gold shrink-0">Active</span>
                )}
              </div>

              {lvl.modules.map((module) => (
                <div key={module.id} className={`space-y-1.5 pl-1 ${isLocked ? 'opacity-60' : ''}`}>
                  <div className="flex items-center justify-between text-[10px] font-bold text-stone-400 uppercase tracking-wider px-1">
                    <span>Module {module.order_index + 1}</span>
                    <span>
                      {module.completed_lessons}/{module.total_lessons}
                    </span>
                  </div>
                  <div className="font-semibold text-xs text-rv-brown dark:text-rv-darkText px-1 truncate">
                    {module.title}
                  </div>

                  <div className="space-y-1 pt-0.5">
                    {module.lessons.map((lesson) => {
                      const isCurrent = lesson.id === currentLessonId;

                      return (
                        <button
                          key={lesson.id}
                          disabled={isLocked}
                          onClick={() =>
                            !isLocked &&
                            navigate(`/learning/${learningPath.id}/lesson/${lesson.id}`)
                          }
                          className={`w-full text-left p-2 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors ${
                            isLocked
                              ? 'text-stone-400 cursor-not-allowed'
                              : isCurrent
                              ? 'bg-rv-gold/15 text-rv-gold font-bold border border-rv-gold/40'
                              : lesson.is_completed
                              ? 'text-rv-brown dark:text-rv-darkText hover:bg-rv-beige/30 dark:hover:bg-rv-darkSurface2/60'
                              : 'text-stone-500 dark:text-rv-darkMuted hover:bg-rv-beige/30 dark:hover:bg-rv-darkSurface2/40'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {isLocked ? (
                              <Lock className="w-3 h-3 text-stone-400 shrink-0" />
                            ) : lesson.is_completed ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            ) : isCurrent ? (
                              <PlayCircle className="w-3.5 h-3.5 text-rv-gold shrink-0" />
                            ) : (
                              <Circle className="w-3.5 h-3.5 text-stone-300 dark:text-stone-600 shrink-0" />
                            )}
                            <span className="truncate">{lesson.title}</span>
                          </div>

                          <span className="text-[10px] text-stone-400 shrink-0 font-mono">
                            {lesson.estimated_minutes}m
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
};
