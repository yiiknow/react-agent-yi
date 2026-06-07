import { lazy, Suspense, useEffect } from 'react';
import ComposerPanel from './components/ComposerPanel';
import ErrorBoundary from './components/ErrorBoundary';
import KnowledgePanel from './components/KnowledgePanel';
import SessionPanel from './components/SessionPanel';
import TopBar from './components/TopBar';
import { useSpeechRecognition } from './hooks/useSpeechRecognition';
import { useChatStore } from './stores/chat';

const ChatPanel = lazy(() => import('./components/ChatPanel'));

function App() {
  const store = useChatStore();
  const speech = useSpeechRecognition((text) => {
    store.appendInput(text);
  });

  useEffect(() => {
    store.refreshDocuments();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function handleVoice() {
    if (speech.status === 'recording') {
      speech.stop();
      return;
    }
    if (speech.status === 'idle') {
      speech.start();
    }
  }

  const activeSession = store.sessions.find((s) => s.id === store.activeConversationId) || store.sessions[0];

  return (
    <main className="yuan-agent-page">
      {store.sidebarOpen && (
        <div className="mobile-mask" onClick={store.closeSidebar} />
      )}

      <section className="app-layout">
        <aside className={`sidebar-shell${store.sidebarOpen ? ' sidebar-open' : ''}`}>
          <div className="sidebar-topbar mobile-only">
            <button className="nav-icon-button" onClick={store.closeSidebar}>✕</button>
            <span>菜单</span>
          </div>

          <div className="sidebar-branding">
            <div className="logo-glyph" aria-hidden="true">
              <span className="logo-core">✦</span>
              <span className="logo-orbit logo-orbit-a" />
              <span className="logo-orbit logo-orbit-b" />
            </div>
            <div className="brand-copy">
              <p className="sidebar-overline">react-agent-yi workspace</p>
              <h2>react-agent-yi</h2>
              <span className="brand-subline">多模态知识协作台</span>
            </div>
          </div>

          <nav className="sidebar-nav">
            <button
              className="nav-entry nav-entry-primary"
              disabled={store.isResponding}
              onClick={store.startFreshConversation}
            >
              发起新对话
            </button>
          </nav>

          <div className="sidebar-divider" />

          <SessionPanel
            activeSessionId={store.activeConversationId}
            disabled={store.isResponding}
            sessions={store.sessions}
            onDeleteSession={store.deleteSession}
            onNewSession={store.startFreshConversation}
            onSwitchSession={store.switchSession}
          />

          <div className="sidebar-divider" />

          <KnowledgePanel
            documents={store.documents}
            onClear={store.clearKnowledge}
            onRemove={store.removeDocument}
            onUpload={store.uploadKnowledge}
          />

          <div className="sidebar-footer">
            <button className="nav-entry">设置和帮助</button>
          </div>
        </aside>

        <section className="main-shell">
          <TopBar
            conversationId={store.activeConversationId}
            disabled={store.isResponding}
            documentCount={store.documents.length}
            isResponding={store.isResponding}
            messageCount={activeSession?.messages.length ?? 0}
            ragEnabled={store.ragEnabled}
            onMenu={store.toggleSidebar}
            onNewSession={store.startFreshConversation}
            onStop={store.stopStreaming}
            onToggleRag={store.toggleRag}
            onToggleTheme={store.toggleTheme}
            theme={store.theme}
          />

          <Suspense fallback={
            <div className="skeleton-shell">
              <div className="skeleton-block tall" />
              <div className="skeleton-block" />
              <div className="skeleton-block short" />
            </div>
          }>
            <ErrorBoundary>
              <ChatPanel messages={activeSession?.messages ?? []} />
            </ErrorBoundary>
          </Suspense>

          {store.noticeMessage && <div className="notice-banner">{store.noticeMessage}</div>}
          {store.errorMessage && <div className="error-banner">{store.errorMessage}</div>}

          <ComposerPanel
            value={store.input}
            disabled={store.isResponding}
            documentCount={store.documents.length}
            ragEnabled={store.ragEnabled}
            voiceError={speech.error}
            voiceStatus={speech.status}
            voiceSupported={speech.supported}
            onChange={(v) => store.appendInput(v)}
            onSubmit={() => store.sendMessage()}
            onVoice={handleVoice}
          />
        </section>
      </section>
    </main>
  );
}

export default App;
