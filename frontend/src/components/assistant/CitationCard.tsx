import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileCode, ExternalLink, ChevronDown, ChevronUp, Copy, Check, Code } from 'lucide-react';
import { SourceCitation } from '../../types';

interface CitationCardProps {
  citation: SourceCitation;
  repoId: number;
}

export const CitationCard: React.FC<CitationCardProps> = ({ citation, repoId }) => {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleNavigateToExplorer = () => {
    const params = new URLSearchParams();
    params.set('file', citation.file_path);
    params.set('line', citation.start_line.toString());
    params.set('end_line', citation.end_line.toString());
    navigate(`/explorer/${repoId}?${params.toString()}`);
  };

  const handleCopySnippet = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(citation.snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getTypeColor = (type: string) => {
    switch (type.toLowerCase()) {
      case 'class':
        return 'bg-purple-100 text-purple-700 dark:bg-purple-950/50 dark:text-purple-300 border-purple-200 dark:border-purple-800';
      case 'function':
      case 'method':
        return 'bg-blue-100 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300 border-blue-200 dark:border-blue-800';
      case 'import':
        return 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300 border-amber-200 dark:border-amber-800';
      default:
        return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    }
  };

  return (
    <div className="rounded-lg border border-rv-beige/80 dark:border-rv-darkBorder bg-white/80 dark:bg-rv-darkSurface2/60 overflow-hidden shadow-xs transition-all hover:border-rv-gold/50">
      {/* Header bar */}
      <div 
        onClick={() => setExpanded(!expanded)}
        className="px-3 py-2 flex items-center justify-between gap-2 cursor-pointer select-none bg-rv-beige/20 dark:bg-rv-darkSurface/50 hover:bg-rv-beige/40 dark:hover:bg-rv-darkSurface"
      >
        <div className="flex items-center gap-2 min-w-0">
          <FileCode className="w-4 h-4 text-rv-gold flex-shrink-0" />
          <span className="font-mono text-xs font-semibold text-rv-brown dark:text-rv-darkText truncate">
            {citation.file_path}
          </span>
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-medium bg-rv-beige/60 dark:bg-rv-darkBorder text-rv-brown/70 dark:text-rv-darkMuted flex-shrink-0">
            L{citation.start_line}–{citation.end_line}
          </span>
          <span className={`px-1.5 py-0.2 rounded border text-[10px] font-mono font-medium uppercase flex-shrink-0 ${getTypeColor(citation.chunk_type)}`}>
            {citation.chunk_type}
          </span>
          {citation.symbol_name && (
            <span className="hidden sm:inline font-mono text-[11px] text-rv-brown/60 dark:text-rv-darkMuted truncate">
              {citation.symbol_name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleNavigateToExplorer();
            }}
            className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold text-rv-gold hover:text-rv-goldHover hover:bg-rv-gold/10 dark:hover:bg-rv-gold/20 transition-colors"
            title="Open cited lines in Code Explorer"
          >
            <span>View in Explorer</span>
            <ExternalLink className="w-3 h-3" />
          </button>
          <span className="text-rv-brown/40 dark:text-rv-darkMuted">
            {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </span>
        </div>
      </div>

      {/* Snippet body */}
      {expanded && (
        <div className="p-3 border-t border-rv-beige/60 dark:border-rv-darkBorder bg-rv-beige/10 dark:bg-rv-darkSurface2/30">
          <div className="flex items-center justify-between pb-1.5 text-[11px] text-rv-brown/50 dark:text-rv-darkMuted">
            <span className="font-mono text-[10px]">Cited snippet (lines {citation.start_line} to {citation.end_line}):</span>
            <button
              onClick={handleCopySnippet}
              className="flex items-center gap-1 hover:text-rv-brown dark:hover:text-rv-darkText transition-colors font-medium text-[11px]"
            >
              {copied ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
          <pre className="p-2.5 rounded bg-white/90 dark:bg-rv-darkBg/90 border border-rv-beige/40 dark:border-rv-darkBorder font-mono text-xs leading-relaxed overflow-x-auto text-rv-brown dark:text-rv-darkText max-h-48">
            <code>{citation.snippet}</code>
          </pre>
        </div>
      )}
    </div>
  );
};
