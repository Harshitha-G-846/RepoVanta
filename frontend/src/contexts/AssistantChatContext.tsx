import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
} from 'react';
import { api } from '../services/api';
import {
  Repository,
  IndexingStatusResponse,
  ConversationResponse,
  ChatMessageResponse,
  WorkspaceChatContext,
  WorkspaceAIAction,
} from '../types';

export interface WorkspaceAssistantMessage {
  id: number;
  sender: 'user' | 'assistant';
  content: string;
  action?: WorkspaceAIAction;
  created_at: string;
}

interface AssistantChatContextValue {
  repositories: Repository[];
  selectedRepoId: number | null;
  currentRepo: Repository | undefined;
  indexingStatus: IndexingStatusResponse | null;
  indexingActionLoading: boolean;
  conversations: ConversationResponse[];
  selectedConversationId: number | null;
  messages: ChatMessageResponse[];
  messagesLoading: boolean;
  inputQuestion: string;
  sending: boolean;
  chatError: string | null;
  isOpen: boolean;
  isMinimized: boolean;
  hasUnreadReply: boolean;
  workspaceContext: WorkspaceChatContext | null;
  workspaceMessages: WorkspaceAssistantMessage[];
  workspaceSending: boolean;

  setInputQuestion: React.Dispatch<React.SetStateAction<string>>;
  setWorkspaceContext: React.Dispatch<React.SetStateAction<WorkspaceChatContext | null>>;
  sendWorkspaceAssist: (action: WorkspaceAIAction, questionOverride?: string) => Promise<void>;
  clearWorkspaceMessages: () => void;
  openPanel: () => void;
  closePanel: () => void;
  togglePanel: () => void;
  toggleMinimize: () => void;
  selectRepository: (repoId: number) => void;
  selectConversation: (conversationId: number | null) => void;
  startNewConversation: () => void;
  sendMessage: (questionOverride?: string) => Promise<void>;
  startIndexing: () => Promise<void>;
  clearError: () => void;
  refreshRepositories: () => Promise<void>;
}

const AssistantChatContext = createContext<AssistantChatContextValue | undefined>(undefined);

export const AssistantChatProvider: React.FC<{
  children: React.ReactNode;
  refreshTrigger?: number;
}> = ({ children, refreshTrigger = 0 }) => {
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [selectedRepoId, setSelectedRepoId] = useState<number | null>(null);

  const [indexingStatus, setIndexingStatus] = useState<IndexingStatusResponse | null>(null);
  const [indexingActionLoading, setIndexingActionLoading] = useState(false);

  const [conversations, setConversations] = useState<ConversationResponse[]>([]);
  const [selectedConversationId, setSelectedConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<ChatMessageResponse[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);

  const [inputQuestion, setInputQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Floating Widget UI State
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [hasUnreadReply, setHasUnreadReply] = useState(false);

  // Python Workspace IDE Context State
  const [workspaceContext, setWorkspaceContext] = useState<WorkspaceChatContext | null>(null);
  const [workspaceMessages, setWorkspaceMessages] = useState<WorkspaceAssistantMessage[]>([]);
  const [workspaceSending, setWorkspaceSending] = useState(false);

  // Refs to prevent redundant fetches and track live open/minimized state during async sends
  const loadedRepoRef = useRef<number | null>(null);
  const loadedConvRef = useRef<number | null>(null);
  const panelStateRef = useRef({ isOpen: false, isMinimized: false });

  useEffect(() => {
    panelStateRef.current = { isOpen, isMinimized };
  }, [isOpen, isMinimized]);

  const refreshRepositories = useCallback(async () => {
    try {
      const repos = await api.getRepositories();
      setRepositories(repos);

      setSelectedRepoId((prev) => {
        if (prev && repos.some((r) => r.id === prev)) {
          return prev;
        }
        if (repos.length > 0) {
          const readyRepo =
            repos.find((r) => r.status === 'completed' || r.status === 'ready') || repos[0];
          return readyRepo.id;
        }
        return null;
      });
    } catch (err) {
      console.error('Failed to load repositories for AI Assistant', err);
    }
  }, []);

  useEffect(() => {
    refreshRepositories();
  }, [refreshRepositories, refreshTrigger]);

  // Load indexing status and conversations only when selectedRepoId genuinely changes
  useEffect(() => {
    if (!selectedRepoId) return;
    if (loadedRepoRef.current === selectedRepoId) return;
    loadedRepoRef.current = selectedRepoId;

    setSelectedConversationId(null);
    loadedConvRef.current = null;
    setMessages([]);
    setChatError(null);

    let cancelled = false;

    const loadRepoContext = async () => {
      try {
        const [statusData, convList] = await Promise.all([
          api.getIndexingStatus(selectedRepoId).catch(() => null),
          api.getConversations(selectedRepoId).catch(() => []),
        ]);

        if (cancelled) return;
        if (statusData) setIndexingStatus(statusData);
        setConversations(convList);
        if (convList.length > 0) {
          setSelectedConversationId(convList[0].id);
        }
      } catch (err) {
        console.error('Failed to load assistant repository context', err);
      }
    };

    loadRepoContext();
    return () => {
      cancelled = true;
    };
  }, [selectedRepoId]);

  // Poll indexing status while active
  useEffect(() => {
    if (!selectedRepoId || indexingStatus?.status !== 'indexing') return;

    const interval = setInterval(async () => {
      try {
        const updated = await api.getIndexingStatus(selectedRepoId);
        setIndexingStatus(updated);
        if (updated.status !== 'indexing') {
          clearInterval(interval);
        }
      } catch (err) {
        console.error('Error polling indexing status', err);
      }
    }, 2500);

    return () => clearInterval(interval);
  }, [selectedRepoId, indexingStatus?.status]);

  // Load messages when selectedConversationId changes to an unloaded conversation
  useEffect(() => {
    if (!selectedConversationId) {
      loadedConvRef.current = null;
      setMessages([]);
      return;
    }

    if (loadedConvRef.current === selectedConversationId) return;
    loadedConvRef.current = selectedConversationId;

    let cancelled = false;

    const loadMessages = async () => {
      try {
        setMessagesLoading(true);
        const msgs = await api.getConversationMessages(selectedConversationId);
        if (!cancelled) {
          setMessages(msgs);
        }
      } catch (err) {
        console.error('Failed to load conversation messages', err);
      } finally {
        if (!cancelled) {
          setMessagesLoading(false);
        }
      }
    };

    loadMessages();
    return () => {
      cancelled = true;
    };
  }, [selectedConversationId]);

  const openPanel = useCallback(() => {
    setIsOpen(true);
    setIsMinimized(false);
    setHasUnreadReply(false);
  }, []);

  const closePanel = useCallback(() => {
    setIsOpen(false);
    setIsMinimized(false);
  }, []);

  const togglePanel = useCallback(() => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        setIsMinimized(false);
        setHasUnreadReply(false);
      }
      return next;
    });
  }, []);

  const toggleMinimize = useCallback(() => {
    setIsMinimized((prev) => {
      const next = !prev;
      if (!next) {
        setHasUnreadReply(false);
      }
      return next;
    });
  }, []);

  const selectRepository = useCallback((repoId: number) => {
    setSelectedRepoId(repoId);
  }, []);

  const selectConversation = useCallback((conversationId: number | null) => {
    if (conversationId === null) {
      loadedConvRef.current = null;
      setMessages([]);
    }
    setSelectedConversationId(conversationId);
    setChatError(null);
  }, []);

  const startNewConversation = useCallback(() => {
    loadedConvRef.current = null;
    setSelectedConversationId(null);
    setMessages([]);
    setChatError(null);
  }, []);

  const startIndexing = useCallback(async () => {
    if (!selectedRepoId) return;
    try {
      setIndexingActionLoading(true);
      const res = await api.startIndexing(selectedRepoId);
      setIndexingStatus(res);
    } catch (err: any) {
      setChatError(err.message || 'Failed to start repository indexing.');
    } finally {
      setIndexingActionLoading(false);
    }
  }, [selectedRepoId]);

  const sendMessage = useCallback(
    async (questionOverride?: string) => {
      const text = (questionOverride ?? inputQuestion).trim();
      if (!text || !selectedRepoId || sending) return;

      const usingInputBox = questionOverride === undefined;
      if (usingInputBox) {
        setInputQuestion('');
      }
      setChatError(null);

      const tempId = Date.now();
      const tempUserMsg: ChatMessageResponse = {
        id: tempId,
        conversation_id: selectedConversationId || 0,
        sender: 'user',
        content: text,
        created_at: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, tempUserMsg]);

      try {
        setSending(true);
        const response = await api.sendChatMessage(
          selectedRepoId,
          text,
          selectedConversationId || undefined
        );

        // Update active conversation ID without wiping newly appended messages
        if (!selectedConversationId || selectedConversationId !== response.conversation_id) {
          loadedConvRef.current = response.conversation_id;
          setSelectedConversationId(response.conversation_id);
          const updatedConvs = await api.getConversations(selectedRepoId);
          setConversations(updatedConvs);
        }

        const assistantMsg: ChatMessageResponse = {
          id: response.message_id,
          conversation_id: response.conversation_id,
          sender: 'assistant',
          content: response.answer,
          sources: response.citations,
          created_at: new Date().toISOString(),
        };

        setMessages((prev) => [...prev, assistantMsg]);

        if (!panelStateRef.current.isOpen || panelStateRef.current.isMinimized) {
          setHasUnreadReply(true);
        }
      } catch (err: any) {
        // Remove temp optimistic bubble and restore typed input so user doesn't lose work
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        if (usingInputBox) {
          setInputQuestion(text);
        }
        setChatError(err.message || 'Failed to generate assistant response.');
      } finally {
        setSending(false);
      }
    },
    [inputQuestion, selectedRepoId, selectedConversationId, sending]
  );

  const clearError = useCallback(() => setChatError(null), []);
  const clearWorkspaceMessages = useCallback(() => setWorkspaceMessages([]), []);

  const sendWorkspaceAssist = useCallback(
    async (action: WorkspaceAIAction, questionOverride?: string) => {
      if (!workspaceContext || workspaceSending) return;
      const actionLabels: Record<WorkspaceAIAction, string> = {
        explain_code: 'Explain this Python code step by step.',
        explain_error: 'Explain why this error occurred and how I can fix it.',
        give_hint: 'Give me a helpful hint without spoiling the complete solution.',
        explain_test_failure: 'Why did my code fail the test cases?',
        suggest_improvement: 'Suggest code quality or algorithm improvements.',
        explain_output: 'Explain what this program output means.',
        custom: '',
      };

      const usingInputBox = questionOverride === undefined && action === 'custom';
      const promptText = (questionOverride ?? (action === 'custom' ? inputQuestion : actionLabels[action])).trim();
      if (!promptText) return;

      if (usingInputBox) {
        setInputQuestion('');
      }
      setChatError(null);

      const tempUserMsg: WorkspaceAssistantMessage = {
        id: Date.now(),
        sender: 'user',
        content: promptText,
        action,
        created_at: new Date().toISOString(),
      };
      setWorkspaceMessages((prev) => [...prev, tempUserMsg]);

      try {
        setWorkspaceSending(true);
        const historyPayload = workspaceMessages.slice(-8).map((m) => ({
          role: m.sender === 'user' ? 'user' : 'assistant',
          content: m.content,
        }));
        const res = await api.workspaceAiAssist({
          action,
          question: promptText,
          mode: workspaceContext.mode,
          active_file: workspaceContext.activeFile,
          code: workspaceContext.code,
          stdout: workspaceContext.stdout,
          stderr: workspaceContext.stderr,
          exercise_title: workspaceContext.exerciseTitle,
          exercise_instructions: workspaceContext.exerciseInstructions,
          test_feedback: workspaceContext.testFeedback,
          conversation_history: historyPayload,
        });

        setWorkspaceMessages((prev) => [
          ...prev,
          {
            id: Date.now() + 1,
            sender: 'assistant',
            content: res.answer,
            action,
            created_at: new Date().toISOString(),
          },
        ]);

        if (!panelStateRef.current.isOpen || panelStateRef.current.isMinimized) {
          setHasUnreadReply(true);
        }
      } catch (err: any) {
        setChatError(err?.message || 'Failed to get workspace AI assistance.');
      } finally {
        setWorkspaceSending(false);
      }
    },
    [workspaceContext, workspaceSending, inputQuestion, workspaceMessages]
  );

  const currentRepo = repositories.find((r) => r.id === selectedRepoId);

  return (
    <AssistantChatContext.Provider
      value={{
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
        setWorkspaceContext,
        sendWorkspaceAssist,
        clearWorkspaceMessages,
        openPanel,
        closePanel,
        togglePanel,
        toggleMinimize,
        selectRepository,
        selectConversation,
        startNewConversation,
        sendMessage,
        startIndexing,
        clearError,
        refreshRepositories,
      }}
    >
      {children}
    </AssistantChatContext.Provider>
  );
};

export function useAssistantChat(): AssistantChatContextValue {
  const ctx = useContext(AssistantChatContext);
  if (!ctx) {
    throw new Error('useAssistantChat must be used within an AssistantChatProvider');
  }
  return ctx;
}
