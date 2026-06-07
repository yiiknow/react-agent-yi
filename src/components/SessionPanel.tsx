import React from 'react';
import type { ChatSession } from '@/types/chat';

interface Props {
  sessions: ChatSession[];
  activeSessionId: string;
  disabled: boolean;
  onNewSession: () => void;
  onSwitchSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
}

function formatTime(time: number) {
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(time);
}

const SessionPanel: React.FC<Props> = ({
  sessions,
  activeSessionId,
  disabled,
  onNewSession,
  onSwitchSession,
  onDeleteSession
}) => (
  <aside className="session-panel">
    <div className="session-panel-header">
      <div>
        <p className="section-label">react-agent-yi conversations</p>
        <h2>最近对话</h2>
      </div>
      <button className="nav-icon-button" disabled={disabled} onClick={onNewSession}>＋</button>
    </div>

    <div className="session-list">
      {sessions.map((session) => (
        <article
          key={session.id}
          className={`session-card${session.id === activeSessionId ? ' session-card-active' : ''}`}
          onClick={() => onSwitchSession(session.id)}
        >
          <div className="session-card-body">
            <strong>{session.title}</strong>
            <p>{formatTime(session.updatedAt)} · {session.messages.length} 条消息</p>
          </div>
          <button
            className="session-delete"
            disabled={disabled || sessions.length === 1}
            onClick={(e) => { e.stopPropagation(); onDeleteSession(session.id); }}
          >
            删除
          </button>
        </article>
      ))}
    </div>
  </aside>
);

export default SessionPanel;
