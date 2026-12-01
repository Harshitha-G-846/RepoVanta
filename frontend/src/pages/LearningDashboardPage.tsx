import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  GraduationCap,
  FolderGit2,
  ChevronDown,
  Sparkles,
  PlayCircle,
  RotateCcw,
  Clock,
  AlertCircle,
  CheckCircle2,
  Layers,
  BookOpen,
  Award,
  Lock,
  Flame,
  ArrowRight,
  Compass,
  Trophy,
  ListChecks,
} from 'lucide-react';
import { api } from '../services/api';
import {
  Repository,
  LearningPathResponse,
  LearningPathGenerateInput,
  LevelResponse,
  ModuleResponse,
  AssessmentInfo,
  AssessmentSubmitResult,
} from '../types';
import { ModuleRoadmapCard } from '../components/learning/ModuleRoadmapCard';
import { GenerateLearningPathModal } from '../components/learning/GenerateLearningPathModal';
import { AssessmentModal } from '../components/learning/AssessmentModal';
import {
  normalizePathLevels,
  findContinueTargetLessonId,
  getLevelStatusMeta,
} from '../utils/learningJourneyHelpers';

export const LearningDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);

  const [learningPath, setLearningPath] = useState<LearningPathResponse | null>(null);
  const [selectedLevelNum, setSelectedLevelNum] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(false);
  const [generating, setGenerating] = useState<boolean>(false);
  const [expanding, setExpanding] = useState<boolean>(false);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [isRegenerating, setIsRegenerating] = useState<boolean>(false);

  // Assessment Modal State
  const [assessmentTarget, setAssessmentTarget] = useState<{
    type: 'module' | 'level';
    id: number;
    label: string;
    assessment: AssessmentInfo;
  } | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // 1. Fetch repositories on mount
  useEffect(() => {
    const fetchRepos = async () => {
      try {
        const repos = await api.getRepositories();
        setRepositories(repos);

        const repoParam = searchParams.get('repo');
        if (repoParam) {
          const parsed = parseInt(repoParam, 10);
          if (repos.some((r) => r.id === parsed)) {
            setSelectedRepoId(parsed);
            return;
          }
        }

        if (repos.length > 0) {
          const readyRepo =
            repos.find((r) => r.status === 'completed' || r.status === 'ready') || repos[0];
          setSelectedRepoId(readyRepo.id);
        }
      } catch (err) {
        console.error('Failed to load repositories', err);
      }
    };
    fetchRepos();
  }, []);

  const handleSelectRepo = (id: number) => {
    setSelectedRepoId(id);
    setSearchParams({ repo: id.toString() });
  };

  // 2. Fetch learning path when selected repo changes
  const loadLearningPath = useCallback(async () => {
    if (!selectedRepoId) return;
    try {
      setLoading(true);
      setErrorMsg(null);
      const path = await api.getRepositoryLearningPath(selectedRepoId);
      setLearningPath(path);
      if (path) {
        setSelectedLevelNum(path.current_level_number || 1);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load learning path.');
      setLearningPath(null);
    } finally {
      setLoading(false);
    }
  }, [selectedRepoId]);

  useEffect(() => {
    loadLearningPath();
  }, [loadLearningPath]);

  // 3. Handle Generate / Regenerate
  const handleGeneratePath = async (input: LearningPathGenerateInput) => {
    if (!selectedRepoId) return;
    try {
      setGenerating(true);
      setErrorMsg(null);
      const res = await api.generateLearningPath(selectedRepoId, input);
      setLearningPath(res);
      setSelectedLevelNum(res.current_level_number || 1);
      setIsModalOpen(false);
      setSuccessMsg('Structured learning journey generated!');
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to generate learning path.');
    } finally {
      setGenerating(false);
    }
  };

  // 4. Handle Continuous Journey Expansion ("Explore Next Level")
  const handleExpandJourney = async () => {
    if (!learningPath) return;
    try {
      setExpanding(true);
      setErrorMsg(null);
      const res = await api.expandLearningJourney(learningPath.id);
      setLearningPath(res.learning_path);
      setSuccessMsg(res.message);
      if (res.new_level && res.new_level.is_unlocked) {
        setSelectedLevelNum(res.new_level.level_number);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to generate next level.');
    } finally {
      setExpanding(false);
    }
  };

  const levels: LevelResponse[] = useMemo(() => {
    if (!learningPath) return [];
    return normalizePathLevels(learningPath);
  }, [learningPath]);

  const activeLevelObj = useMemo(
    () => levels.find((l) => l.level_number === selectedLevelNum) || levels[0] || null,
    [levels, selectedLevelNum]
  );

  const completedModulesCount = useMemo(
    () =>
      learningPath
        ? learningPath.modules.filter(
            (m) =>
              m.is_completed ||
              (m.total_lessons > 0 && m.completed_lessons === m.total_lessons && !m.assessment)
          ).length
        : 0,
    [learningPath]
  );

  const allCurrentLevelsCompleted =
    levels.length > 0 && levels.every((lv) => lv.is_completed);

  const handleContinueLearning = () => {
    if (!learningPath) return;
    const targetLessonId = findContinueTargetLessonId(learningPath, activeLevelObj);
    if (targetLessonId) {
      navigate(`/learning/${learningPath.id}/lesson/${targetLessonId}`);
    }
  };

  const handleSubmitAssessmentAnswers = async (
    answers: Record<string, number>
  ): Promise<AssessmentSubmitResult> => {
    if (!learningPath || !assessmentTarget) {
      throw new Error('No assessment selected');
    }
    const res =
      assessmentTarget.type === 'module'
        ? await api.submitModuleAssessment(learningPath.id, assessmentTarget.id, answers)
        : await api.submitLevelAssessment(learningPath.id, assessmentTarget.id, answers);

    // Refresh path state to reflect updated unlocks & scores
    const refreshed = await api.getLearningPathById(learningPath.id);
    setLearningPath(refreshed);
    if (res.unlocked_next_level && res.completion_message) {
      setSuccessMsg(res.completion_message);
    }
    return res;
  };

  const currentRepo = repositories.find((r) => r.id === selectedRepoId);

  const getLevelBadgeStyle = (status: string) => {
    const meta = getLevelStatusMeta(status);
    switch (meta.badgeType) {
      case 'completed':
        return {
          label: meta.label,
          cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30',
          icon: CheckCircle2,
        };
      case 'in_progress':
        return {
          label: meta.label,
          cls: 'bg-rv-gold/15 text-rv-gold border-rv-gold/30',
          icon: PlayCircle,
        };
      case 'available':
        return {
          label: meta.label,
          cls: 'bg-rv-rose/20 text-rv-brown dark:text-rv-rose border-rv-rose/40',
          icon: Sparkles,
        };
      default:
        return {
          label: meta.label,
          cls: 'bg-stone-200/70 dark:bg-rv-darkSurface2 text-stone-500 dark:text-rv-darkMuted border-stone-300 dark:border-rv-darkBorder',
          icon: Lock,
        };
    }
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Page Header & Repository Selector */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-rv-gold/15 text-rv-gold rounded-xl border border-rv-gold/25">
            <GraduationCap className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-rv-brown dark:text-rv-darkText">
              Learning Journey
            </h1>
            <p className="text-sm text-stone-600 dark:text-rv-darkMuted">
              Structured, multi-level mastery track grounded directly in your repository.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {repositories.length > 0 && (
            <div className="relative">
              <select
                value={selectedRepoId || ''}
                onChange={(e) => handleSelectRepo(Number(e.target.value))}
                className="appearance-none pl-9 pr-8 py-2 bg-white dark:bg-rv-darkSurface border border-rv-beige dark:border-rv-darkBorder rounded-xl text-sm font-medium text-rv-brown dark:text-rv-darkText focus:outline-none focus:ring-2 focus:ring-rv-gold/50 shadow-xs cursor-pointer"
              >
                {repositories.map((repo) => (
                  <option key={repo.id} value={repo.id}>
                    {repo.name} ({repo.primary_language || 'Python'})
                  </option>
                ))}
              </select>
              <FolderGit2 className="w-4 h-4 text-rv-gold absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <ChevronDown className="w-4 h-4 text-stone-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          )}

          {currentRepo && (
            <span
              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-rv-gold/10 text-rv-brown dark:text-rv-gold border border-rv-gold/25 flex items-center gap-1.5"
              title={currentRepo.type_explanation || undefined}
            >
              <Sparkles className="w-3.5 h-3.5 text-rv-gold shrink-0" />
              <span>{currentRepo.type_display_name || 'Software Application / Project'}</span>
            </span>
          )}
        </div>
      </div>

      {/* Alerts */}
      {errorMsg && (
        <div className="flex items-center gap-2.5 p-3.5 bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-400 rounded-xl text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="flex-1">{errorMsg}</span>
          <button onClick={() => setErrorMsg(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center gap-2.5 p-3.5 bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 rounded-xl text-sm">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span className="flex-1 font-medium">{successMsg}</span>
          <button onClick={() => setSuccessMsg(null)} className="text-xs underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Content */}
      {loading ? (
        <div className="py-24 flex flex-col items-center justify-center text-sm text-stone-500 dark:text-rv-darkMuted space-y-3">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rv-gold" />
          <span>Loading your structured learning journey...</span>
        </div>
      ) : !learningPath ? (
        /* Empty State */
        <div className="p-12 rounded-2xl border-2 border-dashed border-rv-beige dark:border-rv-darkBorder bg-white/60 dark:bg-rv-darkSurface/40 text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-rv-gold/15 flex items-center justify-center text-rv-gold">
            <BookOpen className="w-8 h-8" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-lg font-bold text-rv-brown dark:text-rv-darkText">
              Start a Learning Journey for {currentRepo?.name || 'this repository'}
            </h3>
            <p className="text-xs text-stone-600 dark:text-rv-darkMuted leading-relaxed">
              Generate a progressive multi-level course adapted to your repository purpose, coding goals, and skill level.
            </p>
          </div>
          <button
            onClick={() => {
              setIsRegenerating(false);
              setIsModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rv-gold hover:bg-rv-goldHover text-white text-sm font-bold shadow-sm transition-all"
          >
            <Sparkles className="w-4 h-4" />
            <span>Generate Learning Journey</span>
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Course Hero Overview Card */}
          <div className="bg-white dark:bg-rv-darkSurface border border-rv-beige dark:border-rv-darkBorder rounded-2xl p-6 shadow-sm space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
              <div className="space-y-2 max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rv-gold/15 text-rv-gold border border-rv-gold/25">
                    Level {learningPath.current_level_number || 1} of{' '}
                    {learningPath.total_levels || levels.length}
                  </span>
                  {learningPath.repository_type_display && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rv-beige/50 dark:bg-rv-darkSurface2 text-rv-brown dark:text-rv-darkText">
                      {learningPath.repository_type_display}
                    </span>
                  )}
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-rv-ivory dark:bg-rv-darkBg text-stone-600 dark:text-rv-darkMuted capitalize border border-rv-beige dark:border-rv-darkBorder">
                    Goal: {learningPath.learning_goal.replace('_', ' ')}
                  </span>
                  {(learningPath.learning_streak_days ?? 0) > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rv-rose/20 text-rv-brown dark:text-rv-rose flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5 text-rv-gold" />
                      {learningPath.learning_streak_days}-day streak
                    </span>
                  )}
                </div>

                <h2 className="text-xl font-bold text-rv-brown dark:text-rv-darkText">
                  {learningPath.title}
                </h2>
                {learningPath.description && (
                  <p className="text-xs text-stone-600 dark:text-rv-darkMuted leading-relaxed">
                    {learningPath.description}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  onClick={() => {
                    setIsRegenerating(true);
                    setIsModalOpen(true);
                  }}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-rv-beige dark:border-rv-darkBorder bg-rv-ivory dark:bg-rv-darkBg hover:bg-rv-beige/40 dark:hover:bg-rv-darkSurface2 text-xs font-semibold text-rv-brown dark:text-rv-darkText transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Customize</span>
                </button>

                <button
                  onClick={handleContinueLearning}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rv-gold hover:bg-rv-goldHover text-white text-xs font-bold transition-all shadow-sm"
                >
                  <PlayCircle className="w-4 h-4" />
                  <span>
                    {learningPath.progress_percent > 0 ? 'Continue Learning' : 'Start Level 1'}
                  </span>
                </button>
              </div>
            </div>

            {/* Progress Bar & Clean Course Metrics */}
            <div className="pt-4 border-t border-rv-beige/60 dark:border-rv-darkBorder space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-rv-brown dark:text-rv-darkText">
                    Overall Journey Progress
                  </span>
                  <span className="font-bold text-rv-gold">
                    {learningPath.progress_percent}% Complete
                  </span>
                </div>
                <div className="w-full h-2.5 bg-rv-beige/50 dark:bg-rv-darkSurface2 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-rv-gold transition-all duration-500 rounded-full"
                    style={{ width: `${learningPath.progress_percent}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl border border-rv-beige/70 dark:border-rv-darkBorder bg-rv-ivory/60 dark:bg-rv-darkBg/60">
                  <div className="text-[11px] font-semibold text-stone-500 dark:text-rv-darkMuted flex items-center gap-1.5">
                    <Trophy className="w-3.5 h-3.5 text-rv-gold" />
                    <span>Completed Levels</span>
                  </div>
                  <div className="text-base font-bold text-rv-brown dark:text-rv-darkText mt-0.5">
                    {learningPath.completed_levels ?? 0}{' '}
                    <span className="text-xs font-normal text-stone-500">
                      / {learningPath.total_levels ?? levels.length}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-rv-beige/70 dark:border-rv-darkBorder bg-rv-ivory/60 dark:bg-rv-darkBg/60">
                  <div className="text-[11px] font-semibold text-stone-500 dark:text-rv-darkMuted flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-rv-gold" />
                    <span>Completed Modules</span>
                  </div>
                  <div className="text-base font-bold text-rv-brown dark:text-rv-darkText mt-0.5">
                    {completedModulesCount}{' '}
                    <span className="text-xs font-normal text-stone-500">
                      / {learningPath.total_modules}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-rv-beige/70 dark:border-rv-darkBorder bg-rv-ivory/60 dark:bg-rv-darkBg/60">
                  <div className="text-[11px] font-semibold text-stone-500 dark:text-rv-darkMuted flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-rv-gold" />
                    <span>Lessons Done</span>
                  </div>
                  <div className="text-base font-bold text-rv-brown dark:text-rv-darkText mt-0.5">
                    {learningPath.completed_lessons}{' '}
                    <span className="text-xs font-normal text-stone-500">
                      / {learningPath.total_lessons}
                    </span>
                  </div>
                </div>

                <div className="p-3 rounded-xl border border-rv-beige/70 dark:border-rv-darkBorder bg-rv-ivory/60 dark:bg-rv-darkBg/60">
                  <div className="text-[11px] font-semibold text-stone-500 dark:text-rv-darkMuted flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-rv-gold" />
                    <span>Daily Pace</span>
                  </div>
                  <div className="text-base font-bold text-rv-brown dark:text-rv-darkText mt-0.5">
                    {learningPath.daily_time_minutes}{' '}
                    <span className="text-xs font-normal text-stone-500">min / day</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Progressive Level Selector Track */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-rv-brown dark:text-rv-darkMuted">
                Curriculum Levels
              </h3>
              <span className="text-xs text-stone-500 dark:text-rv-darkMuted">
                Complete lessons, exercises & assessments to unlock upcoming levels
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {levels.map((lvl) => {
                const isSelected = lvl.level_number === activeLevelObj?.level_number;
                const badge = getLevelBadgeStyle(lvl.unlock_status);
                const BadgeIcon = badge.icon;

                return (
                  <button
                    key={`${lvl.id}-${lvl.level_number}`}
                    type="button"
                    onClick={() => setSelectedLevelNum(lvl.level_number)}
                    className={`text-left p-4 rounded-2xl border transition-all space-y-2.5 ${
                      isSelected
                        ? 'border-rv-gold bg-white dark:bg-rv-darkSurface ring-2 ring-rv-gold/25 shadow-sm'
                        : lvl.is_unlocked
                        ? 'border-rv-beige dark:border-rv-darkBorder bg-white/80 dark:bg-rv-darkSurface/70 hover:border-rv-gold/50'
                        : 'border-rv-beige/60 dark:border-rv-darkBorder bg-rv-beige/20 dark:bg-rv-darkSurface/30 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-rv-gold">
                        Level {lvl.level_number} • {lvl.difficulty.replace('_', ' ')}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badge.cls}`}
                      >
                        <BadgeIcon className="w-3 h-3" />
                        <span>{badge.label}</span>
                      </span>
                    </div>

                    <div className="font-bold text-sm text-rv-brown dark:text-rv-darkText line-clamp-2">
                      {lvl.level_title}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-stone-500 dark:text-rv-darkMuted">
                        <span>
                          {lvl.completed_modules}/{lvl.total_modules} Modules
                        </span>
                        <span className="font-semibold">{lvl.progress_percent}%</span>
                      </div>
                      <div className="w-full h-1.5 bg-rv-beige/60 dark:bg-rv-darkSurface2 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            lvl.is_completed
                              ? 'bg-emerald-500'
                              : lvl.is_unlocked
                              ? 'bg-rv-gold'
                              : 'bg-stone-400'
                          }`}
                          style={{ width: `${lvl.progress_percent}%` }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Level Workspace */}
          {activeLevelObj && (
            <div className="space-y-5">
              {/* Level Detail Header Card */}
              <div className="bg-white dark:bg-rv-darkSurface border border-rv-beige dark:border-rv-darkBorder rounded-2xl p-6 shadow-sm space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-rv-gold/15 text-rv-gold">
                        {activeLevelObj.difficulty.replace('_', ' ')}
                      </span>
                      {!activeLevelObj.is_unlocked && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-stone-500 dark:text-rv-darkMuted">
                          <Lock className="w-3.5 h-3.5" />
                          Locked until Level {activeLevelObj.level_number - 1} is completed
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-rv-brown dark:text-rv-darkText">
                      {activeLevelObj.level_title}
                    </h3>
                    {activeLevelObj.description && (
                      <p className="text-xs text-stone-600 dark:text-rv-darkMuted leading-relaxed max-w-3xl">
                        {activeLevelObj.description}
                      </p>
                    )}
                  </div>

                  {activeLevelObj.is_completed && (
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/25 text-xs font-bold">
                        <CheckCircle2 className="w-4 h-4" />
                        Level Completed
                      </span>
                      {levels.some((l) => l.level_number === activeLevelObj.level_number + 1) && (
                        <button
                          onClick={() => setSelectedLevelNum(activeLevelObj.level_number + 1)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rv-gold hover:bg-rv-goldHover text-white text-xs font-bold transition-all"
                        >
                          <span>Go to Level {activeLevelObj.level_number + 1}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Prerequisites & Completion Criteria */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-rv-beige/60 dark:border-rv-darkBorder text-xs">
                  {activeLevelObj.prerequisites && activeLevelObj.prerequisites.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="font-bold text-rv-brown dark:text-rv-darkText flex items-center gap-1.5">
                        <Compass className="w-3.5 h-3.5 text-rv-gold" />
                        <span>Prerequisites</span>
                      </div>
                      <ul className="space-y-1 text-stone-600 dark:text-rv-darkMuted list-disc pl-4">
                        {activeLevelObj.prerequisites.map((pr, idx) => (
                          <li key={idx}>{pr}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {activeLevelObj.is_unlocked &&
                    !activeLevelObj.is_completed &&
                    activeLevelObj.missing_requirements &&
                    activeLevelObj.missing_requirements.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="font-bold text-rv-brown dark:text-rv-darkText flex items-center gap-1.5">
                          <ListChecks className="w-3.5 h-3.5 text-rv-gold" />
                          <span>Requirements to Unlock Level {activeLevelObj.level_number + 1}</span>
                        </div>
                        <ul className="space-y-1 text-stone-600 dark:text-rv-darkMuted list-disc pl-4">
                          {activeLevelObj.missing_requirements.slice(0, 4).map((req, idx) => (
                            <li key={idx}>{req}</li>
                          ))}
                          {activeLevelObj.missing_requirements.length > 4 && (
                            <li className="italic">
                              +{activeLevelObj.missing_requirements.length - 4} more item(s)
                            </li>
                          )}
                        </ul>
                      </div>
                    )}
                </div>
              </div>

              {/* Modules Inside Selected Level */}
              <div className="space-y-4">
                {activeLevelObj.modules.map((mod) => (
                  <ModuleRoadmapCard
                    key={mod.id}
                    module={mod}
                    pathId={learningPath.id}
                    activeLessonId={learningPath.last_accessed_lesson_id}
                    isLocked={!activeLevelObj.is_unlocked}
                    onTakeModuleAssessment={(m: ModuleResponse) => {
                      if (m.assessment) {
                        setAssessmentTarget({
                          type: 'module',
                          id: m.id,
                          label: `Module ${m.order_index + 1} Assessment`,
                          assessment: m.assessment,
                        });
                      }
                    }}
                  />
                ))}
              </div>

              {/* Level Completion Assessment Card */}
              {activeLevelObj.assessment && (
                <div
                  className={`rounded-2xl p-6 border shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    !activeLevelObj.is_unlocked
                      ? 'bg-rv-beige/20 dark:bg-rv-darkSurface/40 border-rv-beige dark:border-rv-darkBorder opacity-75'
                      : activeLevelObj.assessment_passed
                      ? 'bg-emerald-500/5 border-emerald-500/30 dark:bg-emerald-950/20'
                      : 'bg-rv-ivory dark:bg-rv-darkSurface border-rv-gold/40'
                  }`}
                >
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`p-3 rounded-xl shrink-0 ${
                        !activeLevelObj.is_unlocked
                          ? 'bg-stone-200 dark:bg-rv-darkSurface2 text-stone-400'
                          : activeLevelObj.assessment_passed
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-rv-gold/15 text-rv-gold'
                      }`}
                    >
                      {activeLevelObj.is_unlocked ? (
                        <Award className="w-6 h-6" />
                      ) : (
                        <Lock className="w-6 h-6" />
                      )}
                    </div>
                    <div className="space-y-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-rv-gold">
                        Level {activeLevelObj.level_number} Milestone Gate
                      </div>
                      <h4 className="text-base font-bold text-rv-brown dark:text-rv-darkText">
                        {activeLevelObj.assessment.title}
                      </h4>
                      <p className="text-xs text-stone-600 dark:text-rv-darkMuted">
                        {activeLevelObj.assessment_passed
                          ? `Passed with ${activeLevelObj.assessment_score ?? 100}%! Level ${
                              activeLevelObj.level_number + 1
                            } unlock criteria evaluated.`
                          : activeLevelObj.assessment.description ||
                            `Pass with >= ${activeLevelObj.assessment.passing_score}% to unlock the next level.`}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!activeLevelObj.is_unlocked}
                    onClick={() => {
                      if (activeLevelObj.assessment) {
                        setAssessmentTarget({
                          type: 'level',
                          id: activeLevelObj.id,
                          label: `Level ${activeLevelObj.level_number} Assessment`,
                          assessment: activeLevelObj.assessment,
                        });
                      }
                    }}
                    className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all shrink-0 ${
                      !activeLevelObj.is_unlocked
                        ? 'bg-stone-200 dark:bg-rv-darkSurface2 text-stone-400 cursor-not-allowed'
                        : activeLevelObj.assessment_passed
                        ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                        : 'bg-rv-gold hover:bg-rv-goldHover text-white shadow-sm'
                    }`}
                  >
                    {activeLevelObj.assessment_passed
                      ? 'Review / Retake Level Assessment'
                      : 'Take Level Assessment'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Next Level Preview & Continuous Curriculum Expansion */}
          {learningPath.can_expand_next_level && learningPath.next_level_preview && (
            <div
              className={`rounded-2xl p-6 border shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                allCurrentLevelsCompleted
                  ? 'bg-gradient-to-r from-rv-gold/15 via-rv-rose/10 to-rv-ivory dark:from-rv-gold/15 dark:via-rv-darkSurface dark:to-rv-darkSurface border-rv-gold/50'
                  : 'bg-white dark:bg-rv-darkSurface border-rv-beige dark:border-rv-darkBorder'
              }`}
            >
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rv-gold">
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {allCurrentLevelsCompleted
                      ? 'Ready for Your Next Level!'
                      : 'Next Level Preview'}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-rv-brown dark:text-rv-darkText">
                  {learningPath.next_level_preview.level_title}
                </h3>
                <p className="text-xs text-stone-600 dark:text-rv-darkMuted leading-relaxed">
                  {learningPath.next_level_preview.description}
                </p>
                {learningPath.next_level_preview.topics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {learningPath.next_level_preview.topics.map((t, i) => (
                      <span
                        key={i}
                        className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-rv-beige/50 dark:bg-rv-darkSurface2 text-rv-brown dark:text-rv-darkText"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={expanding}
                onClick={handleExpandJourney}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-rv-gold hover:bg-rv-goldHover disabled:opacity-50 text-white text-xs font-bold shadow-sm transition-all shrink-0"
              >
                <Sparkles className="w-4 h-4" />
                <span>
                  {expanding
                    ? 'Generating Next Level...'
                    : allCurrentLevelsCompleted
                    ? 'Continue Your Learning Journey'
                    : 'Explore Next Level'}
                </span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Customize / Generate Modal */}
      <GenerateLearningPathModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onGenerate={handleGeneratePath}
        isRegenerating={isRegenerating}
        loading={generating}
        repoId={selectedRepoId || undefined}
        repoName={currentRepo?.name}
      />

      {/* Module / Level Assessment Modal */}
      <AssessmentModal
        isOpen={assessmentTarget !== null}
        onClose={() => setAssessmentTarget(null)}
        assessment={assessmentTarget?.assessment || null}
        targetLabel={assessmentTarget?.label || 'Assessment'}
        onSubmitAnswers={handleSubmitAssessmentAnswers}
        onUnlockedNextLevel={(lvlNum) => setSelectedLevelNum(lvlNum)}
      />
    </div>
  );
};
