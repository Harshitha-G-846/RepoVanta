import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getLevelStatusMeta,
  normalizePathLevels,
  findContinueTargetLessonId,
} from '../src/utils/learningJourneyHelpers.ts';
import type { LearningPathResponse } from '../src/types/index.ts';

function makeMockPath(overrides: Partial<LearningPathResponse> = {}): LearningPathResponse {
  return {
    id: 1,
    repository_id: 10,
    repository_name: 'DSA-python',
    title: 'Mastering DSA-python',
    experience_level: 'beginner',
    learning_goal: 'complete',
    daily_time_minutes: 30,
    estimated_total_minutes: 90,
    total_modules: 2,
    total_lessons: 2,
    completed_lessons: 0,
    progress_percent: 0,
    modules: [
      {
        id: 100,
        order_index: 0,
        title: 'Module 1',
        estimated_minutes: 45,
        total_lessons: 2,
        completed_lessons: 0,
        lessons: [
          {
            id: 1001,
            module_id: 100,
            order_index: 0,
            title: 'Lesson 1',
            estimated_minutes: 20,
            is_completed: false,
            has_quiz: true,
            quiz_passed: false,
          },
          {
            id: 1002,
            module_id: 100,
            order_index: 1,
            title: 'Lesson 2',
            estimated_minutes: 25,
            is_completed: false,
            has_quiz: true,
            quiz_passed: false,
          },
        ],
      },
    ],
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

describe('Learning Journey Frontend Helpers', () => {
  it('maps all 4 level unlock statuses consistently', () => {
    assert.deepEqual(getLevelStatusMeta('completed'), { label: 'Completed', badgeType: 'completed' });
    assert.deepEqual(getLevelStatusMeta('in_progress'), { label: 'In Progress', badgeType: 'in_progress' });
    assert.deepEqual(getLevelStatusMeta('available'), { label: 'Available', badgeType: 'available' });
    assert.deepEqual(getLevelStatusMeta('locked'), { label: 'Locked', badgeType: 'locked' });
  });

  it('normalizes legacy paths without levels into an unlocked Level 1 wrapper', () => {
    const legacy = makeMockPath({ completed_lessons: 2, progress_percent: 100 });
    const levels = normalizePathLevels(legacy);
    assert.equal(levels.length, 1);
    assert.equal(levels[0].level_number, 1);
    assert.equal(levels[0].is_unlocked, true);
    assert.equal(levels[0].is_completed, true);
    assert.equal(levels[0].unlock_status, 'completed');
  });

  it('targets first incomplete lesson within unlocked active level for Continue Learning', () => {
    const path = makeMockPath({ next_lesson_id: 1002 });
    const levels = normalizePathLevels(path);
    levels[0].modules[0].lessons[0].is_completed = true;
    const nextId = findContinueTargetLessonId(path, levels[0]);
    assert.equal(nextId, 1002);
  });

  it('keeps target inside unlocked lessons rather than skipping locked levels', () => {
    const path = makeMockPath({ next_lesson_id: 1001 });
    const levels = normalizePathLevels(path);
    levels[0].is_unlocked = false;
    const nextId = findContinueTargetLessonId(path, levels[0]);
    assert.equal(nextId, 1001);
  });
});
