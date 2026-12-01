import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  FileCode, 
  ExternalLink, 
  Copy, 
  Check, 
  ChevronDown, 
  ChevronUp, 
  Code2, 
  Shield, 
  Sparkles,
  Lock
} from 'lucide-react';
import { AnalysisFinding } from '../../types';
import { SeverityBadge } from './SeverityBadge';

interface FindingCardProps {
  finding: AnalysisFinding;
  repoId: number;
}

export const FindingCard: React.FC<FindingCardProps> = ({ finding, repoId }) => {
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleNavigateToExplorer = (e: React.MouseEvent) => {
    e.stopPropagation();
    const params = new URLSearchParams();
    params.set('file', finding.file_path);
    if (finding.line_number) {
      params.set('line', finding.line_number.toString());
    }
    if (finding.end_line_number) {
      params.set('end_line', finding.end_line_number.toString());
    }
    navigate(`/explorer/${repoId}?${params.toString()}`);
  };

  const handleCopySnippet = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!finding.code_snippet) return;
    navigator.clipboard.writeText(finding.code_snippet);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const isSecurity = finding.tool === 'bandit' || finding.finding_type === 'security';

  return (
    <div className="rounded-xl border border-rv-beige/80 dark:border-rv-darkBorder bg-white dark:bg-rv-darkSurface shadow-xs hover:border-rv-gold/50 transition-all overflow-hidden">
      {/* Finding Header */}
      <div className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Tool Badge */}
            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wider ${
              isSecurity 
                ? 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300 border border-red-200 dark:border-red-900'
                : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-900'
            }`}>
              {isSecurity ? <Shield className="w-3 h-3" /> : <Sparkles className="w-3 h-3 text-rv-gold" />}
              <span>{finding.tool}</span>
            </span>

            {/* Rule Code & Name */}
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-rv-beige/50 dark:bg-rv-darkSurface2 text-rv-brown dark:text-rv-darkText border border-rv-beige/70 dark:border-rv-darkBorder">
              {finding.rule_code}
            </span>

            {finding.category && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-rv-beige/40 dark:bg-rv-darkSurface2 text-rv-brown/80 dark:text-rv-darkText border border-rv-beige/70 dark:border-rv-darkBorder">
                {finding.category}
              </span>
            )}

            {finding.rule_name && (
              <span className="font-mono text-[11px] text-rv-brown/70 dark:text-rv-darkMuted">
                {finding.rule_name}
              </span>
            )}

            {/* Severity Badge */}
            <SeverityBadge severity={finding.severity} size="sm" />

            {/* Confidence Badge (Bandit) */}
            {finding.confidence && (
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-rv-beige/30 dark:bg-rv-darkSurface2/80 text-rv-brown/60 dark:text-rv-darkMuted border border-rv-beige/40 dark:border-rv-darkBorder">
                confidence: {finding.confidence}
              </span>
            )}
          </div>

          {/* Jump to Code Explorer Action */}
          <button
            onClick={handleNavigateToExplorer}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rv-gold/10 hover:bg-rv-gold/20 dark:bg-rv-gold/20 dark:hover:bg-rv-gold/30 text-rv-gold hover:text-rv-goldHover font-semibold text-xs transition-colors shadow-xs"
            title="Open exact line in Code Explorer"
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>View in Explorer</span>
            <ExternalLink className="w-3 h-3" />
          </button>
        </div>

        {/* Message */}
        <p className="text-xs text-rv-brown dark:text-rv-darkText leading-relaxed font-medium">
          {finding.message}
        </p>

        {/* Location File Bar */}
        <div className="flex items-center justify-between pt-1 border-t border-rv-beige/40 dark:border-rv-darkBorder/50 text-[11px] text-rv-brown/60 dark:text-rv-darkMuted">
          <div className="flex items-center gap-1.5 font-mono min-w-0">
            <FileCode className="w-3.5 h-3.5 text-rv-gold flex-shrink-0" />
            <span className="truncate">{finding.file_path}</span>
            {finding.line_number && (
              <span className="px-1.5 py-0.2 rounded bg-rv-beige/60 dark:bg-rv-darkSurface2 text-rv-brown/80 dark:text-rv-darkText font-bold text-[10px] flex-shrink-0">
                L{finding.line_number}{finding.end_line_number && finding.end_line_number !== finding.line_number ? `–${finding.end_line_number}` : ''}
              </span>
            )}
          </div>

          {finding.code_snippet && (
            <button
              onClick={() => setExpanded(!expanded)}
              className="flex items-center gap-1 text-[11px] font-medium text-rv-gold hover:text-rv-goldHover transition-colors select-none"
            >
              <span>{expanded ? 'Hide Code' : 'View Code Snippet'}</span>
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>

      {/* Expandable Code Snippet */}
      {expanded && finding.code_snippet && (
        <div className="px-4 pb-4 pt-1 border-t border-rv-beige/60 dark:border-rv-darkBorder bg-rv-beige/15 dark:bg-rv-darkSurface2/40">
          <div className="flex items-center justify-between pb-1 text-[10px] text-rv-brown/50 dark:text-rv-darkMuted">
            <span className="font-mono">
              Source context (Line {finding.line_number}):
            </span>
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

          <pre className="p-3 rounded-lg bg-white/90 dark:bg-rv-darkBg/90 border border-rv-beige/60 dark:border-rv-darkBorder font-mono text-xs leading-relaxed overflow-x-auto text-rv-brown dark:text-rv-darkText max-h-48">
            <code>{finding.code_snippet}</code>
          </pre>
        </div>
      )}
    </div>
  );
};
