import React, { useState } from 'react';
import { X, GitBranch, Github, AlertCircle, CheckCircle, ArrowRight, Loader2 } from 'lucide-react';
import { api } from '../../services/api';
import { Repository } from '../../types';

interface ImportRepoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (repo: Repository) => void;
}

export const ImportRepoModal: React.FC<ImportRepoModalProps> = ({ 
  isOpen, 
  onClose, 
  onSuccess 
}) => {
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  // Real-time URL parsing for quick validation feedback
  const parsePreview = (rawUrl: string) => {
    const clean = rawUrl.trim().replace(/\.git$/, '').replace(/\/$/, '');
    const match = clean.match(/github\.com\/([a-zA-Z0-9_\-\.]+)\/([a-zA-Z0-9_\-\.]+)/);
    if (match) {
      return { owner: match[1], name: match[2], valid: true };
    }
    return { owner: null, name: null, valid: false };
  };

  const preview = parsePreview(url);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) {
      setError('Please provide a GitHub repository URL.');
      return;
    }
    if (!preview.valid) {
      setError('Invalid format. Please use https://github.com/owner/repository');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const createdRepo = await api.importRepository({
        url: url.trim(),
        description: description.trim() || undefined,
      });
      setUrl('');
      setDescription('');
      onSuccess(createdRepo);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to import repository metadata.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="w-full max-w-lg rounded-xl border border-rv-beige/70 dark:border-rv-darkBorder bg-rv-ivory dark:bg-rv-darkSurface shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-rv-beige/70 dark:border-rv-darkBorder">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-rv-gold/10 text-rv-gold">
              <Github className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-rv-brown dark:text-rv-darkText">
                Import GitHub Repository
              </h2>
              <p className="text-xs text-rv-brown/60 dark:text-rv-darkMuted">
                Connect and register a public repository
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-rv-brown/60 dark:text-rv-darkMuted hover:bg-rv-beige/50 dark:hover:bg-rv-darkSurface2 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-rv-rose/15 border border-rv-rose/30 text-rv-brown dark:text-rv-darkText text-xs">
              <AlertCircle className="w-4 h-4 text-rv-rose flex-shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-rv-brown/80 dark:text-rv-darkMuted mb-1.5">
              Repository URL *
            </label>
            <div className="relative">
              <input
                type="text"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="https://github.com/pallets/flask"
                className="w-full px-3.5 py-2.5 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-white/70 dark:bg-rv-darkSurface2 text-sm text-rv-brown dark:text-rv-darkText placeholder-rv-brown/40 dark:placeholder-rv-darkMuted focus:outline-none focus:ring-2 focus:ring-rv-gold/50"
                disabled={loading}
                autoFocus
              />
            </div>
            <p className="mt-1 text-[11px] text-rv-brown/60 dark:text-rv-darkMuted">
              Must be a public Python repository.
            </p>
          </div>

          {/* Live Preview Card */}
          {url.trim() && (
            <div className="p-3 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-rv-beige/20 dark:bg-rv-darkSurface2/50 text-xs">
              <div className="flex items-center justify-between text-rv-brown/70 dark:text-rv-darkMuted font-mono text-[11px] mb-1">
                <span>Extracted Target</span>
                {preview.valid ? (
                  <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                    <CheckCircle className="w-3 h-3" /> Valid format
                  </span>
                ) : (
                  <span className="text-rv-rose">Awaiting valid GitHub URL</span>
                )}
              </div>
              {preview.valid ? (
                <div className="flex items-center gap-2 font-mono text-xs font-medium text-rv-brown dark:text-rv-darkText">
                  <span className="text-rv-brown/60 dark:text-rv-darkMuted">{preview.owner}</span>
                  <span className="text-rv-gold">/</span>
                  <span className="font-bold text-rv-gold">{preview.name}</span>
                </div>
              ) : (
                <span className="text-xs text-rv-brown/50 dark:text-rv-darkMuted italic">
                  e.g., https://github.com/psf/requests
                </span>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-rv-brown/80 dark:text-rv-darkMuted mb-1.5">
              Description / Notes (Optional)
            </label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Core web framework to study routing architecture"
              rows={2}
              className="w-full px-3.5 py-2 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-white/70 dark:bg-rv-darkSurface2 text-sm text-rv-brown dark:text-rv-darkText placeholder-rv-brown/40 dark:placeholder-rv-darkMuted focus:outline-none focus:ring-2 focus:ring-rv-gold/50 resize-none"
              disabled={loading}
            />
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-rv-beige/70 dark:border-rv-darkBorder">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-xs font-medium rounded-lg text-rv-brown dark:text-rv-darkMuted hover:bg-rv-beige/40 dark:hover:bg-rv-darkSurface2 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !preview.valid}
              className="flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-rv-gold hover:bg-rv-goldHover text-rv-ivory shadow-sm transition-all disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Starting Processing...</span>
                </>
              ) : (
                <>
                  <span>Import & Process</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
