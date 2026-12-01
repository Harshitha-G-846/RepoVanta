import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { 
  FolderGit2, 
  Trash2, 
  ExternalLink, 
  RefreshCw, 
  Plus, 
  CheckCircle2, 
  Clock, 
  AlertTriangle,
  FolderOpen,
  Calendar,
  Layers,
  FileCode2,
  Files,
  Tag
} from 'lucide-react';
import { api } from '../services/api';
import { Repository } from '../types';

interface RepositoriesPageProps {
  onOpenImport: () => void;
  refreshTrigger: number;
}

export const RepositoriesPage: React.FC<RepositoriesPageProps> = ({ 
  onOpenImport,
  refreshTrigger 
}) => {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const fetchRepositories = async () => {
    try {
      setError(null);
      const data = await api.getRepositories();
      setRepos(data);
    } catch (err: any) {
      setError(err.message || 'Failed to load repositories.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRepositories();
  }, [refreshTrigger]);

  // Polling when any repository is cloning or processing
  useEffect(() => {
    const hasActiveProcessing = repos.some((r) =>
      ['pending', 'cloning', 'processing', 'scanning', 'indexing'].includes(r.status)
    );

    if (!hasActiveProcessing) return;

    const interval = setInterval(() => {
      fetchRepositories();
    }, 2500);

    return () => clearInterval(interval);
  }, [repos]);

  const handleDelete = async (id: number, name: string) => {
    if (!window.confirm(`Are you sure you want to delete repository "${name}"? This removes its cloned files and database records.`)) {
      return;
    }
    try {
      setDeletingId(id);
      await api.deleteRepository(id);
      setRepos((prev) => prev.filter((r) => r.id !== id));
    } catch (err: any) {
      alert(`Error deleting repository: ${err.message}`);
    } finally {
      setDeletingId(null);
    }
  };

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

  return (
    <div className="p-6 md:p-8 space-y-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-rv-beige/70 dark:border-rv-darkBorder">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-rv-brown dark:text-rv-darkText font-mono">
            My Repositories
          </h1>
          <p className="text-sm text-rv-brown/70 dark:text-rv-darkMuted mt-1">
            Manage your connected GitHub repositories, inspect processing states, and explore codebases.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setLoading(true);
              fetchRepositories();
            }}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-rv-beige/20 dark:bg-rv-darkSurface hover:bg-rv-beige/50 dark:hover:bg-rv-darkSurface2 text-xs font-medium text-rv-brown dark:text-rv-darkText transition-all"
            title="Refresh repository list"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            onClick={onOpenImport}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-rv-gold hover:bg-rv-goldHover text-rv-ivory text-xs font-semibold shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Import Repository</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-xl bg-rv-rose/15 border border-rv-rose/30 text-rv-brown dark:text-rv-darkText text-sm flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-rv-rose" />
            <span>{error}</span>
          </div>
          <button
            onClick={fetchRepositories}
            className="text-xs font-semibold text-rv-gold underline hover:no-underline"
          >
            Retry
          </button>
        </div>
      )}

      {loading && repos.length === 0 ? (
        <div className="p-8 flex flex-col items-center justify-center min-h-[40vh] gap-3">
          <RefreshCw className="w-8 h-8 text-rv-gold animate-spin" />
          <p className="text-sm font-medium text-rv-brown/70 dark:text-rv-darkMuted">
            Fetching repositories from MySQL...
          </p>
        </div>
      ) : repos.length === 0 ? (
        <div className="p-12 rounded-2xl border-2 border-dashed border-rv-beige dark:border-rv-darkBorder bg-rv-beige/10 dark:bg-rv-darkSurface/50 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-rv-gold/15 flex items-center justify-center text-rv-gold">
            <FolderOpen className="w-8 h-8" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-lg font-bold text-rv-brown dark:text-rv-darkText">
              No Repositories Imported Yet
            </h3>
            <p className="text-xs text-rv-brown/70 dark:text-rv-darkMuted">
              Add your first public Python repository to clone its code and extract architecture.
            </p>
          </div>
          <button
            onClick={onOpenImport}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-rv-gold hover:bg-rv-goldHover text-rv-ivory text-sm font-semibold shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Import Repository</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {repos.map((repo) => (
            <div
              key={repo.id}
              className="p-5 rounded-xl border border-rv-beige/80 dark:border-rv-darkBorder bg-rv-ivory dark:bg-rv-darkSurface hover:border-rv-gold/60 transition-all flex flex-col justify-between shadow-sm"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] font-mono text-rv-brown/60 dark:text-rv-darkMuted uppercase">
                      {repo.owner}
                    </span>
                    <h3 className="text-base font-bold text-rv-brown dark:text-rv-darkText truncate">
                      {repo.name}
                    </h3>
                  </div>
                  {getStatusBadge(repo.status)}
                </div>

                {repo.type_display_name && (
                  <div>
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                      <Tag className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                      <span>{repo.type_display_name}</span>
                    </span>
                  </div>
                )}

                <p className="text-xs text-rv-brown/70 dark:text-rv-darkMuted line-clamp-2">
                  {repo.status_message || repo.description || 'No description provided.'}
                </p>

                <div className="pt-2 border-t border-rv-beige/50 dark:border-rv-darkBorder/60 space-y-1.5 text-xs text-rv-brown/70 dark:text-rv-darkMuted">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-rv-gold" />
                      <span>Language</span>
                    </span>
                    <span className="font-mono font-medium text-rv-brown dark:text-rv-darkText">
                      {repo.primary_language}
                    </span>
                  </div>

                  {repo.file_count > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5">
                        <Files className="w-3.5 h-3.5 text-rv-rose" />
                        <span>Files & Lines</span>
                      </span>
                      <span className="font-mono text-[11px]">
                        {repo.file_count} files • {repo.total_lines} lines
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-rv-brown/50 dark:text-rv-darkMuted" />
                      <span>Imported</span>
                    </span>
                    <span className="font-mono text-[11px]">
                      {new Date(repo.created_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Actions Footer */}
              <div className="mt-5 pt-3 border-t border-rv-beige/50 dark:border-rv-darkBorder/60 flex items-center justify-between">
                <a
                  href={repo.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-rv-brown/70 dark:text-rv-darkMuted hover:text-rv-gold transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>GitHub</span>
                </a>

                <div className="flex items-center gap-2">
                  {(repo.status === 'completed' || repo.status === 'ready') && (
                    <Link
                      to={`/explorer/${repo.id}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rv-gold hover:bg-rv-goldHover text-rv-ivory text-xs font-semibold shadow-xs transition-all"
                    >
                      <FileCode2 className="w-3.5 h-3.5" />
                      <span>Explore Code</span>
                    </Link>
                  )}

                  <button
                    onClick={() => handleDelete(repo.id, repo.name)}
                    disabled={deletingId === repo.id}
                    className="p-1.5 rounded-lg text-rv-rose hover:bg-rv-rose/15 transition-colors disabled:opacity-50"
                    title="Delete repository"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
