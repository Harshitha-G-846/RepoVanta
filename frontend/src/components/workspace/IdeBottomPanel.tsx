import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Eraser,
  Send,
  Terminal as TerminalIcon,
} from 'lucide-react';
import type { WorkspaceDiagnostic, WorkspaceExecutionResult } from '../../types';
import { getWorkspaceThemeTokens, type WorkspaceThemeMode } from './workspaceTheme';

export type BottomPanelTab = 'terminal' | 'output' | 'problems';

interface IdeBottomPanelProps {
  activeTab: BottomPanelTab;
  onChangeTab: (tab: BottomPanelTab) => void;
  height: number;
  onChangeHeight: (height: number) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  execution: WorkspaceExecutionResult | null;
  activeFilePath: string;
  isRunning: boolean;
  diagnostics: WorkspaceDiagnostic[];
  onSendInput: (inputLine: string) => Promise<void>;
  onClearTerminal: () => void;
  onSelectDiagnostic: (diag: WorkspaceDiagnostic) => void;
  theme: WorkspaceThemeMode;
}

export const IdeBottomPanel: React.FC<IdeBottomPanelProps> = ({
  activeTab,
  onChangeTab,
  height,
  onChangeHeight,
  isCollapsed,
  onToggleCollapse,
  execution,
  activeFilePath,
  isRunning,
  diagnostics,
  onSendInput,
  onClearTerminal,
  onSelectDiagnostic,
  theme,
}) => {
  const t = getWorkspaceThemeTokens(theme);

  const [stdinLine, setStdinLine] = useState('');
  const [copied, setCopied] = useState(false);
  const [stdinHistory, setStdinHistory] = useState<string[]>([]);
  const terminalEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [execution?.stdout, execution?.stderr, execution?.status]);

  useEffect(() => {
    if (!execution) {
      setStdinHistory([]);
    }
  }, [execution?.execution_id]);

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = height;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = startY - moveEvent.clientY;
      const next = Math.min(480, Math.max(120, startHeight + delta));
      onChangeHeight(next);
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const handleCopy = async () => {
    const combined = [execution?.stdout || '', execution?.stderr || ''].filter(Boolean).join('\n');
    if (!combined) return;
    await navigator.clipboard.writeText(combined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const handleSubmitInput = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!execution) return;
    const val = stdinLine;
    setStdinHistory((prev) => [...prev, val]);
    setStdinLine('');
    await onSendInput(val);
  };

  const statusBadgeStyle = (() => {
    if (execution?.status === 'completed') {
      return { color: t.success, borderColor: t.success, backgroundColor: t.successSurface };
    }
    if (execution?.status === 'failed' || execution?.status === 'timeout' || execution?.status === 'stopped') {
      return { color: t.error, borderColor: t.error, backgroundColor: t.errorSurface };
    }
    if (execution?.status === 'running' || execution?.status === 'waiting_for_input') {
      return { color: t.warning, borderColor: t.warning, backgroundColor: t.warningSurface };
    }
    return { color: t.secondaryText, borderColor: t.border, backgroundColor: t.sidebarBg };
  })();

  return (
    <section
      aria-label="IDE Bottom Panel"
      style={{
        height: isCollapsed ? '36px' : `${height}px`,
        backgroundColor: t.bottomPanelBg,
        borderColor: t.border,
        color: t.primaryText,
      }}
      className="shrink-0 border-t flex flex-col select-text transition-colors"
    >
      {!isCollapsed && (
        <div
          onMouseDown={handleResizeStart}
          title="Drag to resize panel"
          className="h-1 w-full cursor-row-resize hover:bg-[#007ACC] transition-colors"
        />
      )}

      {/* Panel Header Tabs */}
      <div
        style={{ borderColor: t.border }}
        className="h-9 shrink-0 px-3 flex items-center justify-between border-b select-none"
      >
        <div className="flex items-center gap-5 text-[11px] font-semibold tracking-wider uppercase">
          <button
            type="button"
            onClick={() => onChangeTab('terminal')}
            style={{
              color: activeTab === 'terminal' ? t.primaryText : t.secondaryText,
              borderColor: activeTab === 'terminal' ? t.accent : 'transparent',
            }}
            className="h-9 flex items-center gap-1.5 border-b-2 transition-colors"
          >
            <TerminalIcon className="w-3.5 h-3.5" />
            Terminal
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('output')}
            style={{
              color: activeTab === 'output' ? t.primaryText : t.secondaryText,
              borderColor: activeTab === 'output' ? t.accent : 'transparent',
            }}
            className="h-9 flex items-center gap-1.5 border-b-2 transition-colors"
          >
            Output
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('problems')}
            style={{
              color: activeTab === 'problems' ? t.primaryText : t.secondaryText,
              borderColor: activeTab === 'problems' ? t.accent : 'transparent',
            }}
            className="h-9 flex items-center gap-1.5 border-b-2 transition-colors"
          >
            Problems
            {diagnostics.length > 0 && (
              <span
                style={{ backgroundColor: t.error }}
                className="px-1.5 py-0.2 rounded-full text-[10px] text-white"
              >
                {diagnostics.length}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          {execution && (
            <span
              style={statusBadgeStyle}
              className="px-2 py-0.5 rounded border text-[10px] font-medium uppercase"
            >
              {execution.status.replace(/_/g, ' ')}
            </span>
          )}
          <button
            type="button"
            title="Copy Terminal Output"
            onClick={handleCopy}
            style={{ color: t.secondaryText }}
            className="p-1 rounded hover:bg-[var(--ide-hover)]"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5" style={{ color: t.success }} />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            title="Clear Terminal"
            onClick={onClearTerminal}
            style={{ color: t.secondaryText }}
            className="p-1 rounded hover:bg-[var(--ide-hover)]"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title={isCollapsed ? 'Expand Panel' : 'Collapse Panel'}
            onClick={onToggleCollapse}
            style={{ color: t.secondaryText }}
            className="p-1 rounded hover:bg-[var(--ide-hover)]"
          >
            {isCollapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Panel Body */}
      {!isCollapsed && (
        <div className="flex-1 overflow-hidden flex flex-col font-mono text-xs">
          {activeTab === 'terminal' && (
            <>
              <div
                style={{ color: t.primaryText }}
                className="flex-1 overflow-y-auto p-3 space-y-2 leading-relaxed"
              >
                <div style={{ color: t.secondaryText }}>
                  $ python {execution?.entry_file || activeFilePath || 'main.py'}
                </div>

                {!execution && (
                  <div style={{ color: t.secondaryText }} className="italic">
                    Click &quot;Run Python File&quot; (F5 / Ctrl+Enter) to execute in the isolated sandbox.
                  </div>
                )}

                {execution?.stdout && (
                  <pre className="whitespace-pre-wrap break-words">{execution.stdout}</pre>
                )}

                {stdinHistory.length > 0 && (
                  <div style={{ color: t.symbolAccent }} className="text-[11px]">
                    {stdinHistory.map((line, i) => (
                      <div key={i}>&gt; {line}</div>
                    ))}
                  </div>
                )}

                {execution?.stderr && (
                  <pre style={{ color: t.error }} className="whitespace-pre-wrap break-words">
                    {execution.stderr}
                  </pre>
                )}

                {execution && !isRunning && (
                  <div
                    style={{ color: t.secondaryText, borderColor: t.border }}
                    className="pt-1 text-[11px] border-t"
                  >
                    Process finished with exit code {execution.exit_code ?? 0} in{' '}
                    {execution.execution_duration.toFixed(2)}s ({execution.runtime_used})
                  </div>
                )}
                <div ref={terminalEndRef} />
              </div>

              {isRunning && (
                <form
                  onSubmit={handleSubmitInput}
                  style={{ backgroundColor: t.editorBg, borderColor: t.border }}
                  className="shrink-0 px-3 py-2 border-t flex items-center gap-2"
                >
                  <span style={{ color: t.success }} className="font-semibold">
                    {execution?.waiting_for_input ? 'input >' : 'stdin >'}
                  </span>
                  <input
                    autoFocus
                    value={stdinLine}
                    onChange={(e) => setStdinLine(e.target.value)}
                    placeholder="Type input for input() and press Enter..."
                    style={{ color: t.primaryText }}
                    className="flex-1 bg-transparent outline-none"
                  />
                  <button
                    type="submit"
                    style={{ backgroundColor: t.accent }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-white text-[11px] font-sans hover:opacity-90"
                  >
                    <Send className="w-3 h-3" /> Send Input
                  </button>
                </form>
              )}
            </>
          )}

          {activeTab === 'output' && (
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {!execution ? (
                <div style={{ color: t.secondaryText }}>No execution summary yet.</div>
              ) : (
                <div
                  style={{ backgroundColor: t.editorBg, borderColor: t.border }}
                  className="grid grid-cols-2 sm:grid-cols-4 gap-3 border rounded p-3"
                >
                  <div>
                    <div style={{ color: t.secondaryText }} className="text-[10px] uppercase">
                      Status
                    </div>
                    <div className="font-semibold">{execution.status}</div>
                  </div>
                  <div>
                    <div style={{ color: t.secondaryText }} className="text-[10px] uppercase">
                      Exit Code
                    </div>
                    <div className="font-semibold">{execution.exit_code ?? '—'}</div>
                  </div>
                  <div>
                    <div style={{ color: t.secondaryText }} className="text-[10px] uppercase">
                      Duration
                    </div>
                    <div className="font-semibold">{execution.execution_duration.toFixed(3)}s</div>
                  </div>
                  <div>
                    <div style={{ color: t.secondaryText }} className="text-[10px] uppercase">
                      Runtime
                    </div>
                    <div className="font-semibold">{execution.runtime_used}</div>
                  </div>
                </div>
              )}
              {execution?.error_summary && (
                <div
                  style={{
                    color: t.error,
                    backgroundColor: t.errorSurface,
                    borderColor: t.error,
                  }}
                  className="border rounded p-2.5"
                >
                  {execution.error_summary}
                </div>
              )}
            </div>
          )}

          {activeTab === 'problems' && (
            <div className="flex-1 overflow-y-auto">
              {diagnostics.length === 0 ? (
                <div style={{ color: t.secondaryText }} className="p-3">
                  No problems detected in workspace.
                </div>
              ) : (
                diagnostics.map((diag, idx) => (
                  <button
                    key={`${diag.file}-${diag.line}-${idx}`}
                    type="button"
                    onClick={() => onSelectDiagnostic(diag)}
                    style={{ borderColor: t.border }}
                    className="w-full text-left px-3 py-2 border-b hover:bg-[var(--ide-hover)] flex items-start gap-2"
                  >
                    {diag.severity === 'warning' ? (
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: t.warning }} />
                    ) : (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" style={{ color: t.error }} />
                    )}
                    <div className="min-w-0 flex-1">
                      <div style={{ color: t.primaryText }} className="break-words">
                        {diag.message}
                      </div>
                      <div style={{ color: t.secondaryText }} className="text-[11px]">
                        {diag.file} [Ln {diag.line}, Col {diag.column}] {diag.code ? `(${diag.code})` : ''}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
