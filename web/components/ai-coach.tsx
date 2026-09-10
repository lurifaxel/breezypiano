'use client';

import { useEffect, useRef, useState } from 'react';
import { Mic, PanelRightClose, PanelRightOpen, Plus, Send, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { describeAiAction, isDestructiveAiAction, validateAiAction, type AiAction } from '@/lib/ai-actions';
import { logAppEvent } from '@/lib/app-logger';
import { consumeSseBuffer, describeAiStreamFailure, getAiStreamFailure } from '@/lib/ai-stream';
import { Streamdown } from 'streamdown';

type Citation = { url: string; title?: string };
type Message = { id: string; role: 'user' | 'assistant'; content: string; citations?: Citation[] };

type AiCoachProps = {
  context: unknown;
  apiKey: string;
  onAction: (action: AiAction) => void;
};

const storageKey = 'pianopal-ai-chat';
const settingsKey = 'pianopal-settings';

const readStoredApiKey = () => {
  if (typeof window === 'undefined') return '';
  try {
    const settings = JSON.parse(window.localStorage.getItem(settingsKey) ?? '{}') as { openAiKey?: unknown };
    return typeof settings.openAiKey === 'string' ? settings.openAiKey : '';
  } catch {
    return '';
  }
};

const readMessages = (): Message[] => {
  if (typeof window === 'undefined') return [];
  try {
    const stored = window.localStorage.getItem(storageKey);
    const parsed = stored ? JSON.parse(stored) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export function AiCoach({ context, apiKey, onAction }: AiCoachProps) {
  const [open, setOpen] = useState(true);
  const [messages, setMessages] = useState<Message[]>([]);
  const [storageHydrated, setStorageHydrated] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [pendingAction, setPendingAction] = useState<AiAction | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const draftInputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const hydrationTimer = window.setTimeout(() => {
      setMessages(readMessages());
      setStorageHydrated(true);
      logAppEvent('ai.chat.hydrated', { messageCount: readMessages().length });
    }, 0);
    return () => window.clearTimeout(hydrationTimer);
  }, []);

  useEffect(() => {
    if (!storageHydrated) return;
    try { window.localStorage.setItem(storageKey, JSON.stringify(messages)); logAppEvent('ai.chat.persisted', { messageCount: messages.length }); } catch { logAppEvent('ai.chat.persistence_failed', {}, 'warn'); }
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages, storageHydrated]);

  const newChat = () => {
    setMessages([]);
    setError(null);
    logAppEvent('ai.chat.reset');
  };

  const transcribe = () => {
    const speechWindow = window as Window & { SpeechRecognition?: new () => { continuous: boolean; interimResults: boolean; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; start: () => void }; webkitSpeechRecognition?: new () => { continuous: boolean; interimResults: boolean; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; start: () => void } };
    const SpeechRecognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognition) { setError('Voice transcription is not supported in this browser.'); logAppEvent('ai.transcription.unavailable', {}, 'warn'); return; }
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const transcriptLength = event.results[0]?.[0]?.transcript?.length ?? 0;
      logAppEvent('ai.transcription.completed', { transcriptLength });
      setDraft((current) => `${current}${event.results[0]?.[0]?.transcript ?? ''}`.trimStart());
    };
    recognition.onend = () => setListening(false);
    setListening(true);
    logAppEvent('ai.transcription.started');
    recognition.start();
  };

  const send = async (submittedContent = '') => {
    const content = (submittedContent || draftInputRef.current?.value || draft).trim();
    if (!content) return;
    if (busy) { logAppEvent('ai.request.ignored_busy', { messageLength: content.length }, 'debug'); return; }
    const userMessage: Message = { id: crypto.randomUUID(), role: 'user', content };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setDraft('');
    setError(null);
    setBusy(true);
    abortRef.current = new AbortController();
    const currentApiKey = apiKey || readStoredApiKey();
    const requestId = crypto.randomUUID();
    const startedAt = Date.now();
    let phase = 'request';
    logAppEvent('ai.request.started', { requestId, messageCount: nextMessages.length, messageLength: content.length, hasApiKey: Boolean(currentApiKey) });
    try {
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ apiKey: currentApiKey, messages: nextMessages.map(({ role, content: text }) => ({ role, content: text })), context }),
        signal: abortRef.current.signal,
      });
      phase = 'response';
      logAppEvent('ai.response.received', { requestId, status: response.status, contentType: response.headers.get('content-type') ?? 'unknown' });
      if (!response.ok) {
        const payload = await response.json().catch(() => null) as { error?: string } | null;
        throw new Error(payload?.error ?? 'The AI request failed.');
      }
      const decoder = new TextDecoder();
      let buffer = '';
      let answer = '';
      let actionName = '';
      let actionArguments = '';
      const citations: Citation[] = [];
      const assistantId = crypto.randomUUID();
      const streamStats = { bytes: 0, eventCount: 0, textDeltaCount: 0, done: false, eventTypes: {} as Record<string, number>, responseId: undefined as string | undefined };
      setMessages((current) => [...current, { id: assistantId, role: 'assistant', content: '' }]);
      logAppEvent('ai.response.placeholder_created', { requestId, assistantId });
      if (response.headers.get('content-type')?.includes('application/json')) {
        phase = 'json';
        const payload = await response.json() as { text?: string; citations?: Citation[]; action?: unknown };
        answer = payload.text ?? '';
        logAppEvent(answer ? 'ai.response.completed' : 'ai.response.empty', { requestId, textChars: answer.length, citationCount: payload.citations?.length ?? 0 });
        setMessages((current) => current.map((message) => message.id === assistantId ? { ...message, content: answer, citations: payload.citations } : message));
        const action = validateAiAction(payload.action);
        if (action) {
          if (isDestructiveAiAction(action)) setPendingAction(action);
          else {
            onAction(action);
            setMessages((current) => [...current, { id: crypto.randomUUID(), role: 'assistant', content: `Done: ${describeAiAction(action)}.` }]);
          }
        }
        return;
      }
      if (!response.body) throw new Error('The AI provider returned an empty stream.');
      phase = 'stream';
      logAppEvent('ai.stream.started', { requestId });
      const reader = response.body.getReader();
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        streamStats.bytes += chunk.value.byteLength;
        buffer += decoder.decode(chunk.value, { stream: true });
        const parsed = consumeSseBuffer(buffer);
        buffer = parsed.remainder;
        if (parsed.parseErrors) logAppEvent('ai.stream.parse_failed', { requestId, parseErrors: parsed.parseErrors }, 'warn');
        for (const event of parsed.events) {
          const type = typeof event.type === 'string' ? event.type : 'unknown';
          streamStats.eventCount += 1;
          streamStats.eventTypes[type] = (streamStats.eventTypes[type] ?? 0) + 1;
          if (type === '__done__') { streamStats.done = true; continue; }
          const failure = getAiStreamFailure(event);
          if (failure) {
            logAppEvent('ai.stream.provider_failed', { requestId, ...failure }, 'warn');
            throw new Error(describeAiStreamFailure(failure));
          }
          const delta = typeof event.delta === 'string' ? event.delta : '';
          const item = event.item as { type?: string; name?: string } | undefined;
          const annotation = event.annotation as { type?: string; url?: string; title?: string } | undefined;
          const response = event.response as { id?: string } | undefined;
          if (response?.id) streamStats.responseId = response.id;
          if (type === 'response.output_item.added' && item?.type === 'function_call') actionName = item.name ?? '';
          if (type === 'response.function_call_arguments.delta' && delta) actionArguments += delta;
          if (type === 'response.output_text.annotation.added' && annotation?.type === 'url_citation' && annotation.url) citations.push({ url: annotation.url, title: annotation.title });
          if (type === 'response.output_text.delta' && delta) {
            streamStats.textDeltaCount += 1;
            answer += delta;
            setMessages((current) => current.map((message) => message.id === assistantId ? { ...message, content: answer, citations } : message));
          }
        }
      }
      buffer += decoder.decode();
      const finalParsed = consumeSseBuffer(buffer, true);
      if (finalParsed.parseErrors) logAppEvent('ai.stream.parse_failed', { requestId, parseErrors: finalParsed.parseErrors }, 'warn');
      for (const event of finalParsed.events) {
        const type = typeof event.type === 'string' ? event.type : 'unknown';
        streamStats.eventCount += 1;
        streamStats.eventTypes[type] = (streamStats.eventTypes[type] ?? 0) + 1;
        if (type === '__done__') { streamStats.done = true; continue; }
        const failure = getAiStreamFailure(event);
        if (failure) {
          logAppEvent('ai.stream.provider_failed', { requestId, ...failure }, 'warn');
          throw new Error(describeAiStreamFailure(failure));
        }
        const response = event.response as { id?: string; output?: Array<{ content?: Array<{ type?: string; text?: string }> }> } | undefined;
        if (response?.id) streamStats.responseId = response.id;
        if (type === 'response.output_text.done' && typeof event.text === 'string' && !answer) answer = event.text;
        if (type === 'response.completed' && !answer) {
          const completedText = response?.output?.flatMap((item) => item.content ?? []).find((item) => item.type === 'output_text')?.text;
          if (completedText) answer = completedText;
        }
        if (type === 'response.output_text.delta' && typeof event.delta === 'string') {
          streamStats.textDeltaCount += 1;
          answer += event.delta;
        }
      }
      logAppEvent('ai.stream.completed', { requestId, ...streamStats });
      if (actionName) {
        const action = validateAiAction({ type: actionName, ...JSON.parse(actionArguments) });
        if (action) {
          if (isDestructiveAiAction(action)) setPendingAction(action);
          else {
            onAction(action);
            setMessages((current) => [...current, { id: crypto.randomUUID(), role: 'assistant', content: `Done: ${describeAiAction(action)}.` }]);
          }
        }
      }
      setMessages((current) => current.map((message) => message.id === assistantId ? { ...message, content: answer || 'The AI returned no text. Please try again.', citations } : message));
      logAppEvent(answer ? 'ai.response.completed' : 'ai.response.empty', { requestId, textChars: answer.length, citationCount: citations.length, action: Boolean(actionName) });
    } catch (caught) {
      const error = caught as Error;
      if (error.name !== 'AbortError') {
        setError(error.message || 'The AI request failed.');
            logAppEvent('ai.request.failed', { requestId, phase, errorName: error.name, detail: error.message || 'unknown error' }, 'warn');
      } else logAppEvent('ai.request.cancelled', { requestId, phase }, 'warn');
    } finally {
      logAppEvent('ai.request.finished', { requestId, durationMs: Date.now() - startedAt, phase }, 'debug');
      abortRef.current = null;
      setBusy(false);
    }
  };

  const acceptAction = () => {
    if (!pendingAction) return;
    onAction(pendingAction);
    setMessages((current) => [...current, { id: crypto.randomUUID(), role: 'assistant', content: `Done: ${describeAiAction(pendingAction)}.` }]);
    setPendingAction(null);
  };

  if (!open) return <Button type="button" variant="outline" size="icon" className="fixed right-5 top-5 z-40 border-teal-300/30 bg-zinc-950/90" onClick={() => setOpen(true)} aria-label="Open AI coach"><PanelRightOpen /></Button>;

  return <aside className="fixed inset-0 z-40 flex w-full flex-col border-l border-teal-300/20 bg-zinc-950/98 shadow-2xl lg:inset-y-4 lg:right-4 lg:left-auto lg:w-[min(410px,calc(100vw-2rem))] lg:rounded-2xl" aria-label="AI coach">
    <div className="flex items-center gap-2 border-b border-white/10 px-4 py-3">
      <div className="min-w-0 flex-1"><p className="font-semibold">AI coach</p><p className="text-xs text-muted-foreground">Chords, songs, and practice</p></div>
      <Button type="button" variant="ghost" size="icon-sm" onClick={newChat} aria-label="New chat" title="New chat"><Plus /></Button>
      <Button type="button" variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setOpen(false)} aria-label="Close AI coach" title="Close AI coach"><PanelRightClose /></Button>
      <Button type="button" variant="ghost" size="icon-sm" className="hidden lg:inline-flex" onClick={() => setOpen(false)} aria-label="Collapse AI coach" title="Collapse AI coach"><PanelRightClose /></Button>
    </div>
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-sm">
      {!messages.length ? <p className="rounded-xl border border-dashed border-white/10 p-4 text-muted-foreground">Ask me to explain a chord, build a song, or review your practice.</p> : null}
      {!apiKey ? <div className="rounded-xl border border-amber-300/20 bg-amber-300/5 p-4 text-xs"><p className="font-medium text-amber-100">Add your OpenAI API key in Settings to start coaching.</p><Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => onAction({ type: 'navigate', view: 'settings' })}>Open Settings</Button></div> : null}
      {messages.map((message) => <div key={message.id} className={`rounded-xl px-3 py-2 ${message.role === 'user' ? 'ml-8 bg-teal-300/15 text-teal-50' : 'mr-4 bg-white/5 text-foreground'}`}>{message.content ? message.role === 'assistant' ? <div className="[&_a]:text-teal-200 [&_a]:underline [&_code]:rounded [&_code]:bg-black/30 [&_code]:px-1 [&_code]:py-0.5 [&_h1]:mb-2 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_li]:ml-4 [&_li]:list-disc [&_ol>li]:list-decimal [&_p]:mb-2 [&_p:last-child]:mb-0 [&_strong]:font-semibold"><Streamdown>{message.content}</Streamdown></div> : <p className="whitespace-pre-wrap">{message.content}</p> : <span aria-label="AI response loading">…</span>}{message.citations?.length ? <div className="mt-2 flex flex-wrap gap-1.5 border-t border-white/10 pt-2" aria-label="Search citations">{message.citations.map((citation) => <a key={citation.url} href={citation.url} target="_blank" rel="noreferrer" className="max-w-full truncate rounded border border-teal-300/20 px-1.5 py-0.5 text-[11px] text-teal-200 underline">{citation.title || citation.url}</a>)}</div> : null}</div>)}
      {error ? <p role="alert" className="rounded-lg border border-red-300/20 bg-red-300/5 p-3 text-xs text-red-200">{error}</p> : null}
      {pendingAction ? <dialog open className="rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-xs text-foreground" aria-label="Confirm AI action"><p className="font-medium">{isDestructiveAiAction(pendingAction) ? 'Confirm deletion' : 'Apply this change?'}</p><p className="mt-1 text-amber-50">{describeAiAction(pendingAction)}</p><div className="mt-3 flex gap-2"><Button type="button" size="sm" onClick={acceptAction}>Confirm</Button><Button type="button" size="sm" variant="outline" onClick={() => setPendingAction(null)}>Cancel</Button></div></dialog> : null}
      <div ref={endRef} />
    </div>
    <form className="border-t border-white/10 p-3" onSubmit={(event) => { event.preventDefault(); const value = new FormData(event.currentTarget).get('message'); void send(typeof value === 'string' ? value : ''); }}><div className="flex items-end gap-2"><Textarea ref={draftInputRef} name="message" rows={3} className="max-h-40 min-h-16 min-w-0 flex-1 resize-none overflow-y-auto rounded-lg px-2.5 py-2 text-sm" value={draft} onChange={(event) => setDraft(event.target.value)} onInput={(event) => setDraft(event.currentTarget.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} placeholder="Ask your coach…" aria-label="Message AI coach" aria-describedby="ai-composer-hint" disabled={busy} /><Button type="button" variant="ghost" size="icon" onClick={transcribe} aria-label={listening ? 'Stop transcription' : 'Transcribe voice'} title="Transcribe voice" disabled={busy}>{listening ? <Square /> : <Mic />}</Button><Button type={busy ? 'button' : 'submit'} size="icon" aria-label={busy ? 'Cancel AI request' : 'Send message'} onClick={busy ? () => abortRef.current?.abort() : undefined}>{busy ? <Square /> : <Send />}</Button></div><p id="ai-composer-hint" className="mt-1 px-1 text-[11px] text-muted-foreground">Enter to send · Shift+Enter for a new line</p></form>
  </aside>;
}
