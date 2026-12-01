import React, { useEffect, useState, useCallback } from 'react';
import { Link, useNavigate, useOutletContext } from 'react-router-dom';
import { 
  FolderGit2, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Plus, 
  ArrowUpRight, 
  RefreshCw,
  FolderOpen,
  GraduationCap,
  PlayCircle,
  Sparkles,
  BookOpen,
  ChevronRight,
  Code2
} from 'lucide-react';
import { api } from '../services/api';
import { Repository, LearningPathResponse } from '../types';

interface DashboardPageProps {
  onOpenImport?: () => void;
  refreshTrigger?: number;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({ 
  onOpenImport, 
  refreshTrigger = 0 
}) => {
  const navigate = useNavigate();
  const outletContext = useOutletContext<{ onOpenImport?: () => void } | null>();

  const handleOpenImport = () => {
    if (outletContext?.onOpenImport) {
      outletContext.onOpenImport();
    } else if (onOpenImport) {
      onOpenImport();
    } else {
      const btn = document.querySelector('aside button');
      if (btn instanceof HTMLButtonElement) btn.click();
    }
  };

  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [learningPath, setLearningPath] = useState<LearningPathResponse | null>(null);
  const [activeRepo, setActiveRepo] = useState<Repository | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const repos = await api.getRepositories();
      // Sort by updated_at or created_at descending
      const sorted = [...repos].sort((a, b) => {
        const dateA = new Date(a.updated_at || a.created_at).getTime();
        const dateB = new Date(b.updated_at || b.created_at).getTime();
        return dateB - dateA;
      });
      setRepositories(sorted);

      // Find active learning path from ready repos
      let foundPath: LearningPathResponse | null = null;
      let matchedRepo: Repository | null = null;

      const readyRepos = sorted.filter(r => r.status === 'completed' || r.status === 'ready');
      for (const repo of readyRepos) {
        try {
          const path = await api.getRepositoryLearningPath(repo.id);
          if (path) {
            foundPath = path;
            matchedRepo = repo;
            break;
          }
        } catch {
          // ignore individual repo lookup failure
        }
      }

      setLearningPath(foundPath);
      setActiveRepo(matchedRepo || (readyRepos[0] ?? sorted[0] ?? null));
    } catch (err: any) {
      setError(err.message || 'Failed to load developer workspace data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshTrigger]);

  // Determine active module and next recommended lesson
  let activeModuleName = learningPath?.modules?.[0]?.title || 'Introduction';
  let nextLesson: { id: number; title: string; moduleId: number; moduleTitle: string } | null = null;

  if (learningPath && learningPath.modules) {
    for (const mod of learningPath.modules) {
      const incomplete = mod.lessons?.find((l) => !l.is_completed);
      if (incomplete) {
        activeModuleName = mod.title;
        nextLesson = {
          id: incomplete.id,
          title: incomplete.title,
          moduleId: mod.id,
          moduleTitle: mod.title,
        };
        break;
      }
    }

    // Fallback to first lesson or last accessed if all completed or none matched
    if (!nextLesson && learningPath.modules[0]?.lessons?.[0]) {
      const firstLesson = learningPath.modules[0].lessons[0];
      nextLesson = {
        id: learningPath.last_accessed_lesson_id || firstLesson.id,
        title: firstLesson.title,
        moduleId: learningPath.modules[0].id,
        moduleTitle: learningPath.modules[0].title,
      };
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'completed':
      case 'ready':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-400">
            <CheckCircle2 className="w-3 h-3" /> Ready
          </span>
        );
      case 'cloning':
      case 'processing':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400 animate-pulse">
            <RefreshCw className="w-3 h-3 animate-spin" /> {status.charAt(0).toUpperCase() + status.slice(1)}...
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-400">
            <AlertTriangle className="w-3 h-3" /> Failed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-400">
            <Clock className="w-3 h-3" /> {status.charAt(0).toUpperCase() + status.slice(1)}
          </span>
        );
    }
  };

  const formatDate = (dateStr?: string | null) => {
    if (!dateStr) return 'Recently';
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  if (loading && repositories.length === 0) {
    return (
      <div className="p-8 flex flex-col items-center justify-center min-h-[60vh] gap-3">
        <RefreshCw className="w-8 h-8 text-rv-gold animate-spin" />
        <p className="text-sm font-medium text-rv-brown/70 dark:text-rv-darkMuted">
          Loading developer workspace...
        </p>
      </div>
    );
  }

  return (
    <div className="p-6 md:p-8 space-y-8 max-w-7xl mx-auto">
      {/* 1. Welcome Section & Primary Action */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-rv-beige/70 dark:border-rv-darkBorder">
        <div className="space-y-1.5">
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-rv-brown dark:text-rv-darkText font-mono">
            RepoVanta
          </h1>
          <p className="text-base sm:text-lg font-medium text-rv-gold">
            Understand your codebase. See the bigger picture.
          </p>
          <p className="text-sm text-rv-brown/70 dark:text-rv-darkMuted max-w-2xl leading-relaxed">
            Import repositories, explore code architecture, and accelerate codebase understanding with personalized interactive roadmaps.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={fetchData}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-rv-beige dark:border-rv-darkBorder bg-white dark:bg-rv-darkSurface hover:bg-rv-beige/40 dark:hover:bg-rv-darkSurface2 text-xs font-semibold text-rv-brown dark:text-rv-darkText transition-all"
            title="Refresh workspace"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          
          <button
            onClick={handleOpenImport}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rv-gold hover:bg-rv-goldHover text-rv-ivory text-sm font-semibold shadow-sm transition-all active:scale-[0.98]"
            title="Import a new repository"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>Import Repository</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rv-rose/15 border border-rv-rose/30 text-rv-brown dark:text-rv-darkText text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rv-rose shrink-0" />
            <span>{error}</span>
          </div>
          <button
            onClick={fetchData}
            className="text-xs font-semibold text-rv-gold underline hover:no-underline"
          >
            Retry
          </button>
        </div>
      )}

      {/* 2. Learning Progress Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-rv-gold" />
            <h2 className="text-lg font-bold text-rv-brown dark:text-rv-darkText">
              Learning Progress
            </h2>
          </div>
          <Link
            to="/learning"
            className="text-xs font-semibold text-rv-gold hover:text-rv-goldHover flex items-center gap-1"
          >
            <span>Learning Dashboard</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {learningPath ? (
          <div className="p-6 rounded-2xl border border-rv-beige/80 dark:border-rv-darkBorder bg-white dark:bg-rv-darkSurface shadow-xs space-y-5">
            {/* Top row: Path title & Progress % */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rv-gold/15 text-rv-gold font-mono uppercase tracking-wider">
                    Active Roadmap
                  </span>
                  {learningPath.repository_type_display && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                      {learningPath.repository_type_display}
                    </span>
                  )}
                  <span className="text-xs font-mono text-rv-brown/60 dark:text-rv-darkMuted">
                    {learningPath.repository_name}
                  </span>
                </div>
                <h3 className="text-lg font-bold text-rv-brown dark:text-rv-darkText">
                  {learningPath.title}
                </h3>
              </div>

              <div className="text-right sm:text-right shrink-0">
                <div className="text-2xl font-bold font-mono text-rv-gold">
                  {learningPath.progress_percent}%
                </div>
                <div className="text-xs text-rv-brown/60 dark:text-rv-darkMuted">
                  {learningPath.completed_lessons} of {learningPath.total_lessons} lessons completed
                </div>
              </div>
            </div>

            {/* Visual Progress Bar */}
            <div className="space-y-1.5">
              <div className="w-full h-3 rounded-full bg-rv-beige/40 dark:bg-rv-darkSurface2 overflow-hidden p-0.5 border border-rv-beige/60 dark:border-rv-darkBorder">
                <div 
                  className="h-full rounded-full bg-gradient-to-r from-rv-gold to-amber-600 transition-all duration-500 ease-out"
                  style={{ width: `${Math.max(learningPath.progress_percent, 2)}%` }}
                />
              </div>
            </div>

            {/* Bottom row: Active module, next lesson & Continue action */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pt-2 border-t border-rv-beige/60 dark:border-rv-darkBorder">
              <div className="space-y-1">
                <div className="text-xs text-rv-brown/60 dark:text-rv-darkMuted">
                  Current Module: <strong className="text-rv-brown dark:text-rv-darkText font-medium">{activeModuleName}</strong>
                </div>
                {nextLesson && (
                  <div className="text-sm font-semibold text-rv-brown dark:text-rv-darkText flex items-center gap-1.5 truncate">
                    <BookOpen className="w-4 h-4 text-rv-gold shrink-0" />
                    <span>Next: {nextLesson.title}</span>
                  </div>
                )}
              </div>

              <div className="shrink-0">
                <Link
                  to={nextLesson ? `/learning/${learningPath.id}/lesson/${nextLesson.id}` : `/learning?repo=${learningPath.repository_id}`}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rv-gold hover:bg-rv-goldHover text-rv-ivory text-xs font-bold shadow-sm transition-all active:scale-[0.98]"
                >
                  <PlayCircle className="w-4 h-4 shrink-0" />
                  <span>Continue Learning</span>
                </Link>
              </div>
            </div>
          </div>
        ) : (
          /* Empty State for Learning Progress */
          <div className="p-6 sm:p-8 rounded-2xl border border-rv-beige/80 dark:border-rv-darkBorder bg-white dark:bg-rv-darkSurface shadow-xs flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-xl bg-rv-gold/15 flex items-center justify-center text-rv-gold shrink-0">
                <Sparkles className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-rv-brown dark:text-rv-darkText">
                  Personalized Codebase Learning
                </h3>
                <p className="text-xs sm:text-sm text-rv-brown/70 dark:text-rv-darkMuted max-w-xl leading-relaxed">
                  Generate structured learning roadmaps with repository-grounded lessons, practical exercises, and interactive quizzes to understand your codebase step-by-step.
                </p>
              </div>
            </div>

            <div className="shrink-0 w-full md:w-auto">
              <Link
                to={activeRepo ? `/learning?repo=${activeRepo.id}` : '/learning'}
                className="w-full md:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-rv-gold hover:bg-rv-goldHover text-rv-ivory text-xs font-bold shadow-sm transition-all active:scale-[0.98]"
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                <span>Generate Learning Path</span>
              </Link>
            </div>
          </div>
        )}
      </section>

      {/* 3. Recently Used Repositories Section */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FolderGit2 className="w-5 h-5 text-rv-gold" />
            <h2 className="text-lg font-bold text-rv-brown dark:text-rv-darkText">
              Recently Used Repositories
            </h2>
          </div>
          {repositories.length > 0 && (
            <Link
              to="/repositories"
              className="text-xs font-semibold text-rv-gold hover:text-rv-goldHover flex items-center gap-1"
            >
              <span>View all repositories ({repositories.length})</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>

        {repositories.length === 0 ? (
          /* Empty State for Repositories */
          <div className="p-12 rounded-2xl border-2 border-dashed border-rv-beige dark:border-rv-darkBorder bg-white/50 dark:bg-rv-darkSurface/50 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-rv-gold/15 flex items-center justify-center text-rv-gold">
              <FolderOpen className="w-8 h-8" />
            </div>
            <div className="max-w-md mx-auto space-y-1">
              <h3 className="text-base font-bold text-rv-brown dark:text-rv-darkText">
                No repositories imported yet
              </h3>
              <p className="text-xs text-rv-brown/70 dark:text-rv-darkMuted leading-relaxed">
                Import your first public GitHub repository to explore its architecture, parse AST symbols, and generate interactive learning roadmaps.
              </p>
            </div>
            <button
              onClick={handleOpenImport}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rv-gold hover:bg-rv-goldHover text-rv-ivory text-xs font-bold shadow-sm transition-all active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              <span>Import Your First Repository</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {repositories.slice(0, 6).map((repo) => (
              <div
                key={repo.id}
                className="p-5 rounded-2xl border border-rv-beige/80 dark:border-rv-darkBorder bg-white dark:bg-rv-darkSurface hover:border-rv-gold/60 transition-all shadow-xs flex flex-col justify-between gap-4 group"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-rv-brown/60 dark:text-rv-darkMuted truncate">
                        {repo.owner}
                      </p>
                      <h4 className="text-base font-bold text-rv-brown dark:text-rv-darkText truncate group-hover:text-rv-gold transition-colors">
                        {repo.name}
                      </h4>
                    </div>
                    <div className="shrink-0">
                      {getStatusBadge(repo.status)}
                    </div>
                  </div>

                  <p className="text-xs text-rv-brown/70 dark:text-rv-darkMuted line-clamp-2 leading-relaxed">
                    {repo.description || repo.url || 'No description provided.'}
                  </p>
                </div>

                <div className="pt-3 border-t border-rv-beige/60 dark:border-rv-darkBorder flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs text-rv-brown/60 dark:text-rv-darkMuted flex-wrap">
                    {repo.primary_language && (
                      <span className="px-2 py-0.5 rounded-md bg-rv-beige/40 dark:bg-rv-darkSurface2 text-rv-brown dark:text-rv-darkText font-mono font-medium text-[11px]">
                        {repo.primary_language}
                      </span>
                    )}
                    {repo.type_display_name && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 font-medium text-[11px] border border-amber-500/20">
                        {repo.type_display_name}
                      </span>
                    )}
                    <span className="text-[11px]">
                      {formatDate(repo.updated_at || repo.created_at)}
                    </span>
                  </div>

                  <Link
                    to={repo.status === 'completed' || repo.status === 'ready' ? `/explorer/${repo.id}` : `/repositories`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rv-beige/30 dark:bg-rv-darkSurface2 hover:bg-rv-gold hover:text-rv-ivory text-rv-brown dark:text-rv-darkText text-xs font-semibold transition-all shrink-0"
                    title={repo.status === 'completed' || repo.status === 'ready' ? 'Open in Code Explorer' : 'View Repository'}
                  >
                    <span>Open Repository</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
