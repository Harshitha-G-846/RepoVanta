import React, { useEffect, useState } from 'react';
import {
  Settings as SettingsIcon,
  Database,
  Bot,
  GraduationCap,
  FolderGit2,
  HardDrive,
  Shield,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Save,
  Trash2,
  Sparkles,
  Info,
  Sliders,
  Sun,
  Moon,
  Clock,
  Check,
} from 'lucide-react';
import { api } from '../services/api';
import {
  HealthStatus,
  UserPreferences,
  SystemInfoResponse,
  Repository,
  GoalOption,
  RepositoryLearningPreference,
} from '../types';
import { useTheme } from '../contexts/ThemeContext';

export const SettingsPage: React.FC = () => {
  const { theme, setTheme } = useTheme();

  // State
  const [preferences, setPreferences] = useState<UserPreferences>({
    appearance: {
      theme: 'dark',
      code_font_size: 'medium',
    },
    learning: {
      default_level: 'beginner',
      default_goal: 'complete',
      daily_time_minutes: 30,
    },
    ai_assistant: {
      model: 'openai/gpt-oss-120b',
      provider: 'Groq',
      status: 'ready',
      temperature: 0.2,
    },
    repository: {
      storage_path: 'backend/storage/repositories',
      retention_policy: 'keep_all',
      safety_policy: 'safe_ast_isolated_no_exec',
    },
  });

  const [systemInfo, setSystemInfo] = useState<SystemInfoResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [saving, setSaving] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState<boolean>(false);

  // Repository-specific curriculum preference states
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | 'global'>('global');
  const [repoPreference, setRepoPreference] = useState<RepositoryLearningPreference | null>(null);
  const [repoPrefLoading, setRepoPrefLoading] = useState<boolean>(false);
  const [allPurposeGoals, setAllPurposeGoals] = useState<Record<string, GoalOption[]>>({});
  const [selectedPurposeForDefault, setSelectedPurposeForDefault] = useState<string>('software_project');
  const [repoSaveSuccess, setRepoSaveSuccess] = useState<boolean>(false);

  // Fetch preferences & system info
  const loadData = async () => {
    try {
      setLoading(true);
      setErrorMsg(null);
      const [prefData, sysData, reposData, goalsData] = await Promise.all([
        api.getSettingsPreferences(),
        api.getSystemInfo(),
        api.getRepositories(),
        api.getLearningGoals(),
      ]);
      if (prefData?.preferences) {
        setPreferences(prefData.preferences);
      }
      setSystemInfo(sysData);
      if (reposData) {
        setRepositories(reposData);
      }
      if (goalsData?.purpose_goals) {
        setAllPurposeGoals(goalsData.purpose_goals);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load system preferences.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Handle repository selection in curriculum defaults
  const handleSelectRepository = async (repoValue: string) => {
    if (repoValue === 'global') {
      setSelectedRepoId('global');
      setRepoPreference(null);
      return;
    }
    const id = parseInt(repoValue, 10);
    if (isNaN(id)) return;
    setSelectedRepoId(id);
    try {
      setRepoPrefLoading(true);
      const pref = await api.getRepositoryLearningPreferences(id);
      setRepoPreference(pref);
    } catch (err: any) {
      console.error('Failed to load repository learning preferences:', err);
    } finally {
      setRepoPrefLoading(false);
    }
  };

  // Save repository-specific learning preferences
  const handleSaveRepoPreference = async () => {
    if (typeof selectedRepoId !== 'number' || !repoPreference) return;
    setSaving(true);
    setRepoSaveSuccess(false);
    setErrorMsg(null);
    try {
      const updated = await api.updateRepositoryLearningPreferences(selectedRepoId, {
        learning_goal: repoPreference.learning_goal,
        experience_level: repoPreference.experience_level,
        daily_time_minutes: repoPreference.daily_time_minutes,
      });
      setRepoPreference(updated);
      setRepoSaveSuccess(true);
      setTimeout(() => setRepoSaveSuccess(false), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save repository learning preferences.');
    } finally {
      setSaving(false);
    }
  };

  // Save Preferences (Global + Selected Repo if active)
  const handleSavePreferences = async () => {
    setSaving(true);
    setErrorMsg(null);
    setSaveSuccess(false);
    try {
      if (typeof selectedRepoId === 'number' && repoPreference) {
        const updated = await api.updateRepositoryLearningPreferences(selectedRepoId, {
          learning_goal: repoPreference.learning_goal,
          experience_level: repoPreference.experience_level,
          daily_time_minutes: repoPreference.daily_time_minutes,
        });
        setRepoPreference(updated);
      }
      const res = await api.updateSettingsPreferences(preferences);
      if (res?.preferences) {
        setPreferences(res.preferences);
      }
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 3000);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save preferences.');
    } finally {
      setSaving(false);
    }
  };

  // Reset local cache / storage
  const handleResetCache = () => {
    try {
      localStorage.removeItem('repovanta_sidebar_collapsed');
      localStorage.removeItem('repovanta_active_repo');
      setResetConfirmOpen(false);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (e) {
      console.error(e);
    }
  };

  const isDbConnected = systemInfo?.database?.status === 'connected';

  return (
    <div className="p-6 md:p-8 space-y-8 max-w-5xl mx-auto">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-rv-beige/70 dark:border-stone-800 pb-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-rv-gold/15 dark:bg-amber-500/15 text-rv-gold dark:text-amber-400">
              <SettingsIcon className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-rv-brown dark:text-rv-darkText font-mono">
              System Settings & Preferences
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-rv-brown/70 dark:text-rv-darkMuted">
            Manage learning defaults, AI model configuration, database health, and safety policies.
          </p>
        </div>

        <button
          onClick={handleSavePreferences}
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rv-gold hover:bg-amber-600 text-white font-bold text-xs shadow-sm transition-all disabled:opacity-50"
        >
          {saving ? (
            <>
              <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
              <span>Saving...</span>
            </>
          ) : saveSuccess ? (
            <>
              <Check className="w-3.5 h-3.5 text-white" />
              <span>Preferences Saved!</span>
            </>
          ) : (
            <>
              <Save className="w-3.5 h-3.5" />
              <span>Save Preferences</span>
            </>
          )}
        </button>
      </div>

      {/* Notifications */}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-300 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-300 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button onClick={() => setErrorMsg(null)} className="underline text-[11px]">
            Dismiss
          </button>
        </div>
      )}

      {saveSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>All configuration preferences updated and saved successfully.</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* =========================================================================
            Section A: Appearance & Theme
            ========================================================================= */}
        <div className="rounded-2xl border border-rv-beige/80 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-rv-beige/60 dark:border-stone-800 pb-3">
            <Sun className="w-4 h-4 text-rv-gold dark:text-amber-400" />
            <h2 className="text-sm font-bold text-rv-brown dark:text-rv-darkText">
              Appearance & Theme
            </h2>
          </div>
          <p className="text-xs text-rv-brown/70 dark:text-rv-darkMuted">
            Select your preferred interface color palette. Changes are saved and applied instantly across all views.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <button
              onClick={() => {
                setTheme('light');
                setPreferences((prev) => ({
                  ...prev,
                  appearance: { ...prev.appearance, theme: 'light' },
                }));
              }}
              className={`p-4 rounded-xl border-2 transition-all flex flex-col items-center gap-2.5 ${
                theme === 'light'
                  ? 'border-rv-gold bg-rv-beige/30 shadow-xs'
                  : 'border-rv-beige dark:border-stone-800 hover:border-rv-gold/50'
              }`}
            >
              <div className="w-9 h-9 rounded-full bg-[#FAF6F2] border border-[#DED1BD] shadow-inner flex items-center justify-center text-amber-600">
                <Sun className="w-4 h-4" />
              </div>
              <div className="text-center">
                <span className="text-xs font-bold text-rv-brown block">Soft Ivory</span>
                <span className="text-[10px] text-rv-brown/60">Light Mode</span>
              </div>
            </button>

            <button
              onClick={() => {
                setTheme('dark');
                setPreferences((prev) => ({
                  ...prev,
                  appearance: { ...prev.appearance, theme: 'dark' },
                }));
              }}
              className={`p-4 rounded-xl border-2 transition-all flex flex-col items-center gap-2.5 ${
                theme === 'dark'
                  ? 'border-rv-gold bg-rv-darkSurface2 shadow-xs'
                  : 'border-rv-beige dark:border-stone-800 hover:border-rv-gold/50'
              }`}
            >
              <div className="w-9 h-9 rounded-full bg-[#211A17] border border-[#4E3A32] shadow-inner flex items-center justify-center text-amber-400">
                <Moon className="w-4 h-4" />
              </div>
              <div className="text-center">
                <span className="text-xs font-bold text-rv-darkText block">Deep Brown</span>
                <span className="text-[10px] text-rv-darkMuted">Dark Mode</span>
              </div>
            </button>
          </div>
        </div>

        {/* =========================================================================
            Section B: Learning Preferences (Repository-Aware)
            ========================================================================= */}
        <div className="rounded-2xl border border-rv-beige/80 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-5 shadow-xs">
          <div className="flex items-center justify-between border-b border-rv-beige/60 dark:border-stone-800 pb-3">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-rv-gold dark:text-amber-400" />
              <h2 className="text-sm font-bold text-rv-brown dark:text-rv-darkText">
                Learning Curriculum Defaults
              </h2>
            </div>
            {repoSaveSuccess && (
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1 animate-in fade-in">
                <Check className="w-3.5 h-3.5" />
                Repo preferences saved!
              </span>
            )}
          </div>
          <p className="text-xs text-rv-brown/70 dark:text-rv-darkMuted">
            Configure learning curriculum preferences. Select a repository to customize purpose-adapted goals, or configure global defaults.
          </p>

          {/* Repository Target Selector */}
          <div className="space-y-1.5 p-3.5 rounded-xl bg-stone-50 dark:bg-stone-950/60 border border-stone-200 dark:border-stone-800">
            <label className="text-xs font-bold text-stone-700 dark:text-stone-300 flex items-center gap-1.5">
              <FolderGit2 className="w-3.5 h-3.5 text-rv-gold dark:text-amber-400" />
              <span>Target Repository or Scope</span>
            </label>
            <select
              value={selectedRepoId}
              onChange={(e) => handleSelectRepository(e.target.value)}
              className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-1 focus:ring-rv-gold"
            >
              <option value="global">Global Defaults (All Repositories)</option>
              {repositories.map((repo) => (
                <option key={repo.id} value={repo.id}>
                  {repo.name} ({repo.custom_type || repo.repository_type || 'software_project'})
                </option>
              ))}
            </select>
          </div>

          {/* If GLOBAL defaults is selected */}
          {selectedRepoId === 'global' ? (
            <div className="space-y-4 pt-1">
              {/* Experience Level */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Default Experience Level
                </label>
                <select
                  value={preferences.learning?.default_level || 'beginner'}
                  onChange={(e) =>
                    setPreferences((prev) => ({
                      ...prev,
                      learning: { ...prev.learning, default_level: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                >
                  <option value="beginner">Beginner (Foundations, analogies & gentle pace)</option>
                  <option value="intermediate">Intermediate (Deep code mechanics & API flows)</option>
                  <option value="advanced">Advanced (Architecture, optimizations & security)</option>
                </select>
              </div>

              {/* Purpose-Aware Default Learning Goals */}
              <div className="p-4 rounded-xl border border-amber-200/60 dark:border-amber-900/40 bg-amber-50/40 dark:bg-amber-950/20 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-rv-gold dark:text-amber-400" />
                    Purpose-Aware Default Learning Goals
                  </span>
                  <span className="text-[10px] text-amber-800/80 dark:text-amber-400/80">
                    Adapts to repository purpose
                  </span>
                </div>
                <p className="text-[11px] text-stone-600 dark:text-stone-400">
                  Select a repository purpose category to preview and configure its default curriculum goal:
                </p>

                {/* Purpose Category Selector */}
                <select
                  value={selectedPurposeForDefault}
                  onChange={(e) => setSelectedPurposeForDefault(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-amber-300/80 dark:border-amber-800 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
                >
                  <option value="software_project">Software Application / Project</option>
                  <option value="dsa_collection">Algorithm & Data Structure Collection</option>
                  <option value="educational_resource">Educational / Tutorial Resource</option>
                  <option value="library_framework">Library / Framework</option>
                  <option value="documentation">Documentation / Knowledge Base</option>
                  <option value="research_dataset">Dataset / Research Repository</option>
                  <option value="developer_tool">Developer Tool / CLI</option>
                  <option value="general_other">Other / General Repository</option>
                </select>

                {/* Goal for this Purpose */}
                <div className="space-y-1.5 pt-1">
                  <label className="text-[11px] font-semibold text-stone-700 dark:text-stone-300">
                    Default Goal for Selected Purpose:
                  </label>
                  <select
                    value={
                      preferences.learning?.purpose_goals?.[selectedPurposeForDefault] ||
                      (selectedPurposeForDefault === 'software_project' ? preferences.learning?.default_goal || 'architecture' : 'complete')
                    }
                    onChange={(e) => {
                      const newGoal = e.target.value;
                      setPreferences((prev) => {
                        const currentPurposeGoals = prev.learning?.purpose_goals || {};
                        return {
                          ...prev,
                          learning: {
                            ...prev.learning,
                            default_goal: selectedPurposeForDefault === 'software_project' ? newGoal : prev.learning.default_goal,
                            purpose_goals: {
                              ...currentPurposeGoals,
                              [selectedPurposeForDefault]: newGoal,
                            },
                          },
                        };
                      });
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
                  >
                    {(allPurposeGoals[selectedPurposeForDefault] || []).map((g) => (
                      <option key={g.key} value={g.key}>
                        {g.label} – {g.description}
                      </option>
                    ))}
                    {(!allPurposeGoals[selectedPurposeForDefault] || allPurposeGoals[selectedPurposeForDefault].length === 0) && (
                      <option value="complete">Complete Mastery</option>
                    )}
                  </select>
                </div>
              </div>

              {/* Daily Commitment */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-stone-400" />
                  <span>Daily Study Commitment</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {[15, 30, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() =>
                        setPreferences((prev) => ({
                          ...prev,
                          learning: { ...prev.learning, daily_time_minutes: mins },
                        }))
                      }
                      className={`py-2 text-xs font-semibold rounded-lg border transition-all ${
                        preferences.learning?.daily_time_minutes === mins
                          ? 'border-rv-gold bg-rv-gold/15 text-rv-gold dark:text-amber-400'
                          : 'border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {mins} mins/day
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* If SPECIFIC repository is selected */
            <div className="space-y-4 pt-1">
              {repoPrefLoading ? (
                <div className="py-8 flex flex-col items-center justify-center gap-2 text-stone-500">
                  <RefreshCw className="w-5 h-5 animate-spin text-rv-gold" />
                  <span className="text-xs">Loading repository learning preferences...</span>
                </div>
              ) : repoPreference ? (
                <div className="space-y-4">
                  {/* Repository Purpose Banner */}
                  <div className="p-4 rounded-xl border border-amber-300/60 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-stone-700 dark:text-stone-300">
                          Repository Purpose:
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400 flex items-center gap-1">
                          <Sparkles className="w-3 h-3" />
                          {repoPreference.type_display_name}
                        </span>
                      </div>
                      <span className="text-[10px] font-semibold text-stone-500 dark:text-stone-400">
                        {repoPreference.is_custom_override ? 'Custom Override Active' : 'Automatic Detection'}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-600 dark:text-stone-400 leading-relaxed">
                      Learning goals for this repository are automatically adapted to its detected purpose: <strong>{repoPreference.type_display_name}</strong>.
                    </p>
                  </div>

                  {/* Experience Level for this repo */}
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                      Experience Level for {repoPreference.repository_name}
                    </label>
                    <select
                      value={repoPreference.experience_level || 'beginner'}
                      onChange={(e) =>
                        setRepoPreference((prev) =>
                          prev ? { ...prev, experience_level: e.target.value } : null
                        )
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-950 text-stone-900 dark:text-stone-100"
                    >
                      <option value="beginner">Beginner (Foundations, analogies & gentle pace)</option>
                      <option value="intermediate">Intermediate (Deep code mechanics & API flows)</option>
                      <option value="advanced">Advanced (Architecture, optimizations & security)</option>
                    </select>
                  </div>

                  {/* Repository-Specific Purpose-Adapted Learning Goal */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-rv-gold" />
                      <span>Curriculum Learning Goal ({repoPreference.type_display_name})</span>
                    </label>
                    <div className="space-y-2">
                      {repoPreference.available_goals.map((goal) => {
                        const isSelected = repoPreference.learning_goal === goal.key;
                        return (
                          <div
                            key={goal.key}
                            onClick={() =>
                              setRepoPreference((prev) =>
                                prev ? { ...prev, learning_goal: goal.key } : null
                              )
                            }
                            className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-3 ${
                              isSelected
                                ? 'border-amber-500 bg-amber-50/50 dark:bg-amber-950/20 ring-1 ring-amber-500/40'
                                : 'border-stone-200 dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700 bg-white dark:bg-stone-900'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-xs text-stone-900 dark:text-stone-100">
                                {goal.label}
                              </div>
                              <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5 leading-snug">
                                {goal.description}
                              </p>
                            </div>
                            {isSelected && (
                              <CheckCircle2 className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Daily Commitment for this repo */}
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-stone-400" />
                      <span>Daily Study Commitment</span>
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {[15, 30, 60].map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() =>
                            setRepoPreference((prev) =>
                              prev ? { ...prev, daily_time_minutes: mins } : null
                            )
                          }
                          className={`py-2 text-xs font-semibold rounded-lg border transition-all ${
                            repoPreference.daily_time_minutes === mins
                              ? 'border-rv-gold bg-rv-gold/15 text-rv-gold dark:text-amber-400'
                              : 'border-stone-200 dark:border-stone-700 hover:bg-stone-50 dark:hover:bg-stone-800 text-stone-700 dark:text-stone-300'
                          }`}
                        >
                          {mins} mins/day
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quick Save for this Repository */}
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={handleSaveRepoPreference}
                      disabled={saving}
                      className="px-4 py-2 text-xs font-bold rounded-xl bg-rv-gold text-white hover:bg-rv-gold/90 transition-all flex items-center gap-1.5 shadow-xs disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Preferences for {repoPreference.repository_name}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 text-xs text-stone-500 text-center">
                  Select a repository above to view and configure its learning preferences.
                </div>
              )}
            </div>
          )}
        </div>

        {/* =========================================================================
            Section C: AI Assistant Preferences
            ========================================================================= */}
        <div className="rounded-2xl border border-rv-beige/80 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-rv-beige/60 dark:border-stone-800 pb-3">
            <Bot className="w-4 h-4 text-rv-gold dark:text-amber-400" />
            <h2 className="text-sm font-bold text-rv-brown dark:text-rv-darkText">
              AI Assistant & LLM Configuration
            </h2>
          </div>
          <p className="text-xs text-rv-brown/70 dark:text-rv-darkMuted">
            Review Groq model integration and grounded retrieval settings.
          </p>

          <div className="space-y-3 pt-1">
            <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-950/50 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-600 dark:text-stone-400">Configured Model</span>
                <span className="font-mono font-bold text-rv-gold dark:text-amber-400">
                  {systemInfo?.ai_assistant?.configured_model || 'openai/gpt-oss-120b'}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-600 dark:text-stone-400">Provider</span>
                <span className="text-stone-800 dark:text-stone-200">Groq Cloud (Ultra-Fast Inference)</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-600 dark:text-stone-400">API Key Status</span>
                {systemInfo?.ai_assistant?.api_key_configured ? (
                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Configured & Active
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-bold">
                    <AlertTriangle className="w-3.5 h-3.5" /> Key Missing in .env
                  </span>
                )}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-blue-50/70 dark:bg-blue-950/20 border border-blue-200/70 dark:border-blue-900/40 text-xs text-blue-900 dark:text-blue-200 space-y-1">
              <span className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Security & Zero-Exposure Guarantee
              </span>
              <p className="leading-relaxed text-[11px]">
                API tokens and credentials are never transmitted to the browser or stored in client memory. All requests are proxied securely through the backend with secret redaction active.
              </p>
            </div>
          </div>
        </div>

        {/* =========================================================================
            Section D: Repository Preferences & Safety Policy
            ========================================================================= */}
        <div className="rounded-2xl border border-rv-beige/80 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-rv-beige/60 dark:border-stone-800 pb-3">
            <FolderGit2 className="w-4 h-4 text-rv-gold dark:text-amber-400" />
            <h2 className="text-sm font-bold text-rv-brown dark:text-rv-darkText">
              Repository Storage & Safety Policy
            </h2>
          </div>
          <p className="text-xs text-rv-brown/70 dark:text-rv-darkMuted">
            Review how imported repositories and code symbols are stored and analyzed.
          </p>

          <div className="space-y-3 pt-1">
            <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-950/50 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-stone-600 dark:text-stone-400 font-semibold">Storage Location</span>
                <span className="font-mono text-stone-800 dark:text-stone-200">backend/storage/repositories</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-600 dark:text-stone-400 font-semibold">Execution Isolation</span>
                <span className="text-emerald-700 dark:text-emerald-400 font-bold">Safe AST (No Exec)</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-600 dark:text-stone-400 font-semibold">Secret Masking</span>
                <span className="text-stone-800 dark:text-stone-200">Active High-Entropy Scanner</span>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-900/40 text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <span className="font-bold flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                Zero Untrusted Execution Guarantee
              </span>
              <p className="leading-relaxed text-[11px]">
                RepoVanta parses repository code via AST and static analysis only. Cloned repositories and interactive coding exercises are evaluated safely without arbitrary subshell or <code className="font-mono">exec()</code> execution.
              </p>
            </div>
          </div>
        </div>

        {/* =========================================================================
            Section E: Database & System Diagnostics
            ========================================================================= */}
        <div className="rounded-2xl border border-rv-beige/80 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4 shadow-xs">
          <div className="flex items-center justify-between border-b border-rv-beige/60 dark:border-stone-800 pb-3">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-rv-gold dark:text-amber-400" />
              <h2 className="text-sm font-bold text-rv-brown dark:text-rv-darkText">
                Database Diagnostics
              </h2>
            </div>
            <button
              onClick={loadData}
              disabled={loading}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg border border-stone-200 dark:border-stone-700 text-xs text-stone-700 dark:text-stone-300 hover:bg-stone-50 dark:hover:bg-stone-800 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Ping</span>
            </button>
          </div>

          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-950/50 text-xs">
              <div>
                <p className="font-bold text-stone-800 dark:text-stone-200">
                  MySQL Status: {isDbConnected ? 'Connected' : 'Offline'}
                </p>
                <p className="text-[11px] text-stone-500">
                  Database <span className="font-mono text-rv-gold">repovanta</span> on port 3306
                </p>
              </div>
              {isDbConnected ? (
                <span className="flex items-center gap-1 px-3 py-1 rounded-full font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Healthy
                </span>
              ) : (
                <span className="flex items-center gap-1 px-3 py-1 rounded-full font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-400">
                  <AlertTriangle className="w-3.5 h-3.5" /> Disconnected
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-3 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/30 dark:bg-stone-900/30">
                <span className="text-stone-500 block text-[11px]">Total Repositories</span>
                <span className="font-bold text-base text-stone-900 dark:text-stone-100">
                  {systemInfo?.database?.total_repositories ?? 0}
                </span>
              </div>
              <div className="p-3 rounded-lg border border-stone-200 dark:border-stone-800 bg-stone-50/30 dark:bg-stone-900/30">
                <span className="text-stone-500 block text-[11px]">Platform Version</span>
                <span className="font-bold text-base text-stone-900 dark:text-stone-100 font-mono">
                  {systemInfo?.version || 'v0.1.0'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* =========================================================================
            Section F: Data & Privacy
            ========================================================================= */}
        <div className="rounded-2xl border border-rv-beige/80 dark:border-stone-800 bg-white dark:bg-stone-900 p-6 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 border-b border-rv-beige/60 dark:border-stone-800 pb-3">
            <HardDrive className="w-4 h-4 text-rv-gold dark:text-amber-400" />
            <h2 className="text-sm font-bold text-rv-brown dark:text-rv-darkText">
              Local Storage & Privacy
            </h2>
          </div>
          <p className="text-xs text-rv-brown/70 dark:text-rv-darkMuted">
            Manage browser-cached session state, sidebar preferences, and active repository filters.
          </p>

          <div className="space-y-3 pt-1">
            <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-950/50 space-y-1.5 text-xs text-stone-700 dark:text-stone-300">
              <span className="font-semibold block">Browser LocalStorage Keys:</span>
              <ul className="list-disc list-inside space-y-1 text-[11px] font-mono text-stone-500 dark:text-stone-400">
                <li>repovanta_theme</li>
                <li>repovanta_sidebar_collapsed</li>
                <li>repovanta_active_repo</li>
              </ul>
            </div>

            <div className="pt-2">
              <button
                onClick={() => setResetConfirmOpen(true)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-900/70 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Local Client Cache</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Confirmation Modal for Resetting Cache */}
      {resetConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 animate-in fade-in">
          <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl max-w-sm w-full p-6 space-y-4 shadow-xl">
            <div className="space-y-1.5">
              <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600" />
                Clear Local Session Cache?
              </h3>
              <p className="text-xs text-stone-500 leading-relaxed">
                This will reset your sidebar collapse state and remembered active repository. Cloned repositories and MySQL data will NOT be affected.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setResetConfirmOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold border border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                Cancel
              </button>
              <button
                onClick={handleResetCache}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white"
              >
                Clear Cache
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
