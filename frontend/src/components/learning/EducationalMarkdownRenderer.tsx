import React, { useState } from 'react';
import {
  Copy,
  Check,
  Terminal,
  Code,
  Info,
  AlertTriangle,
  Lightbulb,
  CheckCircle2,
  FileCode,
} from 'lucide-react';

interface EducationalMarkdownRendererProps {
  content: string;
}

export const EducationalMarkdownRenderer: React.FC<EducationalMarkdownRendererProps> = ({ content }) => {
  if (!content) return null;

  // Split content into code blocks vs markdown prose
  const parts: { type: 'code' | 'text'; content: string; language?: string }[] = [];
  const codeBlockRegex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;

  while ((match = codeBlockRegex.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push({
        type: 'text',
        content: content.slice(lastIndex, match.index),
      });
    }
    parts.push({
      type: 'code',
      language: (match[1] || 'python').toLowerCase().trim(),
      content: match[2].trimEnd(),
    });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < content.length) {
    parts.push({
      type: 'text',
      content: content.slice(lastIndex),
    });
  }

  return (
    <div className="educational-markdown space-y-4 text-sm leading-relaxed text-rv-brown dark:text-rv-darkText">
      {parts.map((part, index) => {
        if (part.type === 'code') {
          const isTerminalOutput = ['console', 'output', 'terminal', 'stdout', 'shell', 'bash'].includes(
            part.language || ''
          );
          if (isTerminalOutput) {
            return <TerminalOutputBlock key={index} output={part.content} language={part.language} />;
          }
          return <CodeSnippetBlock key={index} code={part.content} language={part.language} />;
        }
        return <EducationalProseBlock key={index} text={part.content} />;
      })}
    </div>
  );
};

// -----------------------------------------------------------------------------
// Terminal / Program Output Block
// -----------------------------------------------------------------------------
interface TerminalOutputProps {
  output: string;
  language?: string;
}

const TerminalOutputBlock: React.FC<TerminalOutputProps> = ({ output, language }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(output);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-4 rounded-xl border border-stone-800 bg-[#121316] shadow-lg overflow-hidden font-mono text-xs">
      {/* Terminal Title Bar */}
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#1a1b1f] border-b border-stone-800 text-stone-300">
        <div className="flex items-center gap-2">
          {/* Mac-style window dots */}
          <div className="flex items-center gap-1.5 mr-2">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80 inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80 inline-block" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 inline-block" />
          </div>
          <Terminal className="w-3.5 h-3.5 text-amber-400" />
          <span className="font-semibold tracking-wide text-stone-200">
            {language === 'output' ? 'Program Output' : 'Terminal Console'}
          </span>
        </div>

        <button
          onClick={handleCopy}
          className="flex items-center gap-1.5 px-2 py-1 rounded bg-stone-800/80 hover:bg-stone-700/80 text-stone-300 hover:text-white transition-colors text-[11px]"
          title="Copy output"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-emerald-400" />
              <span className="text-emerald-400 font-sans">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span className="font-sans">Copy</span>
            </>
          )}
        </button>
      </div>

      {/* Terminal Body */}
      <div className="p-4 overflow-x-auto max-h-72 text-stone-200 leading-relaxed space-y-1">
        {output.split('\n').map((line, idx) => {
          const isCommand = line.trim().startsWith('$') || line.trim().startsWith('>>>');
          return (
            <div key={idx} className="flex items-start gap-2">
              <span className="text-stone-600 select-none text-[11px] w-6 shrink-0 text-right">
                {idx + 1}
              </span>
              <span
                className={`${
                  isCommand
                    ? 'text-amber-300 font-bold'
                    : line.includes('PASSED') || line.includes('success') || line.includes('200')
                    ? 'text-emerald-400'
                    : line.includes('ERROR') || line.includes('failed')
                    ? 'text-rose-400'
                    : 'text-stone-300'
                } whitespace-pre-wrap`}
              >
                {line}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// Standard Code Snippet Block
// -----------------------------------------------------------------------------
interface CodeSnippetProps {
  code: string;
  language?: string;
}

const CodeSnippetBlock: React.FC<CodeSnippetProps> = ({ code, language }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-3.5 rounded-xl border border-rv-beige dark:border-stone-800 bg-rv-beige/20 dark:bg-stone-900/60 overflow-hidden shadow-xs">
      <div className="flex items-center justify-between px-4 py-2 border-b border-rv-beige/80 dark:border-stone-800 bg-rv-beige/40 dark:bg-stone-900/90 text-xs font-mono text-rv-brown/80 dark:text-stone-300">
        <span className="flex items-center gap-1.5 uppercase font-bold tracking-wider text-[11px] text-rv-gold dark:text-amber-400">
          <Code className="w-3.5 h-3.5" />
          {language || 'python'}
        </span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1 text-[11px] text-rv-brown/70 dark:text-stone-400 hover:text-rv-brown dark:hover:text-stone-200 transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="text-emerald-600 dark:text-emerald-400 font-sans">Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5" />
              <span className="font-sans">Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-4 font-mono text-xs overflow-x-auto leading-relaxed bg-white/70 dark:bg-stone-950/70 text-stone-900 dark:text-stone-100 max-h-80">
        <code>{code}</code>
      </pre>
    </div>
  );
};

// -----------------------------------------------------------------------------
// Prose & Educational Formatting Block
// -----------------------------------------------------------------------------
interface ProseBlockProps {
  text: string;
}

const EducationalProseBlock: React.FC<ProseBlockProps> = ({ text }) => {
  // Split on multiple newlines to identify paragraphs, callouts, lists, and headers
  const chunks = text.split(/\n\n+/);

  return (
    <>
      {chunks.map((chunk, idx) => {
        const trimmed = chunk.trim();
        if (!trimmed) return null;

        // Callouts: > [!NOTE], > [!TIP], > [!WARNING], or standard > blockquote
        if (trimmed.startsWith('>')) {
          return <CalloutBlock key={idx} text={trimmed} />;
        }

        // Headings
        if (trimmed.startsWith('# ')) {
          return (
            <h1
              key={idx}
              className="text-xl sm:text-2xl font-bold text-rv-brown dark:text-rv-darkText mt-6 mb-3 pb-2 border-b border-rv-beige/60 dark:border-stone-800"
            >
              {renderInlineMarkdown(trimmed.replace(/^#\s+/, ''))}
            </h1>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h2
              key={idx}
              className="text-lg sm:text-xl font-bold text-rv-brown dark:text-rv-darkText mt-6 mb-2.5 flex items-center gap-2"
            >
              <span className="w-2 h-2 rounded-full bg-rv-gold inline-block" />
              {renderInlineMarkdown(trimmed.replace(/^##\s+/, ''))}
            </h2>
          );
        }
        if (trimmed.startsWith('### ')) {
          return (
            <h3
              key={idx}
              className="text-base font-bold text-rv-brown dark:text-rv-darkText mt-4 mb-2"
            >
              {renderInlineMarkdown(trimmed.replace(/^###\s+/, ''))}
            </h3>
          );
        }
        if (trimmed.startsWith('#### ')) {
          return (
            <h4
              key={idx}
              className="text-sm font-semibold text-rv-brown/90 dark:text-rv-darkText/90 mt-3 mb-1"
            >
              {renderInlineMarkdown(trimmed.replace(/^####\s+/, ''))}
            </h4>
          );
        }

        // Unordered lists
        const lines = trimmed.split('\n');
        if (lines.every((line) => line.trim().startsWith('- ') || line.trim().startsWith('* '))) {
          return (
            <ul key={idx} className="space-y-1.5 my-2.5 pl-2">
              {lines.map((line, lIdx) => (
                <li key={lIdx} className="flex items-start gap-2 leading-relaxed">
                  <span className="w-1.5 h-1.5 rounded-full bg-rv-gold/80 mt-2 shrink-0" />
                  <span>{renderInlineMarkdown(line.replace(/^[-*]\s+/, ''))}</span>
                </li>
              ))}
            </ul>
          );
        }

        // Ordered lists
        if (lines.every((line) => /^\d+\.\s+/.test(line.trim()))) {
          return (
            <ol key={idx} className="space-y-1.5 my-2.5 pl-2">
              {lines.map((line, lIdx) => {
                const numMatch = line.trim().match(/^(\d+)\.\s+(.*)/);
                const num = numMatch ? numMatch[1] : `${lIdx + 1}`;
                const content = numMatch ? numMatch[2] : line;
                return (
                  <li key={lIdx} className="flex items-start gap-2.5 leading-relaxed">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-rv-beige/60 dark:bg-stone-800 text-[11px] font-bold text-rv-brown dark:text-amber-400 shrink-0 mt-0.5">
                      {num}
                    </span>
                    <span>{renderInlineMarkdown(content)}</span>
                  </li>
                );
              })}
            </ol>
          );
        }

        // Standard Paragraph
        return (
          <p key={idx} className="leading-relaxed text-rv-brown/90 dark:text-rv-darkText/90">
            {renderInlineMarkdown(trimmed)}
          </p>
        );
      })}
    </>
  );
};

// -----------------------------------------------------------------------------
// Callout Box Component
// -----------------------------------------------------------------------------
const CalloutBlock: React.FC<{ text: string }> = ({ text }) => {
  // Strip > prefixes
  const clean = text
    .split('\n')
    .map((line) => line.replace(/^>\s?/, ''))
    .join('\n')
    .trim();

  let calloutType: 'note' | 'tip' | 'warning' | 'important' = 'note';
  let body = clean;

  if (clean.startsWith('[!NOTE]')) {
    calloutType = 'note';
    body = clean.replace(/^\[!NOTE\]\s*/, '');
  } else if (clean.startsWith('[!TIP]')) {
    calloutType = 'tip';
    body = clean.replace(/^\[!TIP\]\s*/, '');
  } else if (clean.startsWith('[!WARNING]')) {
    calloutType = 'warning';
    body = clean.replace(/^\[!WARNING\]\s*/, '');
  } else if (clean.startsWith('[!IMPORTANT]')) {
    calloutType = 'important';
    body = clean.replace(/^\[!IMPORTANT\]\s*/, '');
  }

  const styles = {
    note: {
      border: 'border-blue-500/40 dark:border-blue-500/30',
      bg: 'bg-blue-50/70 dark:bg-blue-950/20',
      text: 'text-blue-900 dark:text-blue-200',
      icon: <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />,
      label: 'Note',
    },
    tip: {
      border: 'border-amber-500/40 dark:border-amber-500/30',
      bg: 'bg-amber-50/70 dark:bg-amber-950/20',
      text: 'text-amber-900 dark:text-amber-200',
      icon: <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />,
      label: 'Pro Tip',
    },
    warning: {
      border: 'border-rose-500/40 dark:border-rose-500/30',
      bg: 'bg-rose-50/70 dark:bg-rose-950/20',
      text: 'text-rose-900 dark:text-rose-200',
      icon: <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />,
      label: 'Warning',
    },
    important: {
      border: 'border-emerald-500/40 dark:border-emerald-500/30',
      bg: 'bg-emerald-50/70 dark:bg-emerald-950/20',
      text: 'text-emerald-900 dark:text-emerald-200',
      icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />,
      label: 'Important',
    },
  }[calloutType];

  return (
    <div className={`my-3 p-3.5 rounded-xl border ${styles.border} ${styles.bg} flex items-start gap-3`}>
      {styles.icon}
      <div className="space-y-1">
        <span className={`text-xs font-bold uppercase tracking-wider block ${styles.text}`}>
          {styles.label}
        </span>
        <p className={`text-xs leading-relaxed ${styles.text}`}>
          {renderInlineMarkdown(body)}
        </p>
      </div>
    </div>
  );
};

// -----------------------------------------------------------------------------
// Inline Markdown Parser
// -----------------------------------------------------------------------------
function renderInlineMarkdown(str: string): React.ReactNode[] {
  // Regex matches bold **text** or inline code `code`
  const regex = /(\*\*.*?\*\*|`.*?`)/g;
  const parts = str.split(regex);

  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-bold text-rv-brown dark:text-rv-darkText">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={i}
          className="px-1.5 py-0.5 mx-0.5 rounded text-xs font-mono font-medium bg-rv-beige/60 dark:bg-stone-800 text-rv-gold dark:text-amber-400 border border-rv-beige/80 dark:border-stone-700"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}
