import React, { useState } from 'react';
import { Copy, Check, Code } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  // Parse code blocks vs regular prose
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
      language: match[1] || 'text',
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
    <div className="space-y-3 text-sm leading-relaxed text-rv-brown dark:text-rv-darkText">
      {parts.map((part, index) => {
        if (part.type === 'code') {
          return <CodeBlock key={index} code={part.content} language={part.language} />;
        }
        return <TextBlock key={index} text={part.content} />;
      })}
    </div>
  );
};

const CodeBlock: React.FC<{ code: string; language?: string }> = ({ code, language }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="my-2.5 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-rv-beige/20 dark:bg-rv-darkSurface2/80 overflow-hidden shadow-xs">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-rv-beige/70 dark:border-rv-darkBorder bg-rv-beige/30 dark:bg-rv-darkSurface text-[11px] font-mono text-rv-brown/70 dark:text-rv-darkMuted">
        <span className="flex items-center gap-1 font-semibold uppercase tracking-wider text-[10px]">
          <Code className="w-3.5 h-3.5 text-rv-gold" />
          {language || 'code'}
        </span>
        <button
          onClick={handleCopy}
          className="flex items-center gap-1 hover:text-rv-brown dark:hover:text-rv-darkText transition-colors font-medium"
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
      <pre className="p-3 font-mono text-xs overflow-x-auto leading-relaxed bg-white/60 dark:bg-rv-darkBg/60 text-rv-brown dark:text-rv-darkText">
        <code>{code}</code>
      </pre>
    </div>
  );
};

const TextBlock: React.FC<{ text: string }> = ({ text }) => {
  const paragraphs = text.split(/\n\n+/);

  return (
    <>
      {paragraphs.map((p, idx) => {
        const trimmed = p.trim();
        if (!trimmed) return null;

        // Headers
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="font-bold text-sm text-rv-brown dark:text-rv-darkText mt-3 mb-1">
              {renderInline(trimmed.replace(/^###\s+/, ''))}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={idx} className="font-bold text-base text-rv-brown dark:text-rv-darkText mt-3 mb-1">
              {renderInline(trimmed.replace(/^##\s+/, ''))}
            </h3>
          );
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h2 key={idx} className="font-bold text-lg text-rv-brown dark:text-rv-darkText mt-3 mb-1">
              {renderInline(trimmed.replace(/^#\s+/, ''))}
            </h2>
          );
        }

        // Bullet lists
        if (trimmed.split('\n').every((line) => line.trim().startsWith('- ') || line.trim().startsWith('* '))) {
          const items = trimmed.split('\n').filter((l) => l.trim().length > 0);
          return (
            <ul key={idx} className="list-disc list-inside space-y-1 my-1.5 pl-2 text-rv-brown dark:text-rv-darkText">
              {items.map((item, itemIdx) => (
                <li key={itemIdx} className="leading-relaxed">
                  {renderInline(item.replace(/^[-*]\s+/, ''))}
                </li>
              ))}
            </ul>
          );
        }

        // Numbered lists
        if (trimmed.split('\n').every((line) => /^\d+\.\s+/.test(line.trim()))) {
          const items = trimmed.split('\n').filter((l) => l.trim().length > 0);
          return (
            <ol key={idx} className="list-decimal list-inside space-y-1 my-1.5 pl-2 text-rv-brown dark:text-rv-darkText">
              {items.map((item, itemIdx) => (
                <li key={itemIdx} className="leading-relaxed">
                  {renderInline(item.replace(/^\d+\.\s+/, ''))}
                </li>
              ))}
            </ol>
          );
        }

        // Standard paragraph
        return (
          <p key={idx} className="leading-relaxed whitespace-pre-line">
            {renderInline(trimmed)}
          </p>
        );
      })}
    </>
  );
};

function renderInline(str: string): React.ReactNode[] {
  // Regex for bold **text** or inline code `code`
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
          className="px-1.5 py-0.5 rounded text-xs font-mono font-medium bg-rv-beige/50 dark:bg-rv-darkSurface2 text-rv-gold dark:text-amber-400 border border-rv-beige/60 dark:border-rv-darkBorder"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return part;
  });
}
