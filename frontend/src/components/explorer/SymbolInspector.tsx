import React, { useState } from 'react';
import { Layers, Box, Terminal, ArrowRight, CornerDownRight, AlignLeft } from 'lucide-react';
import { CodeSymbol } from '../../types';

interface SymbolInspectorProps {
  symbols: CodeSymbol[];
  loading: boolean;
  onSelectLine: (lineNumber: number) => void;
  selectedLine: number | null;
}

export const SymbolInspector: React.FC<SymbolInspectorProps> = ({
  symbols,
  loading,
  onSelectLine,
  selectedLine,
}) => {
  const [activeTab, setActiveTab] = useState<'all' | 'class' | 'function' | 'import'>('all');

  const filteredSymbols = symbols.filter((s) => {
    if (activeTab === 'all') return true;
    if (activeTab === 'function') return s.symbol_type === 'function' || s.symbol_type === 'method';
    return s.symbol_type === activeTab;
  });

  const getSymbolBadge = (type: string) => {
    switch (type) {
      case 'class':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-400">
            CLASS
          </span>
        );
      case 'function':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rv-gold/15 text-rv-gold">
            FUNC
          </span>
        );
      case 'method':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
            METHOD
          </span>
        );
      case 'import':
        return (
          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rv-rose/20 text-rv-brown/80 dark:text-rv-rose">
            IMPORT
          </span>
        );
      default:
        return null;
    }
  };

  return (
    <div className="h-full flex flex-col bg-rv-ivory dark:bg-rv-darkSurface border-l border-rv-beige/70 dark:border-rv-darkBorder">
      {/* Header & Tabs */}
      <div className="p-3 border-b border-rv-beige/70 dark:border-rv-darkBorder space-y-2.5 flex-shrink-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold text-rv-brown dark:text-rv-darkText">
            <Layers className="w-4 h-4 text-rv-gold" />
            <span>AST Code Symbols</span>
          </div>
          <span className="text-[11px] font-mono text-rv-brown/50 dark:text-rv-darkMuted">
            {symbols.length} total
          </span>
        </div>

        {/* Tab Filters */}
        <div className="flex items-center gap-1 p-0.5 bg-rv-beige/30 dark:bg-rv-darkSurface2 rounded-lg text-[11px] font-medium">
          {(['all', 'class', 'function', 'import'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-1 rounded-md capitalize transition-all ${
                activeTab === tab
                  ? 'bg-rv-ivory dark:bg-rv-darkSurface text-rv-brown dark:text-rv-darkText shadow-xs font-semibold'
                  : 'text-rv-brown/60 dark:text-rv-darkMuted hover:text-rv-brown'
              }`}
            >
              {tab === 'function' ? 'Funcs' : tab}
            </button>
          ))}
        </div>
      </div>

      {/* Symbol List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {loading ? (
          <div className="p-4 text-center text-xs text-rv-brown/50 dark:text-rv-darkMuted animate-pulse">
            Extracting symbols...
          </div>
        ) : filteredSymbols.length === 0 ? (
          <div className="p-6 text-center text-xs text-rv-brown/50 dark:text-rv-darkMuted space-y-1">
            <p className="font-medium">No symbols found</p>
            <p className="text-[11px]">Select a Python file with classes or functions.</p>
          </div>
        ) : (
          filteredSymbols.map((sym) => {
            const isTarget = selectedLine === sym.start_line;

            return (
              <div
                key={sym.id}
                onClick={() => onSelectLine(sym.start_line)}
                className={`p-2.5 rounded-lg border cursor-pointer transition-all ${
                  isTarget
                    ? 'border-rv-gold bg-rv-gold/10 shadow-xs'
                    : 'border-rv-beige/60 dark:border-rv-darkBorder bg-white/50 dark:bg-rv-darkSurface2/50 hover:border-rv-gold/50'
                }`}
              >
                <div className="flex items-start justify-between gap-1.5 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {getSymbolBadge(sym.symbol_type)}
                    <span className="font-mono text-xs font-bold text-rv-brown dark:text-rv-darkText truncate">
                      {sym.name}
                    </span>
                  </div>

                  <span className="font-mono text-[10px] text-rv-brown/50 dark:text-rv-darkMuted whitespace-nowrap">
                    L{sym.start_line}{sym.end_line !== sym.start_line ? `-${sym.end_line}` : ''}
                  </span>
                </div>

                {/* Signature if available */}
                {sym.signature && (
                  <p className="font-mono text-[11px] text-rv-brown/70 dark:text-rv-darkMuted truncate pl-0.5">
                    {sym.signature}
                  </p>
                )}

                {/* Docstring preview */}
                {sym.docstring && (
                  <p className="mt-1 text-[10px] text-rv-brown/60 dark:text-rv-darkMuted line-clamp-2 italic bg-rv-beige/20 dark:bg-rv-darkSurface p-1 rounded">
                    "{sym.docstring.trim()}"
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
