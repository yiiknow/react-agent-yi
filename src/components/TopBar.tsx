import React from 'react';

interface Props {
  conversationId: string;
  disabled: boolean;
  documentCount: number;
  isResponding: boolean;
  messageCount: number;
  ragEnabled: boolean;
  onMenu: () => void;
  onNewSession: () => void;
  onStop: () => void;
  onToggleRag: () => void;
  onToggleTheme: () => void;
  theme: 'light' | 'dark';
}

const TopBar: React.FC<Props> = ({
  conversationId,
  disabled,
  documentCount,
  isResponding,
  messageCount,
  ragEnabled,
  onMenu,
  onNewSession,
  onStop,
  onToggleRag,
  onToggleTheme,
  theme,
}) => {
  const titleText = `react-agent-yi · 会话 ${conversationId.slice(0, 8)} · ${messageCount} 条消息 · ${documentCount} 份知识文档`;

  return (
    <header className="topbar-shell">
      <div className="topbar-left">
        <button className="nav-icon-button desktop-hidden" onClick={onMenu}>☰</button>
        <div className="topbar-title-group">
          <h1>react-agent-yi</h1>
          <p>{titleText}</p>
        </div>
      </div>

      <div className="topbar-right">
        <button className="topbar-icon" onClick={onMenu}>≡</button>
        <button className="theme-toggle" onClick={onToggleTheme} title="切换主题">
          {theme === 'dark' ? '☀' : '☾'}
        </button>
        <button className="topbar-chip" onClick={onToggleRag}>
          {ragEnabled ? 'RAG On' : 'RAG Off'}
        </button>
        <button className="topbar-chip" disabled={disabled} onClick={onNewSession}>新对话</button>
        <button className="topbar-chip stop-chip" disabled={!isResponding} onClick={onStop}>停止输出</button>
      </div>
    </header>
  );
};

export default TopBar;
