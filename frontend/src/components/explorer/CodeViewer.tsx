import React, { useState, useEffect, useRef } from 'react';
import { Copy, Check, FileText, Code2, Layers, AlertCircle } from 'lucide-react';
import { FileContent } from '../../types';

interface CodeViewerProps {
  file: FileContent | null;
  loading: boolean;
  error: string | null;
  targetLine: number | null;
  targetEndLine?: number | null;
}

export const CodeViewer: React.FC<CodeViewerProps> = ({
  file,
  loading,
  error,
  targetLine,
  targetEndLine,
}) => {
  const [copied, setCopied] = useState(false);
  const lineRefs = useRef<{ [key: number]: HTMLDivElement | null }>({});

  useEffect(() => {
    if (targetLine && lineRefs.current[targetLine]) {
      lineRefs.current[targetLine]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [targetLine]);

  const handleCopy = () => {
    if (!file?.content) return;
    navigator.clipboard.writeText(file.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (loading) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center text-rv-brown/60 dark:text-rv-darkMuted gap-2">
        <div className="w-6 h-6 border-2 border-rv-gold border-t-transparent rounded-full animate-spin" />
        <span className="text-xs font-mono">Reading source file...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center gap-2">
        <AlertCircle className="w-8 h-8 text-rv-rose" />
        <p className="text-xs text-rv-brown dark:text-rv-darkText font-medium">{error}</p>
      </div>
    );
  }

  if (!file) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center text-rv-brown/50 dark:text-rv-darkMuted gap-3">
        <Code2 className="w-12 h-12 text-rv-gold/40" />
        <div className="space-y-1">
          <p className="text-sm font-semibold text-rv-brown dark:text-rv-darkText">No File Selected</p>
          <p className="text-xs max-w-xs text-rv-brown/60 dark:text-rv-darkMuted">
            Select any file from the repository tree on the left to inspect its source code and symbols.
          </p>
        </div>
      </div>
    );
  }

  const lines = file.content.split('\n');

  const formatFileSize = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="h-full flex flex-col bg-white/70 dark:bg-rv-darkSurface2/30">
      {/* File Header Bar */}
      <div className="h-11 px-4 border-b border-rv-beige/70 dark:border-rv-darkBorder bg-rv-ivory/80 dark:bg-rv-darkSurface flex items-center justify-between gap-4 flex-shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <FileText className="w-4 h-4 text-rv-gold flex-shrink-0" />
          <span className="font-mono text-xs font-medium text-rv-brown dark:text-rv-darkText truncate">
            {file.file_path}
          </span>
        </div>

        <div className="flex items-center gap-3 flex-shrink-0 text-xs">
          <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-rv-beige/50 dark:bg-rv-darkSurface2 text-rv-brown/70 dark:text-rv-darkMuted uppercase">
            {file.file_type}
          </span>
          <span className="text-rv-brown/50 dark:text-rv-darkMuted text-[11px] font-mono hidden sm:inline">
            {file.line_count} lines • {formatFileSize(file.file_size)}
          </span>

          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-rv-beige dark:border-rv-darkBorder hover:bg-rv-beige/40 dark:hover:bg-rv-darkSurface2 text-rv-brown dark:text-rv-darkText transition-colors font-medium text-[11px]"
            title="Copy source code to clipboard"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-rv-brown/70 dark:text-rv-darkMuted" />
                <span>Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Code Text with Line Numbers */}
      <div className="flex-1 overflow-auto font-mono text-[13px] leading-relaxed select-text">
        <div className="min-w-full inline-block py-2">
          {lines.map((lineText, idx) => {
            const lineNum = idx + 1;
            const isTarget = targetLine !== null && (
              targetEndLine 
                ? (lineNum >= targetLine && lineNum <= targetEndLine)
                : (lineNum === targetLine)
            );

            return (
              <div
                key={lineNum}
                ref={(el) => (lineRefs.current[lineNum] = el)}
                className={`flex items-start transition-colors ${
                  isTarget
                    ? 'bg-rv-gold/15 dark:bg-rv-gold/20 font-semibold'
                    : 'hover:bg-rv-beige/30 dark:hover:bg-rv-darkSurface2/50'
                }`}
              >
                {/* Line number gutter */}
                <div
                  className={`w-12 px-2 text-right select-none flex-shrink-0 text-xs ${
                    isTarget
                      ? 'text-rv-gold font-bold'
                      : 'text-rv-brown/40 dark:text-rv-darkMuted/50'
                  }`}
                >
                  {lineNum}
                </div>

                {/* Line Code Content */}
                <pre className="px-3 flex-1 overflow-visible whitespace-pre text-rv-brown dark:text-rv-darkText">
                  {lineText || ' '}
                </pre>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
