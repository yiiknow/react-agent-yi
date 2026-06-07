import React from 'react';

const EmptyState: React.FC = () => (
  <div className="empty-state">
    <p className="eyebrow">Ready</p>
    <h3>开始一次新的 Agent 对话</h3>
    <p>
      试试这些问题：
      "帮我总结 RAG 在前端的展示策略"、
      "搜索一下 Agent 工具调用的最佳实践"、
      "整理当前对话重点"。
    </p>
  </div>
);

export default EmptyState;
