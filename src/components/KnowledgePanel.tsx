import React from 'react';
import type { KnowledgeDocument } from '@/types/chat';

interface Props {
  documents: KnowledgeDocument[];
  onUpload: (files: FileList) => void;
  onRemove: (id: string) => void;
  onClear: () => void;
}

function formatTime(time: number) {
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(time);
}

const KnowledgePanel: React.FC<Props> = ({ documents, onUpload, onRemove, onClear }) => {
  function handleFiles(event: React.ChangeEvent<HTMLInputElement>) {
    if (event.target.files?.length) {
      onUpload(event.target.files);
      event.target.value = '';
    }
  }

  return (
    <aside className="knowledge-panel">
      <div className="knowledge-header">
        <div>
          <p className="section-label">Knowledge</p>
          <h2>向量知识库</h2>
        </div>
        <span className="knowledge-count">{documents.length} 份</span>
      </div>

      <label className="upload-dropzone">
        <input accept=".md,.markdown,.txt,.json" multiple type="file" onChange={handleFiles} />
        <strong>上传文件</strong>
        <span>后端会自动分块、生成 embedding，并建立向量索引</span>
        <small>若网络无法访问 Qwen，会明确提示是 embedding / 连接失败。</small>
      </label>

      {documents.length > 0 ? (
        <div className="knowledge-list">
          {documents.map((doc) => (
            <article key={doc.id} className="knowledge-item">
              <div>
                <strong>{doc.name}</strong>
                <p>{formatTime(doc.createdAt)}</p>
              </div>
              <button className="inline-link" onClick={() => onRemove(doc.id)}>移除</button>
            </article>
          ))}
        </div>
      ) : (
        <div className="knowledge-empty">
          <p>暂无知识文档。上传后，Agent 可通过工具调用自动执行向量检索。</p>
        </div>
      )}

      {documents.length > 0 && (
        <button className="clear-button" onClick={onClear}>清空知识库</button>
      )}
    </aside>
  );
};

export default KnowledgePanel;
