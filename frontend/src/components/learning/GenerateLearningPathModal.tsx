import React, { useState, useEffect } from 'react';
import {
  X,
  GraduationCap,
  Sparkles,
  Compass,
  Clock,
  Layers,
  Server,
  Layout,
  Brain,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  Binary,
  Package,
  BookOpen,
  Database,
  Terminal,
  FolderGit2
} from 'lucide-react';
import {
  LearningPathGenerateInput,
  RepositoryClassificationResponse,
  CanonicalRepositoryType,
  GoalOption,
} from '../../types';
import { api } from '../../services/api';

interface GenerateLearningPathModalProps {
  isOpen: boolean;
  onClose: () => void;
  onGenerate: (input: LearningPathGenerateInput) => Promise<void>;
  isRegenerating?: boolean;
  loading?: boolean;
  repoId?: number;
  repoName?: string;
}

const CANONICAL_TYPE_OPTIONS: Array<{
  id: string;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'software_project',
    label: 'Software Application / Project',
    desc: 'Application overview, architecture, frontend/backend, database, and services.',
    icon: Layers,
  },
  {
    id: 'dsa_collection',
    label: 'Algorithm & Data Structure Collection',
    desc: 'Topic-oriented DSA curriculum with Big-O complexity, logic walkthroughs, and problem solving.',
    icon: Binary,
  },
  {
    id: 'educational_resource',
    label: 'Educational / Tutorial Resource',
    desc: 'Progressive tutorials, guided lessons, and conceptual programming exercises.',
    icon: GraduationCap,
  },
  {
    id: 'library_framework',
    label: 'Library / Framework',
    desc: 'Public APIs, package installation, primary classes, usage patterns, and extensibility.',
    icon: Package,
  },
  {
    id: 'documentation',
    label: 'Documentation / Knowledge Base',
    desc: 'Technical references, architectural guides, and subject-matter documentation.',
    icon: BookOpen,
  },
  {
    id: 'research_dataset',
    label: 'Dataset / Research Repository',
    desc: 'Research objectives, dataset preparation, computational models, and experimental evaluation.',
    icon: Database,
  },
  {
    id: 'developer_tool',
    label: 'Developer Tool / CLI',
    desc: 'Command-line execution, arguments, flags, internal utility engines, and workflow automation.',
    icon: Terminal,
  },
  {
    id: 'general_other',
    label: 'Other / General Repository',
    desc: 'Structural walkthrough and foundational codebase exploration.',
    icon: FolderGit2,
  },
];

export const GenerateLearningPathModal: React.FC<GenerateLearningPathModalProps> = ({
  isOpen,
  onClose,
  onGenerate,
  isRegenerating = false,
  loading = false,
  repoId,
  repoName,
}) => {
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [goal, setGoal] = useState<string>('complete');
  const [dailyTime, setDailyTime] = useState<number>(30);

  // Classification State
  const [classification, setClassification] = useState<RepositoryClassificationResponse | null>(null);
  const [classLoading, setClassLoading] = useState<boolean>(false);
  const [selectedType, setSelectedType] = useState<string>('software_project');

  // Goals State
  const [availableGoals, setAvailableGoals] = useState<GoalOption[]>([]);
  const [goalsLoading, setGoalsLoading] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen && repoId) {
      const loadInitial = async () => {
        try {
          setClassLoading(true);
          const [classData, prefData] = await Promise.all([
            api.getRepositoryClassification(repoId).catch(() => null),
            api.getRepositoryLearningPreferences(repoId).catch(() => null),
          ]);

          if (classData) {
            setClassification(classData);
            const effType = classData.effective_type || classData.detected_type || 'software_project';
            setSelectedType(effType);
          }

          if (prefData) {
            if (prefData.experience_level) setLevel(prefData.experience_level as any);
            if (prefData.daily_time_minutes) setDailyTime(prefData.daily_time_minutes);
            if (prefData.available_goals && prefData.available_goals.length > 0) {
              setAvailableGoals(prefData.available_goals);
              setGoal(prefData.learning_goal || prefData.available_goals[0].key);
            }
          } else if (classData) {
            // Load goals for detected type if no preference saved
            const effType = classData.effective_type || classData.detected_type || 'software_project';
            const res = await api.getLearningGoals(effType).catch(() => null);
            if (res?.goals && res.goals.length > 0) {
              setAvailableGoals(res.goals);
              setGoal(res.goals[0].key);
            }
          }
        } catch (err) {
          console.warn('Could not load repository classification or preferences', err);
        } finally {
          setClassLoading(false);
        }
      };
      loadInitial();
    }
  }, [isOpen, repoId]);

  const handleSelectType = async (typeId: string) => {
    setSelectedType(typeId);
    try {
      setGoalsLoading(true);
      const res = await api.getLearningGoals(typeId);
      if (res?.goals && res.goals.length > 0) {
        setAvailableGoals(res.goals);
        if (!res.goals.some((g) => g.key === goal)) {
          setGoal(res.goals[0].key);
        }
      }
    } catch (err) {
      console.warn('Could not load goals for selected type', err);
    } finally {
      setGoalsLoading(false);
    }
  };

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGenerate({
      experience_level: level,
      learning_goal: goal,
      daily_time_minutes: dailyTime,
      repository_type: selectedType,
      regenerate: isRegenerating,
    });
  };

  const experienceLevels = [
    {
      value: 'beginner',
      label: 'Beginner',
      desc: 'Plain language explanations, step-by-step fundamentals, and foundational analogies.',
    },
    {
      value: 'intermediate',
      label: 'Intermediate',
      desc: 'Focus on architectural patterns, service separation, domain logic, and trade-offs.',
    },
    {
      value: 'advanced',
      label: 'Advanced',
      desc: 'Deep dive into performance, security boundaries, concurrency, and refactoring.',
    },
  ];

  const goals = [
    {
      value: 'complete',
      label: 'Complete Repository Understanding',
      desc: 'End-to-end curriculum from foundational principles through key components to extensions.',
      icon: Compass,
    },
    {
      value: 'architecture',
      label: 'Architecture & System Design',
      desc: 'Module topology, entry points, system boundaries, and structural organization.',
      icon: Layers,
    },
    {
      value: 'backend',
      label: 'Core Logic & Algorithms',
      desc: 'Domain services, algorithmic functions, data structures, and implementation rules.',
      icon: Server,
    },
    {
      value: 'ai_ml',
      label: 'Advanced Topics & Optimization',
      desc: 'Optimization techniques, computational pipelines, and complex execution patterns.',
      icon: Brain,
    },
  ];

  const timeOptions = [
    { value: 15, label: '15 min / day', desc: 'Bite-sized quick lessons' },
    { value: 30, label: '30 min / day', desc: 'Balanced deep dive (Recommended)' },
    { value: 60, label: '60 min / day', desc: 'Intensive immersion' },
  ];

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-stone-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150">
      <div
        className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-950/40">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-xl">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-stone-900 dark:text-stone-100 text-lg">
                {isRegenerating ? 'Customize & Regenerate Learning Path' : 'Generate Personalized Learning Path'}
              </h3>
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {repoName ? `Adaptive curriculum for ${repoName}` : 'Tailor lesson difficulty, curriculum goals, and daily time.'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={loading}
            className="p-1.5 rounded-lg text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Regeneration Warning Banner */}
          {isRegenerating && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-amber-900 dark:text-amber-200 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <strong className="font-bold block mb-0.5">Confirmation Required: Replace Existing Learning Path</strong>
                An active learning path already exists for this repository. Generating will replace the current roadmap with a new curriculum adapted to your selected purpose.
              </div>
            </div>
          )}

          {/* 1. Repository Purpose Detection & Selection */}
          <div className="space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              1. Repository Purpose Detection
            </label>

            {classification && (
              <div className="p-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-950/40 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-stone-600 dark:text-stone-300">
                      Detected Purpose:
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      {classification.type_display_name}
                    </span>
                  </div>
                  <span className="text-[11px] font-mono font-semibold text-stone-500 dark:text-stone-400">
                    Confidence: {Math.round(classification.confidence * 100)}%
                  </span>
                </div>

                <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed italic">
                  "{classification.explanation}"
                </p>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
                Curriculum Mode:
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {CANONICAL_TYPE_OPTIONS.map((t) => {
                  const isSelected = selectedType === t.id;
                  const Icon = t.icon;
                  return (
                    <div
                      key={t.id}
                      onClick={() => handleSelectType(t.id)}
                      className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start gap-2.5 ${
                        isSelected
                          ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20 ring-1 ring-amber-500/40'
                          : 'border-stone-200 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700 bg-white dark:bg-stone-900'
                      }`}
                    >
                      <div className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${isSelected ? 'bg-amber-500/20 text-amber-600' : 'bg-stone-100 dark:bg-stone-800 text-stone-500'}`}>
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-xs text-stone-900 dark:text-stone-100 truncate">
                          {t.label}
                        </div>
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 line-clamp-1 leading-snug">
                          {t.desc}
                        </p>
                      </div>
                      {isSelected && <CheckCircle2 className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 ml-auto" />}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. Experience Level */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-2">
              2. Your Experience Level
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {experienceLevels.map((lvl) => {
                const isSelected = level === lvl.value;
                return (
                  <div
                    key={lvl.value}
                    onClick={() => setLevel(lvl.value as any)}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                      isSelected
                        ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20 ring-1 ring-amber-500/40'
                        : 'border-stone-200 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700 bg-white dark:bg-stone-900'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-bold text-sm text-stone-900 dark:text-stone-100">{lvl.label}</span>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
                    </div>
                    <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">{lvl.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. Learning Goal */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                3. What is your primary learning goal?
              </label>
              {availableGoals.length > 0 && (
                <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium">
                  Adapted to {CANONICAL_TYPE_OPTIONS.find((t) => t.id === selectedType)?.label || selectedType}
                </span>
              )}
            </div>

            <div className="space-y-2">
              {goalsLoading ? (
                <div className="p-4 text-xs text-stone-500 text-center flex items-center justify-center gap-2">
                  <Sparkles className="w-4 h-4 animate-spin text-amber-500" />
                  <span>Loading goals for selected curriculum mode...</span>
                </div>
              ) : availableGoals.length > 0 ? (
                availableGoals.map((g) => {
                  const isSelected = goal === g.key;
                  return (
                    <div
                      key={g.key}
                      onClick={() => setGoal(g.key)}
                      className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20 ring-1 ring-amber-500/40'
                          : 'border-stone-200 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700 bg-white dark:bg-stone-900'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`p-2 rounded-lg ${
                            isSelected ? 'bg-amber-500/20 text-amber-600' : 'bg-stone-100 dark:bg-stone-800 text-stone-500'
                          }`}
                        >
                          <Compass className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-bold text-sm text-stone-900 dark:text-stone-100">{g.label}</div>
                          <p className="text-xs text-stone-500 dark:text-stone-400">{g.description}</p>
                        </div>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />}
                    </div>
                  );
                })
              ) : (
                goals.map((g) => {
                  const isSelected = goal === g.value;
                  const Icon = g.icon;
                  return (
                    <div
                      key={g.value}
                      onClick={() => setGoal(g.value)}
                      className={`p-3 rounded-xl border cursor-pointer transition-all flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20 ring-1 ring-amber-500/40'
                          : 'border-stone-200 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700 bg-white dark:bg-stone-900'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-lg ${isSelected ? 'bg-amber-500/20 text-amber-600' : 'bg-stone-100 dark:bg-stone-800 text-stone-500'}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="font-bold text-sm text-stone-900 dark:text-stone-100">{g.label}</div>
                          <p className="text-xs text-stone-500 dark:text-stone-400">{g.desc}</p>
                        </div>
                      </div>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* 4. Daily Study Time */}
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400 mb-2">
              4. Daily Available Time
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {timeOptions.map((t) => {
                const isSelected = dailyTime === t.value;
                return (
                  <div
                    key={t.value}
                    onClick={() => setDailyTime(t.value)}
                    className={`p-3.5 rounded-xl border cursor-pointer transition-all ${
                      isSelected
                        ? 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20 ring-1 ring-amber-500/40'
                        : 'border-stone-200 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700 bg-white dark:bg-stone-900'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Clock className="w-3.5 h-3.5 text-stone-400" />
                      <span className="font-bold text-sm text-stone-900 dark:text-stone-100">{t.label}</span>
                    </div>
                    <p className="text-xs text-stone-500 dark:text-stone-400">{t.desc}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Footer actions */}
          <div className="pt-4 border-t border-stone-200 dark:border-stone-800 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-sm font-medium text-stone-700 dark:text-stone-300 bg-stone-100 dark:bg-stone-800 rounded-lg hover:bg-stone-200 dark:hover:bg-stone-700 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-amber-600 hover:bg-amber-700 rounded-lg shadow-sm transition-all disabled:opacity-50"
            >
              {loading ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white" />
                  <span>Synthesizing Learning Path...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>{isRegenerating ? 'Confirm & Regenerate Path' : 'Generate Learning Path'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
