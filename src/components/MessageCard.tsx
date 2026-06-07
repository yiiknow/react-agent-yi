import React, { memo, useState } from 'react';
import type { ChatMessage, Citation } from '@/types/chat';
import MarkdownRenderer from './MarkdownRenderer';

interface Props {
  message: ChatMessage;
}

function buildCitationMap(citations: Citation[]): Map<string, Citation> {
  const map = new Map<string, Citation>();
  for (const c of citations) {
    map.set(c.id, c);
  }
  return map;
}

function formatScore(score?: number): string {
  if (score === undefined || score === null) return '';
  return Math.round(score * 100) + '%';
}

function snippetPreview(snippet: string, maxLen = 20): string {
  const cleaned = snippet.replace(/\s+/g, ' ').trim();
  return cleaned.length > maxLen ? cleaned.slice(0, maxLen) + '…' : cleaned;
}

const MessageCard: React.FC<Props> = ({ message }) => {
  const [hoveredCitation, setHoveredCitation] = useState<Citation | null>(null);
  const [popoverPos, setPopoverPos] = useState({ x: 0, y: 0 });
  const [expandedCitations, setExpandedCitations] = useState<Set<string>>(new Set());
  const [expandedTools, setExpandedTools] = useState<Set<string>>(new Set());

  const roleLabel = message.role === 'assistant' ? 'react-agent-yi' : '你';
  const avatar = message.role === 'assistant' ? '✦' : '你';
  const timeLabel = new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit'
  }).format(message.createdAt);

  const hasCitations = message.citations && message.citations.length > 0;
  const citationMap = hasCitations ? buildCitationMap(message.citations!) : new Map();
  const displayContent = message.content || (message.status === 'streaming' ? '正在思考中…' : '');
  const showCitations = hasCitations && message.status === 'done';

  function handleBadgeEnter(e: React.MouseEvent, chunkId: string) {
    const citation = citationMap.get(chunkId);
    if (!citation) return;
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    setPopoverPos({ x: rect.left, y: rect.top - 8 });
    setHoveredCitation(citation);
  }

  function handleBadgeLeave() {
    setHoveredCitation(null);
  }

  function toggleExpand(id: string) {
    setExpandedCitations((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleTool(id: string) {
    setExpandedTools((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <article className={`message-row message-${message.role}`}>
      <div className="avatar-dot">{avatar}</div>
      <div className="message-main">
        <div className="message-meta">
          <strong>{roleLabel}</strong>
          <span>{timeLabel}</span>
          {message.status === 'streaming' && (
            <span className="streaming-indicator">流式输出中</span>
          )}
        </div>

        <div className="message-content">
          <MarkdownRenderer
            content={displayContent}
            citationMap={citationMap}
            onCitationEnter={handleBadgeEnter}
            onCitationLeave={handleBadgeLeave}
          />
        </div>

        {hoveredCitation && (
          <div
            className="citation-popover"
            style={{ left: popoverPos.x, top: popoverPos.y }}
            onMouseEnter={() => setHoveredCitation(hoveredCitation)}
            onMouseLeave={handleBadgeLeave}
          >
            <strong>{hoveredCitation.title}</strong>
            <p>{hoveredCitation.snippet.slice(0, 120)}{hoveredCitation.snippet.length > 120 ? '…' : ''}</p>
          </div>
        )}

        {message.tools && message.tools.length > 0 && (
          <section className="tool-panel">
            <div className="source-header">
              <strong>工具调用</strong>
              <span>{message.tools.length} 次</span>
            </div>
            {message.tools.map((tool) => {
              const isToolExpanded = expandedTools.has(tool.id);
              return (
                <article
                  key={tool.id}
                  className={`tool-card${isToolExpanded ? ' tool-card-expanded' : ''}`}
                  onClick={() => toggleTool(tool.id)}
                >
                  <div className="tool-topline">
                    <span className={`tool-dot tool-${tool.status}`} />
                    <strong>{tool.name}</strong>
                    <span className={`tool-status tool-${tool.status}`}>{tool.status === 'success' ? '✓' : tool.status === 'error' ? '✗' : '...'}</span>
                  </div>
                  {isToolExpanded && (
                    <div className="tool-detail">
                      <pre>{JSON.stringify(tool.args, null, 2)}</pre>
                      {tool.result && <p>{tool.result.slice(0, 300)}{tool.result.length > 300 ? '…' : ''}</p>}
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}

        {showCitations && (
          <section className="source-panel">
            <div className="source-header">
              <strong>参考来源</strong>
              <span>{message.citations!.length} 条</span>
            </div>
            {message.citations!.map((citation) => {
              const docName = citation.title || citation.source?.replace('向量知识库 / ', '') || '未知文档';
              const isExpanded = expandedCitations.has(citation.id);
              return (
                <article
                  key={citation.id}
                  id={`citation-${citation.id}`}
                  className={`source-card${isExpanded ? ' source-card-expanded' : ''}`}
                  onClick={() => toggleExpand(citation.id)}
                >
                  <div className="source-card-row">
                    <span className="source-card-index">[{citation.index}]</span>
                    <span className="source-card-name">📄 {docName}</span>
                    {citation.score !== undefined && (
                      <span className="source-card-score">相关度 {formatScore(citation.score)}</span>
                    )}
                  </div>
                  <p className="source-card-preview">{snippetPreview(citation.snippet)}</p>
                  {isExpanded && (
                    <div className="source-card-full">
                      <p>{citation.snippet}</p>
                      <small>{citation.source}</small>
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}
      </div>
    </article>
  );
};

export default memo(MessageCard);
