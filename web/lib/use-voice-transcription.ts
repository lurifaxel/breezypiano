'use client';

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { logAppEvent } from './app-logger';

export function useVoiceTranscription(
  enabled: boolean,
  chatId: string | undefined,
  setDraft: Dispatch<SetStateAction<string>>,
  setError: Dispatch<SetStateAction<string | null>>,
) {
  const [phase, setPhase] = useState<'idle' | 'requesting' | 'recording' | 'transcribing'>('idle');
  const session = useRef<{ abort: AbortController; stop: () => void; release: () => void } | null>(null);

  useEffect(() => () => {
    const current = session.current;
    session.current = null;
    current?.abort.abort();
    current?.stop();
    current?.release();
    setPhase('idle');
  }, [enabled, chatId]);

  const transcribe = async (apiKey: string) => {
    if (session.current) {
      session.current.stop();
      return;
    }
    if (!enabled) return;
    setError(null);
    if (!apiKey.trim()) { setError('Add an OpenAI API key in Settings first.'); return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Microphone recording requires a supported browser on HTTPS or localhost.');
      return;
    }
    const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((type) => MediaRecorder.isTypeSupported(type));
    if (!mimeType) { setError('This browser cannot record a supported audio format.'); return; }
    const current = { abort: new AbortController(), stop: () => {}, release: () => {} };
    session.current = current;
    setPhase('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      current.release = () => stream.getTracks().forEach((track) => track.stop());
      if (current.abort.signal.aborted) { current.release(); return; }
      const recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64_000 });
      const chunks: Blob[] = [];
      let timer: ReturnType<typeof setTimeout>;
      const audio = await new Promise<Blob>((resolve, reject) => {
        current.stop = () => { if (recorder.state !== 'inactive') recorder.stop(); };
        recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
        recorder.onerror = () => reject(new Error('Microphone recording failed. Please try again.'));
        recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType }));
        recorder.start();
        setPhase('recording');
        logAppEvent('ai.transcription.started');
        timer = setTimeout(current.stop, 60_000);
      }).finally(() => { clearTimeout(timer); current.release(); });
      if (current.abort.signal.aborted) return;
      if (!audio.size) throw new Error('The recording was empty. Please try again.');
      setPhase('transcribing');
      const body = new FormData();
      body.set('apiKey', apiKey);
      body.set('file', audio, mimeType.startsWith('audio/mp4') ? 'voice.mp4' : 'voice.webm');
      const response = await fetch('/api/ai/transcribe', {
        method: 'POST', body,
        signal: AbortSignal.any([current.abort.signal, AbortSignal.timeout(60_000)]),
      });
      const result = await response.json() as { text?: string; error?: string };
      if (!response.ok) throw new Error(result.error || 'Transcription failed. Please try again.');
      if (!result.text?.trim()) throw new Error('No speech was detected. Please try again.');
      if (current.abort.signal.aborted) return;
      const text = result.text.trim();
      setDraft((draft) => `${draft}${draft && !/\s$/.test(draft) ? ' ' : ''}${text}`);
      logAppEvent('ai.transcription.completed', { transcriptLength: text.length });
    } catch (error) {
      if (!current.abort.signal.aborted) {
        const name = error instanceof Error ? error.name : 'Error';
        setError(name === 'NotAllowedError'
          ? 'Microphone access was denied. Allow microphone access in your browser and try again.'
          : name === 'NotFoundError'
            ? 'No microphone was found. Connect a microphone and try again.'
            : error instanceof Error && name === 'Error'
              ? error.message : 'Voice transcription failed. Please try again.');
        logAppEvent('ai.transcription.failed', { errorName: name }, 'warn');
      }
    } finally {
      current.stop();
      current.release();
      if (session.current === current) { session.current = null; setPhase('idle'); }
    }
  };
  return { phase, transcribe };
}
