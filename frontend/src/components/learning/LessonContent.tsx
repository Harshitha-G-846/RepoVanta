import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileCode,
  ExternalLink,
  Target,
  Lightbulb,
  Terminal,
  Copy,
  Check,
  Code2,
} from 'lucide-react';
import { LessonDetailResponse } from '../../types';
import { EducationalMarkdownRenderer } from './EducationalMarkdownRenderer';

interface LessonContentProps {
  lesson: LessonDetailResponse;
  repoId: number;
}

export const LessonContent: React.FC<LessonContentProps> = ({ lesson, repoId }) => {
  const navigate = useNavigate();
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const handleCopyCode = (code: string, idx: number) => {
    navigator.clipboard.writeText(code);
    setCopiedIndex(idx);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleOpenExplorer = (filePath: string, startLine?: number, endLine?: number) => {
    let url = `/explorer/${repoId}?file=${encodeURIComponent(filePath)}`;
    if (startLine) {
      url += `&line=${startLine}`;
    }
    if (endLine) {
      url += `&end_line=${endLine}`;
    }
    navigate(url);
  };

  return (
    <div className="space-y-6">
      {/* 1. Learning Objectives */}
      {lesson.learning_objectives && lesson.learning_objectives.length > 0 && (
        <div className="p-4 bg-stone-50 dark:bg-stone-900/50 border border-stone-200 dark:border-stone-800 rounded-xl space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
            <Target className="w-4 h-4" />
            <span>Learning Objectives</span>
          </div>
          <ul className="space-y-1.5 text-xs text-stone-700 dark:text-stone-300">
            {lesson.learning_objectives.map((obj, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                <span>{obj}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 2. Main Explanation (Educational Markdown & Terminal Output) */}
      <div className="bg-white/50 dark:bg-stone-900/40 p-5 rounded-2xl border border-rv-beige/70 dark:border-stone-800/80 shadow-xs">
        <EducationalMarkdownRenderer content={lesson.explanation} />
      </div>

      {/* 3. Code Examples */}
      {lesson.code_examples && lesson.code_examples.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            <Code2 className="w-4 h-4" />
            <span>Repository Code Examples</span>
          </div>

          <div className="space-y-3">
            {lesson.code_examples.map((ex, idx) => (
              <div
                key={idx}
                className="bg-stone-950 border border-stone-800 rounded-xl overflow-hidden shadow-sm text-xs font-mono"
              >
                {/* Code Box Header */}
                <div className="px-4 py-2.5 bg-stone-900/80 border-b border-stone-800 flex items-center justify-between text-stone-300">
                  <div className="flex items-center gap-2">
                    <FileCode className="w-3.5 h-3.5 text-amber-400" />
                    <span className="font-semibold text-stone-200">{ex.filename || 'Source Snippet'}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        navigate('/workspace/python', {
                          state: {
                            lessonExample: {
                              filename: ex.filename,
                              code: ex.code,
                              title: lesson.title,
                            },
                          },
                        })
                      }
                      className="flex items-center gap-1 text-[11px] font-sans font-medium text-[#4FC1FF] hover:underline transition-colors"
                      title="Open code snippet in Python Workspace"
                    >
                      <Terminal className="w-3.5 h-3.5" />
                      <span>Try in Python Workspace</span>
                    </button>
                    {ex.filename && (
                      <button
                        onClick={() => handleOpenExplorer(ex.filename!)}
                        className="flex items-center gap-1 text-[11px] font-sans font-medium text-amber-400 hover:text-amber-300 hover:underline transition-colors"
                        title="Open file in Code Explorer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>View in Code Explorer</span>
                      </button>
                    )}
                    <button
                      onClick={() => handleCopyCode(ex.code, idx)}
                      className="flex items-center gap-1 text-[11px] text-stone-400 hover:text-white transition-colors"
                    >
                    {copiedIndex === idx ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                        <span className="text-emerald-400">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  </div>
                </div>

                {/* Code body */}
                <div className="p-4 overflow-x-auto text-stone-200 leading-relaxed max-h-80">
                  <pre>{ex.code}</pre>
                </div>

                {ex.description && (
                  <div className="px-4 py-2 bg-stone-900/40 border-t border-stone-800/80 text-[11px] text-stone-400 italic font-sans">
                    {ex.description}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Verified Source References */}
      {lesson.source_references && lesson.source_references.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
            <FileCode className="w-4 h-4" />
            <span>Verified Source Files</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {lesson.source_references.map((ref, idx) => (
              <div
                key={idx}
                className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 hover:border-amber-500/50 transition-all flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                      {ref.file_path}
                    </span>
                    <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 shrink-0">
                      L{ref.start_line}–{ref.end_line}
                    </span>
                  </div>
                  {ref.symbol_name && (
                    <div className="text-[11px] font-mono text-amber-700 dark:text-amber-400 mt-1">
                      symbol: {ref.symbol_name}
                    </div>
                  )}
                  {ref.description && (
                    <p className="text-xs text-stone-500 dark:text-stone-400 mt-1.5 leading-normal">
                      {ref.description}
                    </p>
                  )}
                </div>

                <button
                  onClick={() => handleOpenExplorer(ref.file_path, ref.start_line, ref.end_line)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 mt-2 self-start transition-colors"
                >
                  <span>Open in Code Explorer</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. Key Takeaways */}
      {lesson.key_takeaways && lesson.key_takeaways.length > 0 && (
        <div className="p-4 bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/40 rounded-xl space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
            <Lightbulb className="w-4 h-4 text-amber-600" />
            <span>Key Concepts to Remember</span>
          </div>
          <ul className="space-y-1.5 text-xs text-stone-700 dark:text-stone-300">
            {lesson.key_takeaways.map((takeaway, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-amber-600 dark:text-amber-400 font-bold">•</span>
                <span>{takeaway}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 6. Practical Activity */}
      {lesson.practical_activity && (
        <div className="p-4 bg-stone-100/60 dark:bg-stone-800/30 border border-stone-200 dark:border-stone-800 rounded-xl space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-stone-700 dark:text-stone-300">
            <Terminal className="w-4 h-4 text-amber-600" />
            <span>Practical Activity</span>
          </div>
          <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed whitespace-pre-wrap">
            {lesson.practical_activity}
          </p>
        </div>
      )}
    </div>
  );
};