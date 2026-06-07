import { useState, useMemo, useRef } from 'react';

export type VoiceStatus = 'idle' | 'recording' | 'processing';

export function useSpeechRecognition(onText: (text: string) => void) {
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [error, setError] = useState('');
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  const supported = useMemo(
    () => typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition),
    []
  );

  const stop = () => {
    recognitionRef.current?.stop();
    setStatus('processing');
  };

  const start = () => {
    setError('');

    const SpeechRecognitionConstructor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognitionConstructor) {
      setError('当前浏览器不支持语音识别');
      return;
    }

    const recognition = new SpeechRecognitionConstructor();
    recognition.lang = 'zh-CN';
    recognition.continuous = false;
    recognition.interimResults = true;

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = Array.from(event.results)
        .map((result: SpeechRecognitionResult) => result[0].transcript)
        .join('');

      if (transcript.trim()) {
        onText(transcript.trim());
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEvent) => {
      setError(`语音识别失败：${event.error}`);
      setStatus('idle');
    };

    recognition.onend = () => {
      setStatus('idle');
    };

    recognition.start();
    setStatus('recording');
    recognitionRef.current = recognition;
  };

  return { error, start, status, stop, supported };
}
