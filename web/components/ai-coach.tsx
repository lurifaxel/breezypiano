'use client';

import { useEffect, useRef, useState } from 'react';
import { Mic, PanelRightClose, PanelRightOpen, Plus, Send, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { describeAiAction, isDestructiveAiAction, validateAiAction, type AiAction } from '@/lib/ai-actions';

type Citation = { url: string; title?: string };
type Message = { id: string; role: 'user' | 'assistant'; content: string; citations?: Citation[] };

type AiCoachProps = {
  context: unknown;
  apiKey: string;
  onApiKeyChange: (value: string) => void;
  onAction: (action: AiAction) => void;
};

const storageKey = 'pianopal-ai-chat';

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

export function AiCoach({ context, apiKey, onApiKeyChange, onAction }: AiCoachProps) {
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
  const draftInputRef = useRef<HTMLInputElement>(null);
  const apiKeyInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const hydrationTimer = window.setTimeout(() => {
      setMessages(readMessages());
      setStorageHydrated(true);
    }, 0);
    return () => window.clearTimeout(hydrationTimer);
  }, []);

  useEffect(() => {
    if (!storageHydrated) return;
    try { window.localStorage.setItem(storageKey, JSON.stringify(messages)); } catch { /* local persistence is optional */ }
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [messages, storageHydrated]);

  const newChat = () => {
    setMessages([]);
    setError(null);
  };

  const transcribe = () => {
    const speechWindow = window as Window & { SpeechRecognition?: new () => { continuous: boolean; interimResults: boolean; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; start: () => void }; webkitSpeechRecognition?: new () => { continuous: boolean; interimResults: boolean; onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; start: () => void } };
    const SpeechRecognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognition) { setError('Voice transcription is not supported in this browser.'); return; }
    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => setDraft((current) => `${current}${event.results[0]?.[0]?.transcript ?? ''}`.trimStart());
    recognition.onend = () => setListening(false);
    setListening(true);
    recognition.start();
  };

  const send = async (submittedContent = '') => {
    const content = (submittedContent || draftInputRef.current?.value || document.querySelector<HTMLInputElement>('input[placeholder="Ask your coach…"]')?.value || draft).trim();
    if (!content || busy) return;
    const userMessage: Message = { id: crypto.randomUUID(), role: 'user', content };
    const nextMessages = [...messages, userMessage];
    setMessages(nextMessages);
    setDraft('');
    setError(null);
    setBusy(true);
    abortRef.current = new AbortController();
    try {
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ apiKey: apiKey || apiKeyInputRef.current?.value || document.querySelector<HTMLInputElement>('[aria-label="OpenAI API key"]')?.value || '', messages: nextMessages.map(({ role, content: text }) => ({ role, content: text })), context }),
        signal: abortRef.current.signal,
      });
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
      setMessages((current) => [...current, { id: assistantId, role: 'assistant', content: '' }]);
      if (response.headers.get('content-type')?.includes('application/json')) {
        const payload = await response.json() as { text?: string; citations?: Citation[]; action?: unknown };
        answer = payload.text ?? '';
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
      const reader = response.body.getReader();
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          const data = line.trim().startsWith('data:') ? line.trim().slice(5).trim() : '';
          if (!data || data === '[DONE]') continue;
          const event = JSON.parse(data) as { type?: string; delta?: string; item?: { type?: string; name?: string }; annotation?: { type?: string; url?: string; title?: string } };
          if (event.type === 'response.output_item.added' && event.item?.type === 'function_call') actionName = event.item.name ?? '';
          if (event.type === 'response.function_call_arguments.delta' && event.delta) actionArguments += event.delta;
          if (event.type === 'response.output_text.annotation.added' && event.annotation?.type === 'url_citation' && event.annotation.url) citations.push({ url: event.annotation.url, title: event.annotation.title });
          if (event.type === 'response.output_text.delta' && event.delta) {
            answer += event.delta;
            setMessages((current) => current.map((message) => message.id === assistantId ? { ...message, content: answer, citations } : message));
          }
        }
      }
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
      const finalData = buffer.trim().startsWith('data:') ? buffer.trim().slice(5).trim() : '';
      if (finalData && finalData !== '[DONE]') {
        const event = JSON.parse(finalData) as { type?: string; delta?: string };
        if (event.type === 'response.output_text.delta' && event.delta) {
          answer += event.delta;
          setMessages((current) => current.map((message) => message.id === assistantId ? { ...message, content: answer, citations } : message));
        }
      }
    } catch (caught) {
      if ((caught as Error).name !== 'AbortError') setError((caught as Error).message || 'The AI request failed.');
    } finally {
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
    <div className="border-b border-amber-300/20 bg-amber-300/5 p-3 text-xs"><p className="font-medium text-amber-100">OpenAI API key</p><p className="mt-1 text-muted-foreground">{apiKey ? 'Stored in this browser. Replace it anytime.' : 'It stays in this browser and is sent only with your requests.'}</p><input ref={apiKeyInputRef} className="mt-2 h-8 w-full rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50" type="password" value={apiKey} onChange={(event) => onApiKeyChange(event.target.value)} onInput={(event) => onApiKeyChange(event.currentTarget.value)} placeholder="sk-…" aria-label="OpenAI API key" />{apiKey ? <button type="button" className="mt-1 text-[11px] text-muted-foreground underline underline-offset-2" onClick={() => onApiKeyChange('')}>Clear key</button> : null}</div>
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-sm">
      {!messages.length ? <p className="rounded-xl border border-dashed border-white/10 p-4 text-muted-foreground">Ask me to explain a chord, build a song, or review your practice.</p> : null}
      {messages.map((message) => <div key={message.id} className={`rounded-xl px-3 py-2 ${message.role === 'user' ? 'ml-8 bg-teal-300/15 text-teal-50' : 'mr-4 bg-white/5 text-foreground'}`}><p className="whitespace-pre-wrap">{message.content || '…'}</p>{message.citations?.length ? <div className="mt-2 flex flex-wrap gap-1.5 border-t border-white/10 pt-2" aria-label="Search citations">{message.citations.map((citation) => <a key={citation.url} href={citation.url} target="_blank" rel="noreferrer" className="max-w-full truncate rounded border border-teal-300/20 px-1.5 py-0.5 text-[11px] text-teal-200 underline">{citation.title || citation.url}</a>)}</div> : null}</div>)}
      {error ? <p role="alert" className="rounded-lg border border-red-300/20 bg-red-300/5 p-3 text-xs text-red-200">{error}</p> : null}
      {pendingAction ? <dialog open className="rounded-xl border border-amber-300/30 bg-amber-300/10 p-3 text-xs text-foreground" aria-label="Confirm AI action"><p className="font-medium">{isDestructiveAiAction(pendingAction) ? 'Confirm deletion' : 'Apply this change?'}</p><p className="mt-1 text-amber-50">{describeAiAction(pendingAction)}</p><div className="mt-3 flex gap-2"><Button type="button" size="sm" onClick={acceptAction}>Confirm</Button><Button type="button" size="sm" variant="outline" onClick={() => setPendingAction(null)}>Cancel</Button></div></dialog> : null}
      <div ref={endRef} />
    </div>
    <form className="border-t border-white/10 p-3" onSubmit={(event) => { event.preventDefault(); const value = new FormData(event.currentTarget).get('message'); void send(typeof value === 'string' ? value : ''); }}><div className="flex items-end gap-2"><input ref={draftInputRef} name="message" className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 py-1 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50" value={draft} onChange={(event) => setDraft(event.target.value)} onInput={(event) => setDraft(event.currentTarget.value)} placeholder="Ask your coach…" aria-label="Message AI coach" disabled={busy} /><Button type="button" variant="ghost" size="icon" onClick={transcribe} aria-label={listening ? 'Stop transcription' : 'Transcribe voice'} title="Transcribe voice" disabled={busy}>{listening ? <Square /> : <Mic />}</Button><Button type={busy ? 'button' : 'submit'} size="icon" aria-label={busy ? 'Cancel AI request' : 'Send message'} onClick={busy ? () => abortRef.current?.abort() : undefined}>{busy ? <Square /> : <Send />}</Button></div></form>
  </aside>;
}
