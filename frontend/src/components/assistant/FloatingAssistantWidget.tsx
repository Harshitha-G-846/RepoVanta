import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bot,
  Send,
  Sparkles,
  ChevronDown,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  MessageSquare,
  Plus,
  Database,
  Code2,
  Minus,
  Maximize2,
  X,
  History,
} from 'lucide-react';
import { useAssistantChat } from '../../contexts/AssistantChatContext';
import { SourceCitation, type WorkspaceAIAction } from '../../types';
import { CitationCard } from './CitationCard';
import { MarkdownRenderer } from './MarkdownRenderer';
import { StarterPrompts } from './StarterPrompts';

export const FloatingAssistantWidget: React.FC = () => {
  const navigate = useNavigate();
  const {
    repositories,
    selectedRepoId,
    currentRepo,
    indexingStatus,
    indexingActionLoading,
    conversations,
    selectedConversationId,
    messages,
    messagesLoading,
    inputQuestion,
    sending,
    chatError,
    isOpen,
    isMinimized,
    hasUnreadReply,
    workspaceContext,
    workspaceMessages,
    workspaceSending,
    setInputQuestion,
    sendWorkspaceAssist,
    clearWorkspaceMessages,
    openPanel,
    closePanel,
    toggleMinimize,
    selectRepository,
    selectConversation,
    startNewConversation,
    sendMessage,
    startIndexing,
    clearError,
  } = useAssistantChat();

  const [isClosing, setIsClosing] = useState(false);
  const [showThreadsDropdown, setShowThreadsDropdown] = useState(false);
  const [assistantScope, setAssistantScope] = useState<'workspace' | 'repo'>('repo');

  useEffect(() => {
    setAssistantScope(workspaceContext ? 'workspace' : 'repo');
  }, [Boolean(workspaceContext)]);

  const isWorkspaceScope = Boolean(workspaceContext) && assistantScope === 'workspace';
  const activeSending = isWorkspaceScope ? workspaceSending : sending;

  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const threadsMenuRef = useRef<HTMLDivElement | null>(null);
  const prevOpenRef = useRef<boolean>(false);

  // Smooth closing transition before unmounting panel
  const handleCloseWithAnimation = () => {
    setShowThreadsDropdown(false);
    setIsClosing(true);
    setTimeout(() => {
      setIsClosing(false);
      closePanel();
      // Return focus to launcher button cleanly for keyboard/a11y users
      requestAnimationFrame(() => launcherRef.current?.focus());
    }, 170);
  };

  // Focus textarea when opened or restored; Escape closes/minimizes panel
  useEffect(() => {
    if (isOpen && !isMinimized) {
      if (!prevOpenRef.current) {
        requestAnimationFrame(() => textareaRef.current?.focus());
      }
      prevOpenRef.current = true;
    } else if (!isOpen) {
      prevOpenRef.current = false;
    }
  }, [isOpen, isMinimized]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showThreadsDropdown) {
          setShowThreadsDropdown(false);
          return;
        }
        handleCloseWithAnimation();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, showThreadsDropdown]);

  // Close threads dropdown when clicking outside
  useEffect(() => {
    if (!showThreadsDropdown) return;
    const handleOutside = (e: MouseEvent) => {
      if (threadsMenuRef.current && !threadsMenuRef.current.contains(e.target as Node)) {
        setShowThreadsDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showThreadsDropdown]);

  // Auto-scroll to newest message inside chat panel
  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, workspaceMessages, sending, workspaceSending, isOpen, isMinimized]);

  const handleSendActive = () => {
    if (isWorkspaceScope) {
      sendWorkspaceAssist('custom');
    } else {
      sendMessage();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendActive();
    }
  };

  // Status indicator color + label
  const statusIndicator = (() => {
    if (activeSending) {
      return {
        dotClass: 'bg-rv-gold animate-pulse',
        text: 'Thinking...',
      };
    }
    if (isWorkspaceScope && workspaceContext) {
      return {
        dotClass: 'bg-sky-500',
        text: workspaceContext.mode === 'learning' ? 'IDE · Learning' : 'IDE · Workspace',
      };
    }
    if (indexingStatus?.status === 'indexing') {
      return {
        dotClass: 'bg-rv-gold animate-pulse',
        text: 'Indexing...',
      };
    }
    if (indexingStatus?.status === 'indexed') {
      return {
        dotClass: 'bg-emerald-500',
        text: `Indexed (${indexingStatus.chunk_count})`,
      };
    }
    return {
      dotClass: 'bg-rv-rose',
      text: 'Ready',
    };
  })();

  // 1. Closed state -> Floating Launcher Button at bottom-right (24px inset)
  if (!isOpen && !isClosing) {
    return (
      <div className="fixed bottom-6 right-6 z-40 group">
        {/* Tooltip */}
        <div
          role="tooltip"
          className="pointer-events-none absolute bottom-full right-0 mb-2.5 px-3 py-1.5 rounded-lg bg-rv-brown dark:bg-rv-darkSurface2 text-rv-ivory text-xs font-semibold whitespace-nowrap shadow-lg border border-rv-beige/30 dark:border-rv-darkBorder opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-150"
        >
          Ask RepoVanta AI
        </div>

        <button
          ref={launcherRef}
          type="button"
          onClick={openPanel}
          aria-label="Ask RepoVanta AI"
          title="Ask RepoVanta AI"
          className="relative w-14 h-14 rounded-full bg-rv-gold hover:bg-rv-goldHover text-rv-ivory shadow-lg hover:shadow-xl border-2 border-rv-ivory/60 dark:border-rv-darkBg flex items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-rv-gold focus-visible:ring-offset-2 dark:focus-visible:ring-offset-rv-darkBg rv-chatbot-launcher-pulse"
        >
          <Bot className="w-6 h-6 transition-transform duration-200 group-hover:scale-105" />

          {/* Notification indicator only when an AI reply arrived while closed */}
          {hasUnreadReply && (
            <span
              aria-label="New AI response available"
              className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-rv-rose border-2 border-rv-ivory dark:border-rv-darkBg"
            />
          )}
        </button>
      </div>
    );
  }

  // 2. Minimized compact floating bar at bottom-right
  if (isOpen && isMinimized && !isClosing) {
    return (
      <div
        role="region"
        aria-label="RepoVanta AI Assistant (Minimized)"
        className="fixed bottom-6 right-6 z-40 w-72 sm:w-80 rounded-2xl border border-rv-beige dark:border-rv-darkBorder bg-rv-ivory dark:bg-rv-darkSurface shadow-xl px-3.5 py-2.5 flex items-center justify-between gap-2 rv-chatbot-panel-open"
      >
        <button
          type="button"
          onClick={toggleMinimize}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-rv-gold rounded-lg p-0.5"
          aria-label="Restore RepoVanta AI chat panel"
        >
          <div className="relative w-8 h-8 rounded-full bg-rv-gold/15 text-rv-gold flex items-center justify-center shrink-0">
            <Bot className="w-4 h-4" />
            <span
              className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-rv-ivory dark:border-rv-darkSurface ${statusIndicator.dotClass}`}
            />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-rv-brown dark:text-rv-darkText flex items-center gap-1.5">
              <span>RepoVanta AI</span>
              {hasUnreadReply && (
                <span className="w-2 h-2 rounded-full bg-rv-rose" aria-hidden="true" />
              )}
            </div>
            <div className="text-[11px] text-rv-brown/60 dark:text-rv-darkMuted truncate font-mono">
              {sending ? 'Generating response...' : currentRepo ? currentRepo.name : 'Select repository'}
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={toggleMinimize}
            aria-label="Restore chat panel"
            title="Restore"
            className="p-1.5 rounded-lg text-rv-brown/70 dark:text-rv-darkMuted hover:text-rv-brown dark:hover:text-rv-darkText hover:bg-rv-beige/50 dark:hover:bg-rv-darkSurface2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rv-gold"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleCloseWithAnimation}
            aria-label="Close chat panel"
            title="Close"
            className="p-1.5 rounded-lg text-rv-brown/70 dark:text-rv-darkMuted hover:text-rv-brown dark:hover:text-rv-darkText hover:bg-rv-beige/50 dark:hover:bg-rv-darkSurface2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rv-gold"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // 3. Expanded Floating Chat Panel
  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label="RepoVanta AI Assistant"
      className={`fixed z-40 flex flex-col overflow-hidden bg-rv-ivory dark:bg-rv-darkBg border border-rv-beige dark:border-rv-darkBorder shadow-2xl
        inset-x-2 bottom-2 h-[calc(100dvh-1rem)] rounded-2xl
        sm:inset-auto sm:bottom-6 sm:right-6 sm:w-[410px] lg:w-[430px] sm:max-w-[calc(100vw-3rem)] sm:h-[610px] sm:max-h-[calc(100vh-3rem)]
        ${isClosing ? 'rv-chatbot-panel-closing' : 'rv-chatbot-panel-open'}`}
    >
      {/* HEADER */}
      <header className="flex-shrink-0 border-b border-rv-beige/80 dark:border-rv-darkBorder bg-white/80 dark:bg-rv-darkSurface px-4 py-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          {/* Identity & Live Status */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-rv-gold text-rv-ivory flex items-center justify-center shadow-xs shrink-0">
              <Bot className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-rv-brown dark:text-rv-darkText truncate">
                  RepoVanta AI
                </h2>
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium bg-rv-beige/40 dark:bg-rv-darkSurface2 text-rv-brown/80 dark:text-rv-darkMuted border border-rv-beige/60 dark:border-rv-darkBorder">
                  <span className={`w-1.5 h-1.5 rounded-full ${statusIndicator.dotClass}`} />
                  <span>{statusIndicator.text}</span>
                </span>
              </div>
              <p className="text-[11px] text-rv-brown/65 dark:text-rv-darkMuted truncate font-mono">
                {isWorkspaceScope && workspaceContext
                  ? `Python IDE · ${workspaceContext.activeFile || 'main.py'}`
                  : currentRepo
                    ? `${currentRepo.owner}/${currentRepo.name}`
                    : 'No repository selected'}
              </p>
            </div>
          </div>

          {/* Header Actions: New Conversation, Threads, Minimize, Close */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={startNewConversation}
              aria-label="New conversation"
              title="New conversation"
              className="p-1.5 rounded-lg text-rv-brown/70 dark:text-rv-darkMuted hover:text-rv-gold hover:bg-rv-beige/40 dark:hover:bg-rv-darkSurface2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rv-gold"
            >
              <Plus className="w-4 h-4" />
            </button>

            <div className="relative" ref={threadsMenuRef}>
              <button
                type="button"
                onClick={() => setShowThreadsDropdown((prev) => !prev)}
                aria-label="Conversation history"
                aria-expanded={showThreadsDropdown}
                title="Conversation history"
                className={`p-1.5 rounded-lg transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rv-gold ${
                  showThreadsDropdown
                    ? 'bg-rv-gold/15 text-rv-gold'
                    : 'text-rv-brown/70 dark:text-rv-darkMuted hover:text-rv-brown dark:hover:text-rv-darkText hover:bg-rv-beige/40 dark:hover:bg-rv-darkSurface2'
                }`}
              >
                <History className="w-4 h-4" />
              </button>

              {showThreadsDropdown && (
                <div className="absolute right-0 mt-1.5 w-64 max-h-64 overflow-y-auto rounded-xl border border-rv-beige dark:border-rv-darkBorder bg-white dark:bg-rv-darkSurface shadow-xl z-50 p-1.5 space-y-1">
                  <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-rv-brown/50 dark:text-rv-darkMuted flex items-center justify-between">
                    <span>Recent Conversations</span>
                    <button
                      type="button"
                      onClick={() => {
                        startNewConversation();
                        setShowThreadsDropdown(false);
                      }}
                      className="text-rv-gold hover:underline font-semibold normal-case"
                    >
                      + New
                    </button>
                  </div>
                  {conversations.length === 0 ? (
                    <div className="px-2 py-3 text-center text-xs text-rv-brown/50 dark:text-rv-darkMuted">
                      No previous threads for this repository.
                    </div>
                  ) : (
                    conversations.map((conv) => {
                      const active = conv.id === selectedConversationId;
                      return (
                        <button
                          key={conv.id}
                          type="button"
                          onClick={() => {
                            selectConversation(conv.id);
                            setShowThreadsDropdown(false);
                          }}
                          className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-start gap-2 transition-colors ${
                            active
                              ? 'bg-rv-gold/15 text-rv-brown dark:text-rv-darkText font-semibold border border-rv-gold/40'
                              : 'text-rv-brown/80 dark:text-rv-darkMuted hover:bg-rv-beige/30 dark:hover:bg-rv-darkSurface2'
                          }`}
                        >
                          <MessageSquare className="w-3.5 h-3.5 text-rv-gold mt-0.5 shrink-0" />
                          <span className="truncate">{conv.title}</span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleMinimize}
              aria-label="Minimize chat panel"
              title="Minimize"
              className="p-1.5 rounded-lg text-rv-brown/70 dark:text-rv-darkMuted hover:text-rv-brown dark:hover:text-rv-darkText hover:bg-rv-beige/40 dark:hover:bg-rv-darkSurface2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rv-gold"
            >
              <Minus className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleCloseWithAnimation}
              aria-label="Close chat panel"
              title="Close (Esc)"
              className="p-1.5 rounded-lg text-rv-brown/70 dark:text-rv-darkMuted hover:text-rv-brown dark:hover:text-rv-darkText hover:bg-rv-beige/40 dark:hover:bg-rv-darkSurface2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-rv-gold"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Repository Switcher or Python IDE Scope Bar */}
        {workspaceContext && (
          <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-rv-beige/50 dark:border-rv-darkBorder/60">
            <div className="flex items-center gap-1 rounded-lg bg-rv-beige/40 dark:bg-rv-darkSurface2 p-0.5 text-[10px] font-semibold">
              <button
                type="button"
                onClick={() => setAssistantScope('workspace')}
                className={`px-2 py-0.5 rounded-md transition-colors ${
                  isWorkspaceScope
                    ? 'bg-rv-gold text-rv-ivory shadow-2xs'
                    : 'text-rv-brown/70 dark:text-rv-darkMuted'
                }`}
              >
                Python IDE
              </button>
              <button
                type="button"
                onClick={() => setAssistantScope('repo')}
                className={`px-2 py-0.5 rounded-md transition-colors ${
                  !isWorkspaceScope
                    ? 'bg-rv-gold text-rv-ivory shadow-2xs'
                    : 'text-rv-brown/70 dark:text-rv-darkMuted'
                }`}
              >
                Repo Chat
              </button>
            </div>
            {isWorkspaceScope && workspaceMessages.length > 0 && (
              <button
                type="button"
                onClick={clearWorkspaceMessages}
                className="text-[10px] text-rv-brown/70 dark:text-rv-darkMuted hover:text-rv-gold"
              >
                Clear IDE Chat
              </button>
            )}
          </div>
        )}

        {!isWorkspaceScope && (
          <div className="flex items-center justify-between gap-2 pt-1 border-t border-rv-beige/50 dark:border-rv-darkBorder/60">
          <div className="relative flex-1 min-w-0">
            <select
              aria-label="Select repository context"
              value={selectedRepoId || ''}
              onChange={(e) => selectRepository(Number(e.target.value))}
              className="w-full appearance-none pl-2.5 pr-7 py-1 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-rv-ivory/80 dark:bg-rv-darkSurface2 text-[11px] font-semibold font-mono text-rv-brown dark:text-rv-darkText focus:outline-none focus-visible:ring-2 focus-visible:ring-rv-gold cursor-pointer truncate"
            >
              {repositories.length === 0 ? (
                <option value="">No repositories imported</option>
              ) : (
                repositories.map((repo) => (
                  <option key={repo.id} value={repo.id}>
                    {repo.owner}/{repo.name}
                  </option>
                ))
              )}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-rv-brown/60 dark:text-rv-darkMuted absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {currentRepo && (
            <button
              type="button"
              onClick={() => navigate(`/explorer/${currentRepo.id}`)}
              aria-label="Open repository in Code Explorer"
              title="Open in Code Explorer"
              className="p-1.5 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-rv-ivory/70 dark:bg-rv-darkSurface2 text-rv-brown/80 dark:text-rv-darkMuted hover:text-rv-gold hover:border-rv-gold/50 transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-rv-gold"
            >
              <Code2 className="w-3.5 h-3.5" />
            </button>
          )}

          {(!indexingStatus || indexingStatus.status === 'not_indexed' || indexingStatus.status === 'failed') &&
            selectedRepoId && (
              <button
                type="button"
                onClick={startIndexing}
                disabled={indexingActionLoading}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rv-gold hover:bg-rv-goldHover text-rv-ivory text-[11px] font-semibold shadow-2xs transition-colors shrink-0 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-rv-gold"
                title="Index repository chunks for semantic search"
              >
                {indexingActionLoading ? (
                  <RefreshCw className="w-3 h-3 animate-spin" />
                ) : (
                  <Database className="w-3 h-3" />
                )}
                <span>{indexingStatus?.status === 'failed' ? 'Retry' : 'Index'}</span>
              </button>
            )}

          {indexingStatus?.status === 'indexed' && (
            <button
              type="button"
              onClick={startIndexing}
              disabled={indexingActionLoading}
              title="Re-index repository vectors"
              className="flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold hover:bg-emerald-500/20 transition-colors shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-rv-gold"
            >
              <CheckCircle2 className="w-3 h-3" />
              <span>Re-index</span>
            </button>
          )}
          </div>
        )}
      </header>

      {/* CHAT BODY */}
      <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-4 bg-white/60 dark:bg-rv-darkBg">
        {isWorkspaceScope && workspaceContext ? (
          <div className="space-y-3">
            {/* Contextual IDE Quick Actions */}
            <div className="p-2.5 rounded-xl border border-rv-beige/80 dark:border-rv-darkBorder bg-rv-ivory/70 dark:bg-rv-darkSurface space-y-2">
              <div className="flex items-center justify-between text-[11px] font-semibold text-rv-brown dark:text-rv-darkText">
                <span>
                  Context: <code className="font-mono text-rv-gold">{workspaceContext.activeFile || 'main.py'}</code>
                </span>
                <span className="text-[10px] text-rv-brown/60 dark:text-rv-darkMuted uppercase">
                  {workspaceContext.mode === 'learning' ? 'Learning Mode (Hints)' : 'Workspace'}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { action: 'explain_code', label: 'Explain code' },
                    { action: 'explain_error', label: 'Explain error' },
                    { action: 'give_hint', label: 'Give hint' },
                    { action: 'explain_test_failure', label: 'Why test failed' },
                    { action: 'suggest_improvement', label: 'Suggest improvement' },
                    { action: 'explain_output', label: 'Explain output' },
                  ] as Array<{ action: WorkspaceAIAction; label: string }>
                ).map((item) => (
                  <button
                    key={item.action}
                    type="button"
                    disabled={workspaceSending}
                    onClick={() => sendWorkspaceAssist(item.action)}
                    className="px-2 py-1 rounded-md text-[10px] font-medium border border-rv-beige dark:border-rv-darkBorder bg-white dark:bg-rv-darkSurface2 hover:border-rv-gold text-rv-brown dark:text-rv-darkText transition-colors disabled:opacity-50"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {workspaceMessages.length === 0 ? (
              <p className="text-xs text-rv-brown/65 dark:text-rv-darkMuted text-center py-6 px-3">
                Ask about your open Python code, terminal output, tracebacks, or click a quick action above.
              </p>
            ) : (
              workspaceMessages.map((msg) => {
                const isUser = msg.sender === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-2.5 rv-chatbot-msg-enter ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="w-7 h-7 rounded-lg bg-rv-gold/20 dark:bg-rv-gold/25 flex items-center justify-center text-rv-gold shrink-0 mt-0.5">
                        <Bot className="w-3.5 h-3.5" />
                      </div>
                    )}
                    <div
                      className={`rounded-2xl px-3.5 py-2.5 shadow-2xs max-w-[86%] overflow-hidden ${
                        isUser
                          ? 'bg-rv-gold text-rv-ivory text-xs font-medium'
                          : 'bg-white dark:bg-rv-darkSurface border border-rv-beige/80 dark:border-rv-darkBorder text-xs'
                      }`}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap leading-relaxed break-words">{msg.content}</p>
                      ) : (
                        <MarkdownRenderer content={msg.content} />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : !selectedRepoId ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4 space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-rv-gold/15 text-rv-gold flex items-center justify-center">
              <Bot className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-bold text-rv-brown dark:text-rv-darkText">
                No Repository Available
              </p>
              <p className="text-xs text-rv-brown/65 dark:text-rv-darkMuted max-w-xs">
                Import a GitHub repository first to start asking questions grounded in its source code.
              </p>
            </div>
          </div>
        ) : messagesLoading ? (
          <div className="h-full flex flex-col items-center justify-center text-rv-brown/60 dark:text-rv-darkMuted gap-2">
            <RefreshCw className="w-5 h-5 animate-spin text-rv-gold" />
            <span className="text-xs font-mono">Loading conversation...</span>
          </div>
        ) : messages.length === 0 ? (
          <div className="space-y-3">
            {indexingStatus?.status === 'not_indexed' && (
              <div className="p-2.5 rounded-xl border border-rv-gold/40 bg-rv-gold/10 text-[11px] text-rv-brown dark:text-rv-darkText flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Sparkles className="w-3.5 h-3.5 text-rv-gold shrink-0" />
                  <span className="leading-snug">
                    Overview & learning Q&A active. Index for deep code chunk search.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={startIndexing}
                  disabled={indexingActionLoading}
                  className="px-2 py-1 rounded-md bg-rv-gold hover:bg-rv-goldHover text-rv-ivory font-semibold text-[10px] shrink-0 transition-colors"
                >
                  Index
                </button>
              </div>
            )}

            <StarterPrompts
              compact={true}
              repoName={currentRepo ? `${currentRepo.owner}/${currentRepo.name}` : 'this repository'}
              repoType={currentRepo?.custom_type || currentRepo?.repository_type}
              onSelectPrompt={(prompt) => sendMessage(prompt)}
            />
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.sender === 'user';
            return (
              <div
                key={msg.id}
                className={`flex gap-2.5 rv-chatbot-msg-enter ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div className="w-7 h-7 rounded-lg bg-rv-gold/20 dark:bg-rv-gold/25 flex items-center justify-center text-rv-gold shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5" />
                  </div>
                )}

                <div
                  className={`rounded-2xl px-3.5 py-2.5 shadow-2xs max-w-[86%] overflow-hidden ${
                    isUser
                      ? 'bg-rv-gold text-rv-ivory text-xs font-medium'
                      : 'bg-white dark:bg-rv-darkSurface border border-rv-beige/80 dark:border-rv-darkBorder text-xs'
                  }`}
                >
                  {isUser ? (
                    <p className="whitespace-pre-wrap leading-relaxed break-words">{msg.content}</p>
                  ) : (
                    <div className="space-y-3">
                      <MarkdownRenderer content={msg.content} />

                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-3 pt-2.5 border-t border-rv-beige/60 dark:border-rv-darkBorder space-y-1.5">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold text-rv-brown dark:text-rv-darkText">
                            <Sparkles className="w-3 h-3 text-rv-gold" />
                            <span>Sources ({msg.sources.length})</span>
                          </div>
                          <div className="space-y-1.5">
                            {msg.sources.map((cit, idx) => (
                              <CitationCard
                                key={idx}
                                citation={cit as SourceCitation}
                                repoId={selectedRepoId || 0}
                              />
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {/* Typing Indicator */}
        {activeSending && (
          <div className="flex gap-2.5 justify-start rv-chatbot-msg-enter">
            <div className="w-7 h-7 rounded-lg bg-rv-gold/20 dark:bg-rv-gold/25 flex items-center justify-center text-rv-gold shrink-0 mt-0.5">
              <Bot className="w-3.5 h-3.5" />
            </div>
            <div className="rounded-2xl px-3.5 py-2.5 bg-white dark:bg-rv-darkSurface border border-rv-beige/80 dark:border-rv-darkBorder shadow-2xs flex items-center gap-2">
              <div className="flex items-center gap-1" aria-label="AI is typing">
                <span className="w-1.5 h-1.5 rounded-full bg-rv-gold rv-typing-dot" />
                <span className="w-1.5 h-1.5 rounded-full bg-rv-gold rv-typing-dot" />
                <span className="w-1.5 h-1.5 rounded-full bg-rv-gold rv-typing-dot" />
              </div>
              <span className="text-[11px] text-rv-brown/70 dark:text-rv-darkMuted font-mono">
                Generating grounded answer...
              </span>
            </div>
          </div>
        )}

        {/* Inline Error Banner */}
        {chatError && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-rv-rose/50 bg-rv-rose/15 text-rv-brown dark:text-rv-darkText text-xs flex items-start justify-between gap-2"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-rv-rose shrink-0 mt-0.5" />
              <div className="space-y-1 min-w-0">
                <p className="font-semibold break-words">{chatError}</p>
                {chatError.includes('GROQ_API_KEY') && (
                  <p className="text-[10px] text-rv-brown/70 dark:text-rv-darkMuted">
                    Add <code className="font-mono">GROQ_API_KEY</code> in{' '}
                    <code className="font-mono">backend/.env</code> to enable Groq Cloud responses.
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={clearError}
              aria-label="Dismiss error"
              className="p-0.5 rounded hover:bg-rv-beige/40 dark:hover:bg-rv-darkSurface2 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* MESSAGE INPUT */}
      <footer className="flex-shrink-0 p-3 border-t border-rv-beige/80 dark:border-rv-darkBorder bg-rv-ivory dark:bg-rv-darkSurface">
        <div className="rounded-xl border border-rv-beige dark:border-rv-darkBorder bg-white dark:bg-rv-darkSurface2 shadow-2xs focus-within:border-rv-gold focus-within:ring-2 focus-within:ring-rv-gold/25 transition-all">
          <textarea
            ref={textareaRef}
            value={inputQuestion}
            onChange={(e) => setInputQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={!isWorkspaceScope && !selectedRepoId}
            placeholder={
              isWorkspaceScope && workspaceContext
                ? `Ask about ${workspaceContext.activeFile || 'your Python code'}...`
                : !selectedRepoId
                  ? 'Select a repository to start chatting...'
                  : indexingStatus?.status === 'indexed'
                    ? `Ask about ${currentRepo?.name || 'this repository'}...`
                    : `Ask an overview or code question about ${currentRepo?.name || 'this repository'}...`
            }
            rows={2}
            aria-label="Message input"
            className="w-full px-3 py-2 text-xs text-rv-brown dark:text-rv-darkText placeholder-rv-brown/45 dark:placeholder-rv-darkMuted bg-transparent resize-none focus:outline-none"
          />

          <div className="flex items-center justify-between px-3 pb-2 pt-1 border-t border-rv-beige/40 dark:border-rv-darkBorder/50 text-[10px] text-rv-brown/55 dark:text-rv-darkMuted">
            <span>Enter to send • Shift+Enter newline</span>
            <button
              type="button"
              onClick={handleSendActive}
              disabled={!inputQuestion.trim() || activeSending || (!isWorkspaceScope && !selectedRepoId)}
              aria-label="Send message"
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rv-gold hover:bg-rv-goldHover active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed text-rv-ivory text-xs font-semibold shadow-2xs transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-rv-gold"
            >
              <span>Send</span>
              <Send className="w-3 h-3" />
            </button>
          </div>
        </div>
      </footer>
    </section>
  );
};
