import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Circle,
  Clock,
  Sparkles,
  AlertCircle,
  GraduationCap,
} from 'lucide-react';
import { api } from '../services/api';
import {
  LessonDetailResponse,
  LearningPathResponse,
  QuizSubmitResult,
} from '../types';
import { LessonContent } from '../components/learning/LessonContent';
import { LessonQuizCard } from '../components/learning/LessonQuizCard';
import { CodingExerciseCard } from '../components/learning/CodingExerciseCard';
import { MiniChallengeCard } from '../components/learning/MiniChallengeCard';
import { LearningRoadmapSidebar } from '../components/learning/LearningRoadmapSidebar';

export const LessonDetailPage: React.FC = () => {
  const { pathId, lessonId } = useParams<{ pathId: string; lessonId: string }>();
  const navigate = useNavigate();

  const [lesson, setLesson] = useState<LessonDetailResponse | null>(null);
  const [learningPath, setLearningPath] = useState<LearningPathResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [togglingComplete, setTogglingComplete] = useState<boolean>(false);
  const [submittingQuiz, setSubmittingQuiz] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const numericPathId = pathId ? parseInt(pathId, 10) : 0;
  const numericLessonId = lessonId ? parseInt(lessonId, 10) : 0;

  const loadLessonData = useCallback(async () => {
    if (!numericPathId || !numericLessonId) return;
    try {
      setLoading(true);
      setErrorMsg(null);

      const [lessonData, pathData] = await Promise.all([
        api.getLessonDetail(numericPathId, numericLessonId),
        api.getLearningPathById(numericPathId),
      ]);

      setLesson(lessonData);
      setLearningPath(pathData);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load lesson content.');
    } finally {
      setLoading(false);
    }
  }, [numericPathId, numericLessonId]);

  useEffect(() => {
    loadLessonData();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [loadLessonData]);

  // Handle Mark as Complete / Incomplete toggle
  const handleToggleComplete = async () => {
    if (!numericPathId || !numericLessonId || !lesson) return;
    try {
      setTogglingComplete(true);
      const updated = await api.completeLesson(numericPathId, numericLessonId);
      setLesson(updated);

      // Refresh path to update progress
      const updatedPath = await api.getLearningPathById(numericPathId);
      setLearningPath(updatedPath);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update lesson status.');
    } finally {
      setTogglingComplete(false);
    }
  };

  // Handle Quiz Submission
  const handleSubmitQuiz = async (answers: Record<string, number>): Promise<QuizSubmitResult> => {
    if (!numericPathId || !numericLessonId) {
      throw new Error('Invalid path or lesson ID');
    }
    setSubmittingQuiz(true);
    try {
      const res = await api.submitLessonQuiz(numericPathId, numericLessonId, answers);

      // Refresh lesson to reflect updated quiz state and possible auto-completion
      const [updatedLesson, updatedPath] = await Promise.all([
        api.getLessonDetail(numericPathId, numericLessonId),
        api.getLearningPathById(numericPathId),
      ]);
      setLesson(updatedLesson);
      setLearningPath(updatedPath);

      return res;
    } finally {
      setSubmittingQuiz(false);
    }
  };

  // Handle Exercise & Challenge Success
  const handleExerciseOrChallengeSuccess = async () => {
    if (!numericPathId || !numericLessonId) return;
    try {
      const [updatedLesson, updatedPath] = await Promise.all([
        api.getLessonDetail(numericPathId, numericLessonId),
        api.getLearningPathById(numericPathId),
      ]);
      setLesson(updatedLesson);
      setLearningPath(updatedPath);
    } catch (e) {
      console.error('Failed to refresh after exercise/challenge completion', e);
    }
  };

  if (loading) {
    return (
      <div className="py-28 flex flex-col items-center justify-center text-sm text-stone-500 space-y-3">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-600" />
        <span>Loading lesson details & codebase citations...</span>
      </div>
    );
  }

  if (errorMsg || !lesson || !learningPath) {
    return (
      <div className="p-8 max-w-2xl mx-auto space-y-4 text-center">
        <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-400 rounded-xl text-sm flex items-center justify-center gap-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{errorMsg || 'Lesson not found.'}</span>
        </div>
        <button
          onClick={() => navigate('/learning')}
          className="px-4 py-2 bg-amber-600 text-white text-xs font-semibold rounded-lg"
        >
          Return to Learning Dashboard
        </button>
      </div>
    );
  }

  if (lesson.is_level_locked) {
    return (
      <div className="p-8 max-w-2xl mx-auto space-y-4 text-center">
        <div className="p-6 bg-white dark:bg-rv-darkSurface border border-rv-beige dark:border-rv-darkBorder rounded-2xl space-y-3 shadow-sm">
          <div className="text-xs font-bold uppercase tracking-wider text-rv-gold">
            Locked Level
          </div>
          <h2 className="text-lg font-bold text-rv-brown dark:text-rv-darkText">
            {lesson.level_title || `Level ${lesson.level_number || 2}`} is Currently Locked
          </h2>
          <p className="text-xs text-stone-600 dark:text-rv-darkMuted">
            Complete all lessons, coding exercises, quizzes, and assessments in the previous level to unlock this content.
          </p>
          <button
            onClick={() => navigate(`/learning?repo=${learningPath.repository_id}`)}
            className="px-4 py-2 bg-rv-gold hover:bg-rv-goldHover text-white text-xs font-bold rounded-xl"
          >
            Return to Course Roadmap
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Breadcrumb & Quick Nav */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-stone-500 border-b border-stone-200 dark:border-stone-800 pb-3">
        <div className="flex items-center gap-1.5 flex-wrap">
          <Link
            to={`/learning?repo=${learningPath.repository_id}`}
            className="hover:text-amber-600 transition-colors font-medium"
          >
            Course Map
          </Link>
          {lesson.level_title && (
            <>
              <span>/</span>
              <span className="text-rv-gold font-semibold truncate max-w-xs">
                {lesson.level_title}
              </span>
            </>
          )}
          <span>/</span>
          <span className="text-stone-700 dark:text-stone-300 font-medium truncate max-w-xs">
            {lesson.module_title}
          </span>
          <span>/</span>
          <span className="text-amber-700 dark:text-amber-400 font-bold truncate max-w-xs">
            {lesson.title}
          </span>
        </div>

        {/* Complete Toggle Action */}
        <div className="flex items-center gap-3 self-end sm:self-auto">
          <button
            onClick={handleToggleComplete}
            disabled={togglingComplete}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
              lesson.is_completed
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border-stone-200 dark:border-stone-800 hover:border-amber-500/50'
            }`}
          >
            {lesson.is_completed ? (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>Completed</span>
              </>
            ) : (
              <>
                <Circle className="w-3.5 h-3.5 text-stone-400" />
                <span>Mark as Complete</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 2-Column Responsive Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Left Column: Roadmap Sidebar (1 col) */}
        <div className="lg:col-span-1 sticky top-6">
          <LearningRoadmapSidebar
            learningPath={learningPath}
            currentLessonId={lesson.id}
          />
        </div>

        {/* Center/Main Column: Lesson Content & Quiz (3 cols) */}
        <div className="lg:col-span-3 space-y-8">
          {/* Lesson Header Banner */}
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-sm space-y-2">
            <div className="flex items-center gap-2 text-xs text-stone-400 font-mono">
              <span className="uppercase text-amber-700 dark:text-amber-400 font-bold">
                {lesson.module_title}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3" />
                {lesson.estimated_minutes} min read
              </span>
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100">
              {lesson.title}
            </h1>
          </div>

          {/* Lesson Structured Content */}
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-6 shadow-sm">
            <LessonContent
              lesson={lesson}
              repoId={learningPath.repository_id}
            />
          </div>

          {/* Section D: Practical Coding Exercise */}
          {lesson.exercise && (
            <CodingExerciseCard
              pathId={learningPath.id}
              lessonId={lesson.id}
              exercise={lesson.exercise}
              isCompleted={lesson.is_exercise_completed}
              onExerciseSuccess={handleExerciseOrChallengeSuccess}
            />
          )}

          {/* Section E: Topic-based Quiz */}
          {lesson.quiz && (
            <LessonQuizCard
              quiz={lesson.quiz}
              onSubmit={handleSubmitQuiz}
              submitting={submittingQuiz}
            />
          )}

          {/* Section F: Milestone Mini-Challenge */}
          {lesson.mini_challenge && (
            <MiniChallengeCard
              pathId={learningPath.id}
              lessonId={lesson.id}
              challenge={lesson.mini_challenge}
              isCompleted={lesson.is_challenge_completed}
              onChallengeSuccess={handleExerciseOrChallengeSuccess}
            />
          )}

          {/* Bottom Navigation controls */}
          <div className="flex items-center justify-between p-4 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl shadow-sm text-xs">
            {lesson.prev_lesson_id ? (
              <button
                onClick={() => navigate(`/learning/${learningPath.id}/lesson/${lesson.prev_lesson_id}`)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-stone-200 dark:border-stone-800 hover:bg-stone-50 dark:hover:bg-stone-800 font-semibold text-stone-700 dark:text-stone-300 transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Previous Lesson</span>
              </button>
            ) : (
              <div />
            )}

            {lesson.next_lesson_id ? (
              <button
                onClick={() => navigate(`/learning/${learningPath.id}/lesson/${lesson.next_lesson_id}`)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold transition-all shadow-sm"
              >
                <span>Next Lesson</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={() => navigate(`/learning?repo=${learningPath.repository_id}`)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold transition-all shadow-sm"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Finish & Return to Roadmap</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};