import { create } from 'zustand';
import {
  clearKnowledgeDocuments,
  deleteKnowledgeDocument,
  fetchKnowledgeDocuments,
  streamAgentChat,
  uploadKnowledgeDocuments
} from '@/services/qwen';
import type { ChatMessage, ChatSession, KnowledgeDocument, QwenMessage, ToolInvocation } from '@/types/chat';

const SESSION_STORAGE_KEY = 'react-agent-yi-sessions-v1';
const ACTIVE_SESSION_KEY = 'react-agent-yi-active-session-id-v1';

function uid(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

function createMessage(role: ChatMessage['role'], content: string): ChatMessage {
  return {
    id: uid(role),
    role,
    content,
    createdAt: Date.now(),
    status: 'idle'
  };
}

function createInitialAssistantMessage(content: string) {
  const message = createMessage('assistant', content);
  message.status = 'done';
  return message;
}

function createSession(title = '新对话'): ChatSession {
  const now = Date.now();
  return {
    id: uid('session'),
    title,
    createdAt: now,
    updatedAt: now,
    messages: [createInitialAssistantMessage('你好，我是你的 react-agent-yi 助手。你可以直接提问，也可以先上传资料，让我通过后端向量检索结合工具调用来回答。')]
  };
}

function toConversationMessages(messages: ChatMessage[]): QwenMessage[] {
  return messages
    .filter((message) => message.role === 'user' || message.role === 'assistant')
    .slice(-12)
    .map((message) => ({
      role: message.role as 'user' | 'assistant',
      content: message.content
    }));
}

function mergeTool(tools: ToolInvocation[], nextTool: ToolInvocation) {
  const current = tools.find((item) => item.id === nextTool.id);
  if (current) {
    Object.assign(current, nextTool);
    return;
  }
  tools.push(nextTool);
}

function buildSessionTitle(messages: ChatMessage[]) {
  const userMessage = messages.find((message) => message.role === 'user' && message.content.trim());
  if (!userMessage) return '新对话';
  return userMessage.content.trim().slice(0, 24) || '新对话';
}

function serializeSessions(sessions: ChatSession[]) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessions));
}

function deserializeSessions() {
  if (typeof window === 'undefined') {
    return { sessions: [createSession()], activeSessionId: '' };
  }

  const raw = localStorage.getItem(SESSION_STORAGE_KEY);
  const activeSessionId = localStorage.getItem(ACTIVE_SESSION_KEY) || '';

  if (!raw) {
    const session = createSession();
    return { sessions: [session], activeSessionId: session.id };
  }

  try {
    const parsed = JSON.parse(raw) as ChatSession[];
    if (!Array.isArray(parsed) || !parsed.length) {
      const session = createSession();
      return { sessions: [session], activeSessionId: session.id };
    }

    const normalized = parsed.map((session) => {
      const title = typeof session.title === 'string' && session.title.trim() ? session.title : '新对话';
      const messages = Array.isArray(session.messages) && session.messages.length
        ? session.messages
        : [createInitialAssistantMessage('你好，我是你的 react-agent-yi 助手。')];

      return {
        ...session,
        title,
        messages,
        updatedAt: typeof session.updatedAt === 'number' ? session.updatedAt : Date.now(),
        createdAt: typeof session.createdAt === 'number' ? session.createdAt : Date.now()
      };
    });

    return {
      sessions: normalized,
      activeSessionId: normalized.some((session) => session.id === activeSessionId) ? activeSessionId : normalized[0].id
    };
  } catch {
    const session = createSession();
    return { sessions: [session], activeSessionId: session.id };
  }
}

interface ChatState {
  sessions: ChatSession[];
  activeConversationId: string;
  input: string;
  isResponding: boolean;
  documents: KnowledgeDocument[];
  ragEnabled: boolean;
  errorMessage: string;
  noticeMessage: string;
  sidebarOpen: boolean;
  abortController: AbortController | null;
  theme: 'light' | 'dark';
}

interface ChatActions {
  persistSessions: () => void;
  touchActiveSession: () => void;
  refreshDocuments: () => Promise<void>;
  uploadKnowledge: (files: FileList | File[]) => Promise<void>;
  removeDocument: (id: string) => Promise<void>;
  clearKnowledge: () => Promise<void>;
  appendInput: (text: string) => void;
  switchSession: (sessionId: string) => void;
  createNewSession: () => void;
  deleteSession: (sessionId: string) => void;
  clearMessages: () => void;
  startFreshConversation: () => void;
  toggleRag: () => void;
  toggleSidebar: () => void;
  closeSidebar: () => void;
  toggleTheme: () => void;
  stopStreaming: () => void;
  sendMessage: (raw?: string) => Promise<void>;
}

const initialState = deserializeSessions();

function getInitialTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'dark';
  const stored = localStorage.getItem('react-agent-yi-theme');
  if (stored === 'light' || stored === 'dark') return stored;
  if (window.matchMedia('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'dark';
}

function applyTheme(theme: 'light' | 'dark') {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
  }
}

const initialTheme = getInitialTheme();
applyTheme(initialTheme);

export const useChatStore = create<ChatState & ChatActions>((set, get) => ({
  sessions: initialState.sessions,
  activeConversationId: initialState.activeSessionId || initialState.sessions[0].id,
  input: '',
  isResponding: false,
  documents: [],
  ragEnabled: true,
  errorMessage: '',
  noticeMessage: '',
  sidebarOpen: false,
  abortController: null,
  theme: initialTheme,

  persistSessions: () => {
    const { sessions, activeConversationId } = get();
    serializeSessions(sessions);
    if (typeof window !== 'undefined') {
      localStorage.setItem(ACTIVE_SESSION_KEY, activeConversationId);
    }
  },

  touchActiveSession: () => {
    const { sessions, activeConversationId } = get();
    const activeSession = sessions.find((session) => session.id === activeConversationId) || sessions[0];
    activeSession.updatedAt = Date.now();
    activeSession.title = buildSessionTitle(activeSession.messages);
    set({ sessions: [...sessions] });
    get().persistSessions();
  },

  refreshDocuments: async () => {
    try {
      const documents = await fetchKnowledgeDocuments();
      set({ documents, errorMessage: '' });
    } catch (error) {
      set({ errorMessage: error instanceof Error ? error.message : '加载知识库失败' });
    }
  },

  uploadKnowledge: async (files: FileList | File[]) => {
    set({ noticeMessage: '' });
    try {
      const uploaded = await uploadKnowledgeDocuments(files);
      set((state) => ({
        documents: [...state.documents, ...uploaded],
        errorMessage: '',
        noticeMessage: uploaded.length ? `已成功导入 ${uploaded.length} 份知识文件。` : '',
        sidebarOpen: true
      }));
    } catch (error) {
      set({ errorMessage: error instanceof Error ? error.message : '上传知识库失败' });
    }
  },

  removeDocument: async (id: string) => {
    set({ noticeMessage: '' });
    try {
      await deleteKnowledgeDocument(id);
      set((state) => ({
        documents: state.documents.filter((item) => item.id !== id),
        errorMessage: '',
        noticeMessage: '知识文件已移除。'
      }));
    } catch (error) {
      set({ errorMessage: error instanceof Error ? error.message : '删除知识库失败' });
    }
  },

  clearKnowledge: async () => {
    set({ noticeMessage: '' });
    try {
      await clearKnowledgeDocuments();
      set({ documents: [], errorMessage: '', noticeMessage: '知识库已清空。' });
    } catch (error) {
      set({ errorMessage: error instanceof Error ? error.message : '清空知识库失败' });
    }
  },

  appendInput: (text: string) => {
    set({ input: text });
  },

  switchSession: (sessionId: string) => {
    const { activeConversationId, isResponding } = get();
    if (sessionId === activeConversationId || isResponding) return;
    set({ activeConversationId: sessionId, input: '', errorMessage: '', noticeMessage: '' });
    get().persistSessions();
    get().closeSidebar();
  },

  createNewSession: () => {
    const { isResponding, sessions } = get();
    if (isResponding) return;
    const session = createSession();
    set({
      sessions: [session, ...sessions.filter((item) => item.id !== session.id)],
      activeConversationId: session.id,
      input: '',
      errorMessage: '',
      noticeMessage: '已创建新的对话。'
    });
    get().persistSessions();
    get().closeSidebar();
  },

  deleteSession: (sessionId: string) => {
    const { isResponding, sessions, activeConversationId } = get();
    if (isResponding || sessions.length === 1) return;

    const nextSessions = sessions.filter((session) => session.id !== sessionId);
    if (!nextSessions.length) return;

    set({
      sessions: nextSessions,
      activeConversationId: activeConversationId === sessionId ? nextSessions[0].id : activeConversationId,
      noticeMessage: '会话已删除。',
      errorMessage: ''
    });
    get().persistSessions();
  },

  clearMessages: () => {
    const { isResponding, sessions, activeConversationId } = get();
    if (isResponding) return;

    const activeSession = sessions.find((session) => session.id === activeConversationId) || sessions[0];
    activeSession.messages = [createInitialAssistantMessage('新的会话已开始。你可以继续提问，或者上传文件后让我使用向量知识库来辅助回答。')];
    activeSession.updatedAt = Date.now();
    activeSession.title = '新对话';
    set({
      sessions: [...sessions],
      input: '',
      errorMessage: '',
      noticeMessage: '当前会话已清空。'
    });
    get().persistSessions();
  },

  startFreshConversation: () => {
    get().createNewSession();
  },

  toggleRag: () => {
    set((state) => ({
      ragEnabled: !state.ragEnabled,
      noticeMessage: !state.ragEnabled ? '已启用 RAG 检索。' : '已关闭 RAG 检索。'
    }));
  },

  toggleSidebar: () => {
    set((state) => ({ sidebarOpen: !state.sidebarOpen }));
  },

  closeSidebar: () => {
    set({ sidebarOpen: false });
  },

  toggleTheme: () => {
    set((state) => {
      const next = state.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      if (typeof window !== 'undefined') {
        localStorage.setItem('react-agent-yi-theme', next);
      }
      return { theme: next };
    });
  },

  stopStreaming: () => {
    const { abortController, sessions, activeConversationId } = get();
    abortController?.abort();
    set({ abortController: null, isResponding: false });

    const activeSession = sessions.find((session) => session.id === activeConversationId) || sessions[0];
    const assistantMessage = [...activeSession.messages].reverse().find(
      (message) => message.role === 'assistant' && message.status === 'streaming'
    );
    if (assistantMessage) {
      assistantMessage.status = assistantMessage.content.trim() ? 'done' : 'error';
      if (!assistantMessage.content.trim()) {
        assistantMessage.content = '已停止本次输出。';
      }
    }

    set({ sessions: [...sessions], noticeMessage: '已停止生成。' });
  },

  sendMessage: async (raw?: string) => {
    const { input, isResponding, sessions, activeConversationId, ragEnabled } = get();
    const content = (raw ?? input).trim();
    if (!content || isResponding) return;

    set({ errorMessage: '', noticeMessage: '' });

    const activeSession = sessions.find((session) => session.id === activeConversationId) || sessions[0];
    const userMessage = createMessage('user', content);
    activeSession.messages.push(userMessage);

    const assistantMessageDraft: ChatMessage = {
      id: uid('assistant'),
      role: 'assistant',
      content: '',
      createdAt: Date.now(),
      status: 'streaming',
      citations: [],
      tools: []
    };
    activeSession.messages.push(assistantMessageDraft);
    const assistantMessage = activeSession.messages[activeSession.messages.length - 1];

    set({ input: '', isResponding: true, sessions: [...sessions] });
    get().touchActiveSession();

    const controller = new AbortController();
    set({ abortController: controller });

    let rafId: number | null = null;

    function flushTokens() {
      if (rafId === null) return;
      rafId = null;
      set({ sessions: [...get().sessions] });
      get().touchActiveSession();
    }

    function scheduleRender() {
      if (rafId === null) {
        rafId = requestAnimationFrame(flushTokens);
      }
    }

    try {
      await streamAgentChat(
        [
          ...(ragEnabled
            ? []
            : [{
                role: 'user' as const,
                content: '请注意：本轮对话用户关闭了 RAG，如果不是必须，不要调用 retrieve_knowledge。'
              }]),
          ...toConversationMessages(activeSession.messages.slice(0, -1))
        ],
        (event) => {
          const state = get();
          if (event.type === 'token' && event.token) {
            assistantMessage.content += event.token;
            scheduleRender();
            return;
          }
          if (event.type === 'tool' && event.tool) {
            flushTokens();
            mergeTool(assistantMessage.tools ?? (assistantMessage.tools = []), event.tool);
            set({ sessions: [...state.sessions] });
            state.touchActiveSession();
            return;
          }
          if (event.type === 'citations' && event.citations) {
            return;
          }
          if (event.type === 'error') {
            flushTokens();
            assistantMessage.status = 'error';
            assistantMessage.content = event.details
              ? `${event.message || '请求失败'}\n${event.details}`
              : event.message || '请求失败';
            set({ errorMessage: assistantMessage.content, sessions: [...state.sessions] });
            state.touchActiveSession();
            return;
          }
          if (event.type === 'done') {
            flushTokens();
            if (event.content) assistantMessage.content = event.content;
            assistantMessage.citations = event.citations || [];
            if (event.tools?.length) assistantMessage.tools = event.tools;
            if (assistantMessage.status !== 'error') assistantMessage.status = 'done';
            set({ sessions: [...state.sessions] });
            state.touchActiveSession();
          }
        },
        controller.signal
      );

      if (!controller.signal.aborted && assistantMessage.status !== 'error') {
        assistantMessage.status = 'done';
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      assistantMessage.status = 'error';
      assistantMessage.content = error instanceof Error ? error.message : '请求失败，请稍后重试。';
      set({ errorMessage: assistantMessage.content, sessions: [...get().sessions] });
    } finally {
      if (get().abortController === controller) {
        set({ abortController: null });
      }
      set({ isResponding: false });
      get().touchActiveSession();
    }
  }
}));
