import type { LearningPathResponse, LevelResponse } from '../types';

export interface LevelBadgeMeta {
  label: 'Completed' | 'In Progress' | 'Available' | 'Locked';
  badgeType: 'completed' | 'in_progress' | 'available' | 'locked';
}

export function getLevelStatusMeta(status: string): LevelBadgeMeta {
  switch (status) {
    case 'completed':
      return { label: 'Completed', badgeType: 'completed' };
    case 'in_progress':
      return { label: 'In Progress', badgeType: 'in_progress' };
    case 'available':
      return { label: 'Available', badgeType: 'available' };
    default:
      return { label: 'Locked', badgeType: 'locked' };
  }
}

export function normalizePathLevels(learningPath: LearningPathResponse): LevelResponse[] {
  if (learningPath.levels && learningPath.levels.length > 0) {
    return learningPath.levels;
  }
  const allDone =
    learningPath.progress_percent >= 100 && learningPath.total_lessons > 0;
  return [
    {
      id: 0,
      learning_path_id: learningPath.id,
      level_number: 1,
      level_title: 'Level 1 – Core Curriculum',
      difficulty: learningPath.experience_level,
      description: learningPath.description,
      prerequisites: [],
      learning_objectives: [],
      completion_status: allDone
        ? 'completed'
        : learningPath.progress_percent > 0
        ? 'in_progress'
        : 'not_started',
      unlock_status: allDone
        ? 'completed'
        : learningPath.progress_percent > 0
        ? 'in_progress'
        : 'available',
      is_unlocked: true,
      is_completed: allDone,
      total_modules: learningPath.modules.length,
      completed_modules: learningPath.modules.filter(
        (m) => m.completed_lessons === m.total_lessons && m.total_lessons > 0
      ).length,
      total_lessons: learningPath.total_lessons,
      completed_lessons: learningPath.completed_lessons,
      progress_percent: learningPath.progress_percent,
      missing_requirements: [],
      assessment: null,
      assessment_passed: false,
      assessment_score: null,
      modules: learningPath.modules,
    },
  ];
}

export function findContinueTargetLessonId(
  learningPath: LearningPathResponse,
  activeLevel: LevelResponse | null
): number | null {
  if (activeLevel && activeLevel.is_unlocked && !activeLevel.is_completed) {
    for (const mod of activeLevel.modules) {
      const inc = mod.lessons.find((l) => !l.is_completed);
      if (inc) return inc.id;
    }
  }
  return (
    learningPath.next_lesson_id ||
    learningPath.last_accessed_lesson_id ||
    activeLevel?.modules[0]?.lessons[0]?.id ||
    learningPath.modules[0]?.lessons[0]?.id ||
    null
  );
}
