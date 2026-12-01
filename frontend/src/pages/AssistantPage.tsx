import React, { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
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
} from 'lucide-react';
import { useAssistantChat } from '../contexts/AssistantChatContext';
import { SourceCitation } from '../types';
import { CitationCard } from '../components/assistant/CitationCard';
import { MarkdownRenderer } from '../components/assistant/MarkdownRenderer';
import { StarterPrompts } from '../components/assistant/StarterPrompts';

export const AssistantPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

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
    setInputQuestion,
    selectRepository,
    selectConversation,
    startNewConversation,
    sendMessage,
    startIndexing,
  } = useAssistantChat();

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const repoParam = searchParams.get('repo');
    if (repoParam && repositories.length > 0) {
      const parsedId = parseInt(repoParam, 10);
      if (repositories.some((r) => r.id === parsedId) && parsedId !== selectedRepoId) {
        selectRepository(parsedId);
      }
    }
  }, [searchParams, repositories, selectedRepoId, selectRepository]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="h-[calc(100vh-4rem)] flex flex-col overflow-hidden bg-rv-ivory dark:bg-rv-darkBg">
      {/* Top Bar: Repository Switcher & Indexing Status */}
      <div className="h-14 px-4 border-b border-rv-beige/70 dark:border-rv-darkBorder bg-rv-ivory dark:bg-rv-darkSurface flex items-center justify-between gap-4 flex-shrink-0 z-10">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <Bot className="w-5 h-5 text-rv-gold" />
            <span className="text-xs font-bold uppercase tracking-wider text-rv-brown/70 dark:text-rv-darkMuted hidden sm:inline">
              Repository:
            </span>
          </div>

          <div className="relative">
            <select
              value={selectedRepoId || ''}
              onChange={(e) => selectRepository(Number(e.target.value))}
              className="appearance-none pl-3 pr-8 py-1.5 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-white/80 dark:bg-rv-darkSurface2 text-xs font-bold font-mono text-rv-brown dark:text-rv-darkText focus:outline-none focus:ring-2 focus:ring-rv-gold/50 cursor-pointer"
            >
              {repositories.map((repo) => (
                <option key={repo.id} value={repo.id}>
                  {repo.owner}/{repo.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-rv-brown/60 dark:text-rv-darkMuted absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          {currentRepo && (
            <button
              onClick={() => navigate(`/explorer/${currentRepo.id}`)}
              className="hidden md:flex items-center gap-1 text-xs text-rv-brown/60 hover:text-rv-gold dark:text-rv-darkMuted dark:hover:text-rv-gold transition-colors font-mono"
              title="Open repository in Code Explorer"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Explore Code</span>
            </button>
          )}
        </div>

        {/* Indexing Status Badge & Action */}
        <div className="flex items-center gap-3">
          {indexingStatus?.status === 'indexed' && (
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Vector Indexed ({indexingStatus.chunk_count} chunks)</span>
              </span>
              <button
                onClick={startIndexing}
                disabled={indexingActionLoading}
                className="text-[11px] text-rv-brown/60 dark:text-rv-darkMuted hover:text-rv-gold transition-colors font-medium underline"
                title="Re-compute vectors"
              >
                Re-index
              </button>
            </div>
          )}

          {indexingStatus?.status === 'indexing' && (
            <div className="flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
              <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-600 dark:text-amber-400" />
              <span className="truncate max-w-[200px] sm:max-w-none">{indexingStatus.message || 'Indexing chunks...'}</span>
            </div>
          )}

          {indexingStatus?.status === 'failed' && (
            <div className="flex items-center gap-2">
              <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300 border border-red-200 dark:border-red-800">
                <AlertCircle className="w-3.5 h-3.5 text-rv-rose" />
                <span>Indexing Failed</span>
              </span>
              <button
                onClick={startIndexing}
                disabled={indexingActionLoading}
                className="px-2 py-0.5 rounded bg-rv-rose text-white text-xs font-semibold hover:bg-rv-rose/90 transition-colors"
              >
                Retry
              </button>
            </div>
          )}

          {(!indexingStatus || indexingStatus.status === 'not_indexed') && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-rv-brown/60 dark:text-rv-darkMuted hidden sm:inline">
                Not indexed for AI search
              </span>
              <button
                onClick={startIndexing}
                disabled={indexingActionLoading}
                className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-rv-gold hover:bg-rv-goldHover text-rv-ivory text-xs font-semibold shadow-xs transition-colors"
              >
                {indexingActionLoading ? (
                  <RefreshCw className="w-3 h-3 animate-spin" />
                ) : (
                  <Database className="w-3 h-3" />
                )}
                <span>Index Repository</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Container: Threads sidebar + Chat pane */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Sidebar: Threads / Conversations */}
        <div className="w-64 border-r border-rv-beige/70 dark:border-rv-darkBorder bg-rv-beige/20 dark:bg-rv-darkSurface flex flex-col flex-shrink-0 hidden md:flex">
          <div className="p-3 border-b border-rv-beige/70 dark:border-rv-darkBorder">
            <button
              onClick={startNewConversation}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-rv-beige dark:border-rv-darkBorder bg-white/80 dark:bg-rv-darkSurface2 text-rv-brown dark:text-rv-darkText hover:border-rv-gold/60 text-xs font-bold transition-all shadow-xs"
            >
              <Plus className="w-3.5 h-3.5 text-rv-gold" />
              <span>New Conversation</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-rv-brown/50 dark:text-rv-darkMuted">
              Conversation Threads
            </div>

            {conversations.length === 0 ? (
              <div className="p-4 text-center text-xs text-rv-brown/50 dark:text-rv-darkMuted">
                No conversations yet.
              </div>
            ) : (
              conversations.map((conv) => {
                const isActive = conv.id === selectedConversationId;
                return (
                  <button
                    key={conv.id}
                    onClick={() => selectConversation(conv.id)}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors flex items-start gap-2 ${
                      isActive
                        ? 'bg-rv-gold/15 dark:bg-rv-gold/25 font-bold text-rv-brown dark:text-rv-darkText border border-rv-gold/40'
                        : 'text-rv-brown/70 dark:text-rv-darkMuted hover:bg-rv-beige/40 dark:hover:bg-rv-darkSurface2 hover:text-rv-brown'
                    }`}
                  >
                    <MessageSquare className="w-3.5 h-3.5 mt-0.5 text-rv-gold flex-shrink-0" />
                    <span className="truncate flex-1">{conv.title}</span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Central Chat View */}
        <div className="flex-1 flex flex-col h-full overflow-hidden bg-white/50 dark:bg-rv-darkBg">
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
            {messagesLoading ? (
              <div className="h-full flex flex-col items-center justify-center text-rv-brown/50 dark:text-rv-darkMuted gap-2">
                <RefreshCw className="w-5 h-5 animate-spin text-rv-gold" />
                <span className="text-xs font-mono">Loading conversation messages...</span>
              </div>
            ) : messages.length === 0 ? (
              <div className="space-y-4">
                {indexingStatus?.status === 'not_indexed' && (
                  <div className="max-w-2xl mx-auto p-3.5 rounded-xl border border-amber-300/60 dark:border-amber-900/40 bg-amber-50/50 dark:bg-amber-950/20 text-xs text-amber-900 dark:text-amber-300 flex items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-rv-gold shrink-0" />
                      <span>
                        Repository overview & learning questions are available. Click <strong>Index Repository</strong> to enable deep code-level semantic search.
                      </span>
                    </div>
                    <button
                      onClick={startIndexing}
                      disabled={indexingActionLoading}
                      className="px-2.5 py-1 rounded-lg bg-rv-gold text-white font-semibold text-[11px] hover:bg-rv-goldHover shrink-0 transition-colors"
                    >
                      Index Now
                    </button>
                  </div>
                )}
                <StarterPrompts
                  repoName={currentRepo ? `${currentRepo.owner}/${currentRepo.name}` : 'this codebase'}
                  repoType={currentRepo?.custom_type || currentRepo?.repository_type}
                  onSelectPrompt={(p) => sendMessage(p)}
                />
              </div>
            ) : (
              messages.map((msg) => {
                const isUser = msg.sender === 'user';
                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 max-w-4xl mx-auto ${isUser ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isUser && (
                      <div className="w-8 h-8 rounded-xl bg-rv-gold/20 dark:bg-rv-gold/30 flex items-center justify-center text-rv-gold flex-shrink-0 mt-1">
                        <Bot className="w-4 h-4" />
                      </div>
                    )}

                    <div
                      className={`rounded-2xl px-4 py-3.5 shadow-xs max-w-2xl sm:max-w-3xl overflow-hidden ${
                        isUser
                          ? 'bg-rv-gold text-rv-ivory font-medium text-sm'
                          : 'bg-white dark:bg-rv-darkSurface border border-rv-beige/80 dark:border-rv-darkBorder'
                      }`}
                    >
                      {isUser ? (
                        <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                      ) : (
                        <div className="space-y-4">
                          <MarkdownRenderer content={msg.content} />

                          {msg.sources && msg.sources.length > 0 && (
                            <div className="mt-4 pt-4 border-t border-rv-beige/60 dark:border-rv-darkBorder space-y-2">
                              <div className="flex items-center gap-1.5 text-xs font-bold text-rv-brown dark:text-rv-darkText">
                                <Sparkles className="w-3.5 h-3.5 text-rv-gold" />
                                <span>Source Citations ({msg.sources.length} grounded references)</span>
                              </div>
                              <div className="space-y-2">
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

            {sending && (
              <div className="flex gap-3 max-w-4xl mx-auto justify-start">
                <div className="w-8 h-8 rounded-xl bg-rv-gold/20 dark:bg-rv-gold/30 flex items-center justify-center text-rv-gold flex-shrink-0 mt-1">
                  <Bot className="w-4 h-4" />
                </div>
                <div className="rounded-2xl px-4 py-3.5 bg-white dark:bg-rv-darkSurface border border-rv-beige/80 dark:border-rv-darkBorder shadow-xs">
                  <div className="flex items-center gap-2 text-xs text-rv-brown/70 dark:text-rv-darkMuted font-mono">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin text-rv-gold" />
                    <span>Searching codebase vectors and generating grounded response...</span>
                  </div>
                </div>
              </div>
            )}

            {chatError && (
              <div className="max-w-4xl mx-auto p-3.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50/80 dark:bg-red-950/40 text-rv-rose text-xs flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">{chatError}</p>
                  {chatError.includes('GROQ_API_KEY') && (
                    <p className="text-[11px] text-rv-brown/70 dark:text-rv-darkMuted">
                      To configure Groq, add <code className="font-mono bg-white dark:bg-rv-darkBg px-1 py-0.5 rounded">GROQ_API_KEY=your_key</code> in <code className="font-mono bg-white dark:bg-rv-darkBg px-1 py-0.5 rounded">backend/.env</code> and restart the backend.
                    </p>
                  )}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <div className="p-4 border-t border-rv-beige/70 dark:border-rv-darkBorder bg-rv-ivory dark:bg-rv-darkSurface">
            <div className="max-w-4xl mx-auto">
              <div className="relative rounded-xl border border-rv-beige dark:border-rv-darkBorder bg-white dark:bg-rv-darkSurface2 shadow-xs focus-within:border-rv-gold/70 focus-within:ring-2 focus-within:ring-rv-gold/20 transition-all">
                <textarea
                  ref={textareaRef}
                  value={inputQuestion}
                  onChange={(e) => setInputQuestion(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    indexingStatus?.status === 'indexed'
                      ? `Ask any question about ${currentRepo ? currentRepo.name : 'the codebase'}... (Enter to send, Shift+Enter for newline)`
                      : 'Ask an overview question or index this repository above...'
                  }
                  rows={2}
                  className="w-full px-3.5 py-2.5 text-xs text-rv-brown dark:text-rv-darkText placeholder-rv-brown/40 dark:placeholder-rv-darkMuted bg-transparent resize-none focus:outline-none"
                />

                <div className="flex items-center justify-between px-3 pb-2 pt-1 border-t border-rv-beige/30 dark:border-rv-darkBorder/40 text-[11px] text-rv-brown/50 dark:text-rv-darkMuted">
                  <span>Press <kbd className="px-1 py-0.5 rounded bg-rv-beige/40 dark:bg-rv-darkSurface font-mono text-[10px]">Enter</kbd> to send</span>
                  <button
                    onClick={() => sendMessage()}
                    disabled={!inputQuestion.trim() || sending}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rv-gold hover:bg-rv-goldHover disabled:opacity-50 text-rv-ivory text-xs font-semibold shadow-xs transition-colors"
                  >
                    <span>Send</span>
                    <Send className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
