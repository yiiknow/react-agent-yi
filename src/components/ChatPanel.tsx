import React, { useRef, useEffect } from 'react';
import { Virtuoso, VirtuosoHandle } from 'react-virtuoso';
import type { ChatMessage } from '@/types/chat';
import MessageCard from './MessageCard';
import EmptyState from './EmptyState';

interface Props {
  messages: ChatMessage[];
}

const ChatPanel: React.FC<Props> = ({ messages }) => {
  const virtuosoRef = useRef<VirtuosoHandle>(null);

  useEffect(() => {
    if (messages.length > 1) {
      const timer = setTimeout(() => {
        virtuosoRef.current?.scrollToIndex({ index: messages.length - 1, behavior: 'smooth' });
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [messages.map((m) => `${m.id}:${m.content.length}:${m.status}`).join('|')]);

  if (messages.length <= 1) {
    return (
      <section className="conversation-shell">
        <div className="conversation-empty">
          <div className="empty-hero">
            <div className="hero-chip">react-agent-yi</div>
            <h2>今天想探索什么？</h2>
            <p>你可以直接聊天，也可以上传文档，让 Agent 自动调用后端工具完成向量检索与知识增强回答。</p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="conversation-shell">
      <Virtuoso
        ref={virtuosoRef}
        className="conversation-scroller"
        data={messages}
        itemContent={(index, message) => <MessageCard message={message} />}
      />
    </section>
  );
};

export default ChatPanel;
