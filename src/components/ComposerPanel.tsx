import React from 'react';
import type { VoiceStatus } from '@/hooks/useSpeechRecognition';

interface Props {
  value: string;
  disabled: boolean;
  ragEnabled: boolean;
  documentCount: number;
  voiceSupported: boolean;
  voiceStatus: VoiceStatus;
  voiceError: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onVoice: () => void;
}

const ComposerPanel: React.FC<Props> = ({
  value,
  disabled,
  ragEnabled,
  documentCount,
  voiceSupported,
  voiceStatus,
  voiceError,
  onChange,
  onSubmit,
  onVoice
}) => {
  function getVoiceLabel() {
    if (!voiceSupported) return '语音不可用';
    if (voiceStatus === 'recording') return '停止录音';
    if (voiceStatus === 'processing') return '识别中';
    return '语音输入';
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      onSubmit();
    }
  }

  return (
    <section className="composer-shell">
      <div className="composer-toolbar">
        <div className="composer-status-group">
          <span className="status-badge">{ragEnabled ? 'RAG 已启用' : 'RAG 已关闭'}</span>
          <span className="status-badge soft">{documentCount} 份文档</span>
        </div>
        <div className="composer-toolbox">
          <button
            className={`tool-button voice-${voiceStatus}`}
            disabled={!voiceSupported}
            onClick={onVoice}
          >
            {getVoiceLabel()}
          </button>
        </div>
      </div>

      <textarea
        value={value}
        className="composer-input"
        placeholder="问问 react-agent-yi：请结合知识库总结当前项目的 RAG 与工具调用链路"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={handleKeyDown}
      />

      <div className="composer-footer">
        <p className="composer-hint">
          Enter 发送，Shift + Enter 换行
          {voiceError && <span> · {voiceError}</span>}
        </p>
        <button
          className="send-action"
          disabled={disabled || !value.trim()}
          onClick={onSubmit}
        >
          {disabled ? '思考中…' : '发送'}
        </button>
      </div>
    </section>
  );
};

export default ComposerPanel;
