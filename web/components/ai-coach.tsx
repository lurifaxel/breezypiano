'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronsUpDown, MessageCircle, Mic, Pencil, Plus, Radio, Send, Square, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { describeAiAction, isDestructiveAiAction, requiresAiConfirmation, validateAiAction, type AiAction } from '@/lib/ai-actions';
import { editChatFromMessage, isChatAtBottom, removeChat, renameChat, resizeChatPane, type ChatConversation, type ChatMessage } from '@/lib/ai-chat';
import { logAppEvent, logLocalAppEvent } from '@/lib/app-logger';
import { describeAiHttpFailure } from '@/lib/ai-stream';
import { consumeSseBuffer, describeAiStreamFailure, getAiResponseText, getAiStreamFailure } from '@/lib/ai-stream';
import { Streamdown } from 'streamdown';
import { AiVisualCard } from './ai-visual-card';
import { validateAiVisual, type AiVisual } from '@/lib/ai-visuals';
import { speechText, splitSpeechSentences } from '@/lib/ai-speech';
import { chooseVoiceRecordingFormat } from '@/lib/voice-recording';
import { canCaptureVoice, isVoiceActive } from '@/lib/voice-activity';
import { AUTO_SEND_SILENCE_MS, canAutoSendDraft } from '@/lib/voice-turn';
import type { AiActionResult, AiReadRequest } from '@/lib/ai-capabilities';
import { addMemory, readStoredMemories, recallMemories, writeStoredMemories, type AiMemoryCategory } from '@/lib/ai-memory';
import { withRealtimeSetupTimeout } from '@/lib/realtime';
import { getSupabase } from '@/lib/supabase';

type Citation = { url: string; title?: string };

type AiCoachProps = {
  context: unknown;
  apiKey: string;
  aiVoiceEnabled: boolean;
  aiTranscriptionEnabled: boolean;
  aiRealtimeEnabled: boolean;
  autoSendEnabled: boolean;
  midiActive: boolean;
  onAction: (action: AiAction, diagnosticContext?: { requestId?: string; responseId?: string }) => AiActionResult;
  onReadCapability: (request: AiReadRequest) => Record<string, unknown>;
  leftBoundary?: number;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onPaneWidthChange?: (width: number) => void;
};

type BrowserRecognition = { continuous: boolean; interimResults: boolean; onresult: ((event: { resultIndex?: number; results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; start: () => void; stop?: () => void };

const storageKey = 'breezypiano-ai-chat';
const settingsKey = 'breezypiano-settings';
const currentTime = () => Date.now();
const authHeaders = async (headers: Record<string, string> = {}) => {
  const session = await getSupabase()?.auth.getSession();
  const token = session?.data.session?.access_token;
  return token ? { ...headers, authorization: `Bearer ${token}` } : headers;
};

const parseVisualCalls = (calls: Map<string, { name: string; arguments: string }>) => [...calls.values()]
  .map((call) => {
    try { return validateAiVisual({ type: call.name === 'show_chord' ? 'chord' : 'sequence', ...JSON.parse(call.arguments) }); } catch { return null; }
  })
  .filter((visual): visual is AiVisual => Boolean(visual));

type CollectedAiResponse = {
  answer: string;
  citations: Citation[];
  responseId?: string;
  calls: Array<{ name: string; arguments: string; callId: string }>;
};

const collectAiResponse = async (response: Response): Promise<CollectedAiResponse> => {
  if (response.headers.get('content-type')?.includes('application/json')) {
    const payload = await response.json() as { text?: string; citations?: Citation[]; action?: { type?: string } & Record<string, unknown>; visuals?: AiVisual[] };
    const calls = payload.action?.type ? [{ callId: crypto.randomUUID(), name: payload.action.type, arguments: JSON.stringify(payload.action) }] : [];
    return { answer: payload.text ?? '', citations: payload.citations ?? [], calls };
  }
  if (!response.body) throw new Error('The AI provider returned an empty stream.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const calls = new Map<string, { name: string; arguments: string }>();
  const callIdAliases = new Map<string, string>();
  const citations: Citation[] = [];
  let buffer = '';
  let answer = '';
  let responseId: string | undefined;
  const consume = (events: Record<string, unknown>[]) => {
    for (const event of events) {
      const type = typeof event.type === 'string' ? event.type : '';
      const responseData = event.response as { id?: string } | undefined;
      if (responseData?.id) responseId = responseData.id;
      const item = event.item as { type?: string; name?: string; id?: string; call_id?: string } | undefined;
      if (type === 'response.output_item.added' && item?.type === 'function_call') {
        const callId = item.call_id ?? item.id;
        if (callId && item.name) {
          if (item.id && item.call_id) callIdAliases.set(item.id, item.call_id);
          calls.set(callId, { name: item.name, arguments: '' });
        }
      }
      const delta = typeof event.delta === 'string' ? event.delta : '';
      const eventCallId = typeof event.call_id === 'string' ? event.call_id : typeof event.item_id === 'string' ? event.item_id : undefined;
      const callId = eventCallId ? callIdAliases.get(eventCallId) ?? eventCallId : undefined;
      if (type === 'response.function_call_arguments.delta' && callId && calls.has(callId)) calls.set(callId, { ...calls.get(callId)!, arguments: calls.get(callId)!.arguments + delta });
      if (type === 'response.function_call_arguments.done' && callId && typeof event.arguments === 'string' && calls.has(callId)) calls.set(callId, { ...calls.get(callId)!, arguments: event.arguments });
      if (type === 'response.output_text.delta') answer += delta;
      const annotation = event.annotation as { type?: string; url?: string; title?: string } | undefined;
      if (type === 'response.output_text.annotation.added' && annotation?.type === 'url_citation' && annotation.url) citations.push({ url: annotation.url, title: annotation.title });
      if (type === 'response.output_text.done' && typeof event.text === 'string' && !answer) answer = event.text;
      if (!answer) answer = getAiResponseText(event);
    }
  };
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    const parsed = consumeSseBuffer(buffer);
    buffer = parsed.remainder;
    consume(parsed.events);
  }
  buffer += decoder.decode();
  const parsed = consumeSseBuffer(buffer, true);
  consume(parsed.events);
  return { answer, citations, responseId, calls: [...calls.entries()].map(([callId, call]) => ({ ...call, callId })) };
};

const requestAiActionReply = async (input: {
  apiKey: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  context: unknown;
  action: AiAction;
  result: AiActionResult;
  signal?: AbortSignal;
}) => {
  const callId = crypto.randomUUID();
  const response = await fetch('/api/ai', {
    method: 'POST',
    headers: await authHeaders({ 'content-type': 'application/json' }),
    body: JSON.stringify({
      apiKey: input.apiKey,
      messages: input.messages,
      context: input.context,
      toolOutputs: [
        { type: 'function_call', call_id: callId, name: input.action.type, arguments: JSON.stringify(input.action) },
        { type: 'function_call_output', call_id: callId, output: JSON.stringify(input.result) },
      ],
    }),
    signal: input.signal,
  });
  if (!response.ok) return '';
  return (await collectAiResponse(response)).answer;
};

const readStoredApiKey = () => {
  if (typeof window === 'undefined') return '';
  try {
    const settings = JSON.parse(window.localStorage.getItem(settingsKey) ?? '{}') as { openAiKey?: unknown };
    return typeof settings.openAiKey === 'string' ? settings.openAiKey : '';
  } catch {
    return '';
  }
};

const requestChatTitle = async (apiKey: string, content: string, context: unknown) => {
  const messages = [{ role: 'user', content: `Give this piano-coaching conversation a short name. Return only the name, with no punctuation or explanation. User's first question: ${content}` }];
  logLocalAppEvent('ai.chat.naming.request', { messages, context });
  const response = await fetch('/api/ai', {
    method: 'POST',
    headers: await authHeaders({ 'content-type': 'application/json' }),
    body: JSON.stringify({ apiKey, messages, context }),
  });
  if (!response.ok) throw new Error('Chat naming failed.');
  if (response.headers.get('content-type')?.includes('application/json')) {
    const payload = await response.json() as { text?: string };
    logLocalAppEvent('ai.chat.naming.response', { response: payload });
    return payload.text?.trim().replace(/^#+\s*/, '').split('\n')[0]?.slice(0, 48) || null;
  }
  if (!response.body) return null;
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let title = '';
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    const parsed = consumeSseBuffer(buffer);
    buffer = parsed.remainder;
    for (const event of parsed.events) {
      if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') title += event.delta;
      if (event.type === 'response.output_text.done' && typeof event.text === 'string' && !title) title = event.text;
    }
  }
  const parsed = consumeSseBuffer(buffer + decoder.decode(), true);
  for (const event of parsed.events) {
    if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') title += event.delta;
    if (event.type === 'response.output_text.done' && typeof event.text === 'string' && !title) title = event.text;
  }
  logLocalAppEvent('ai.chat.naming.response', { response: { title } });
  return title.trim().replace(/^#+\s*/, '').split('\n')[0]?.slice(0, 48) || null;
};

const readStoredChats = (): { chats: ChatConversation[]; activeChatId: string | null; paneWidth: number } => {
  const fallback = { chats: [], activeChatId: null, paneWidth: 410 };
  if (typeof window === 'undefined') return fallback;
  try {
    const stored = window.localStorage.getItem(storageKey);
    const parsed = stored ? JSON.parse(stored) : null;
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.chats)) return { ...fallback, ...parsed } as typeof fallback;
    if (Array.isArray(parsed) && parsed.length) return { ...fallback, chats: [{ id: crypto.randomUUID(), name: 'New AI chat', messages: parsed, createdAt: Date.now(), updatedAt: Date.now() }], activeChatId: null };
    return fallback;
  } catch {
    return fallback;
  }
};

export function AiCoach({ context, apiKey, aiVoiceEnabled, aiTranscriptionEnabled, aiRealtimeEnabled, autoSendEnabled, midiActive, onAction, onReadCapability, leftBoundary = 256, open: openProp, onOpenChange, onPaneWidthChange }: AiCoachProps) {
  const [managedAccess, setManagedAccess] = useState(false);
  const [internalOpen, setInternalOpen] = useState(false);
  const [chats, setChats] = useState<ChatConversation[]>([]);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [paneWidth, setPaneWidth] = useState(410);
  const open = openProp ?? internalOpen;
  const setOpen = (nextOpen: boolean) => {
    setInternalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [pendingChatDeleteId, setPendingChatDeleteId] = useState<string | null>(null);
  const [pendingChatRenameId, setPendingChatRenameId] = useState<string | null>(null);
  const [chatNameDraft, setChatNameDraft] = useState('');
  const [resizing, setResizing] = useState(false);
  const [storageHydrated, setStorageHydrated] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [realtimeListening, setRealtimeListening] = useState(false);
  const [pendingAction, setPendingAction] = useState<AiAction | null>(null);
  const [pendingActionContext, setPendingActionContext] = useState<{
    requestId?: string;
    responseId?: string;
    apiKey?: string;
    messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
  }>({});
  const [autoSendPending, setAutoSendPending] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const resizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const followStreamRef = useRef(true);
  const draftInputRef = useRef<HTMLTextAreaElement>(null);
  const inlineEditInputRef = useRef<HTMLTextAreaElement>(null);
  const chatNameInputRef = useRef<HTMLInputElement>(null);
  const speechBufferRef = useRef('');
  const speechQueueRef = useRef<string[]>([]);
  const speechActiveRef = useRef(false);
  const speechGenerationRef = useRef(0);
  const speechAudioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<BrowserRecognition | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const realtimeConnectionRef = useRef<RTCPeerConnection | null>(null);
  const realtimeStreamRef = useRef<MediaStream | null>(null);
  const realtimeAudioRef = useRef<HTMLAudioElement>(null);
  const vadTimerRef = useRef<number | null>(null);
  const recordingChunksRef = useRef<Blob[]>([]);
  const lastVoiceAtRef = useRef(0);
  const shouldKeepListeningRef = useRef(false);
  const midiActiveRef = useRef(midiActive);
  const autoSendTimerRef = useRef<number | null>(null);
  const autoSendEligibleRef = useRef(false);
  const autoSendSubmittingRef = useRef(false);
  const activeChat = chats.find((chat) => chat.id === activeChatId) ?? chats[0] ?? null;
  const messages = activeChat?.messages ?? [];

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => setManagedAccess(Boolean(data.session)));
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => setManagedAccess(Boolean(session)));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => { midiActiveRef.current = midiActive; }, [midiActive]);

  const stopSpeech = () => {
    speechGenerationRef.current += 1;
    speechBufferRef.current = '';
    speechQueueRef.current = [];
    window.speechSynthesis?.cancel();
    const audio = speechAudioRef.current;
    if (audio) { audio.pause(); audio.src = ''; speechAudioRef.current = null; }
  };

  const speakWithBrowser = (text: string, generation: number) => new Promise<void>((resolve) => {
    if (!window.speechSynthesis || generation !== speechGenerationRef.current) return resolve();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve();
    window.speechSynthesis.speak(utterance);
  });

  const speakWithOpenAi = async (text: string, generation: number) => {
    const response = await fetch('/api/ai/speech', { method: 'POST', headers: await authHeaders({ 'content-type': 'application/json' }), body: JSON.stringify({ apiKey, text }) });
    if (!response.ok) throw new Error('OpenAI speech failed.');
    const audio = new Audio(URL.createObjectURL(await response.blob()));
    speechAudioRef.current = audio;
    await new Promise<void>((resolve) => {
      audio.onended = () => resolve();
      audio.onerror = () => resolve();
      if (generation !== speechGenerationRef.current) { audio.pause(); resolve(); return; }
      void audio.play().catch(() => resolve());
    });
    URL.revokeObjectURL(audio.src);
    if (speechAudioRef.current === audio) speechAudioRef.current = null;
  };

  const drainSpeech = async () => {
    if (speechActiveRef.current) return;
    speechActiveRef.current = true;
    const generation = speechGenerationRef.current;
    while (speechQueueRef.current.length && generation === speechGenerationRef.current) {
      const text = speechQueueRef.current.shift();
      if (!text) continue;
      try {
        if (apiKey || managedAccess) await speakWithOpenAi(text, generation);
        else await speakWithBrowser(text, generation);
      } catch {
        logAppEvent('ai.voice.fallback', { textLength: text.length }, 'warn');
        await speakWithBrowser(text, generation);
      }
    }
    speechActiveRef.current = false;
  };

  const queueSpeech = (delta: string, flush = false) => {
    if (!aiVoiceEnabled) return;
    speechBufferRef.current += delta;
    const parsed = splitSpeechSentences(speechBufferRef.current);
    speechBufferRef.current = parsed.remainder;
    speechQueueRef.current.push(...parsed.sentences.map(speechText).filter(Boolean));
    if (flush && speechBufferRef.current.trim()) {
      speechQueueRef.current.push(speechText(speechBufferRef.current));
      speechBufferRef.current = '';
    }
    void drainSpeech();
  };

  useEffect(() => { if (!aiVoiceEnabled) stopSpeech(); }, [aiVoiceEnabled]);
  const setMessages = (updater: ChatMessage[] | ((current: ChatMessage[]) => ChatMessage[])) => {
    if (!activeChat?.id) return;
    setChats((current) => current.map((chat) => chat.id === activeChat.id ? { ...chat, messages: typeof updater === 'function' ? updater(chat.messages) : updater, updatedAt: Date.now() } : chat));
  };

  useEffect(() => {
    const hydrationTimer = window.setTimeout(() => {
      const stored = readStoredChats();
      const hydratedChats = stored.chats.length ? stored.chats : [{ id: crypto.randomUUID(), name: 'New AI chat', messages: [], createdAt: Date.now(), updatedAt: Date.now() } satisfies ChatConversation];
      setChats(hydratedChats);
      setActiveChatId(stored.activeChatId ?? hydratedChats[0]?.id ?? null);
      setPaneWidth(stored.paneWidth);
      onPaneWidthChange?.(stored.paneWidth);
      setStorageHydrated(true);
      logAppEvent('ai.chat.hydrated', { chatCount: stored.chats.length, messageCount: stored.chats.reduce((count, chat) => count + chat.messages.length, 0) });
    }, 0);
    return () => window.clearTimeout(hydrationTimer);
  }, [onPaneWidthChange]);

  useEffect(() => {
    const reloadAccountChats = () => {
      const stored = readStoredChats();
      if (!stored.chats.length) return;
      setChats(stored.chats);
      setActiveChatId(stored.activeChatId ?? stored.chats[0]?.id ?? null);
      setPaneWidth(stored.paneWidth);
      onPaneWidthChange?.(stored.paneWidth);
      setStorageHydrated(true);
    };
    window.addEventListener('breezypiano-account-chat-change', reloadAccountChats);
    return () => window.removeEventListener('breezypiano-account-chat-change', reloadAccountChats);
  }, [onPaneWidthChange]);

  useEffect(() => {
    if (!storageHydrated) return;
    try { window.localStorage.setItem(storageKey, JSON.stringify({ chats, activeChatId: activeChat?.id ?? null, paneWidth })); logAppEvent('ai.chat.persisted', { chatCount: chats.length, messageCount: chats.reduce((count, chat) => count + chat.messages.length, 0) }); } catch { logAppEvent('ai.chat.persistence_failed', {}, 'warn'); }
    window.dispatchEvent(new Event('breezypiano-account-chat-updated'));
    if (followStreamRef.current) endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeChat?.id, activeChatId, chats, paneWidth, storageHydrated]);

  useEffect(() => {
    followStreamRef.current = true;
  }, [activeChat?.id]);

  useEffect(() => {
    if (!pendingChatRenameId) return;
    window.setTimeout(() => {
      chatNameInputRef.current?.focus();
      chatNameInputRef.current?.select();
    }, 0);
  }, [pendingChatRenameId]);

  const newChat = () => {
    const chat = { id: crypto.randomUUID(), name: 'New AI chat', messages: [], createdAt: Date.now(), updatedAt: Date.now() } satisfies ChatConversation;
    setChats((current) => [...current, chat]);
    setActiveChatId(chat.id);
    setSwitcherOpen(false);
    setEditingMessageId(null);
    setError(null);
    logAppEvent('ai.chat.reset');
  };

  const cancelEdit = () => {
    setEditingMessageId(null);
    setDraft('');
    logAppEvent('ai.message.edit_cancelled');
  };

  useEffect(() => {
    if (!resizing) return undefined;
    const move = (event: PointerEvent) => {
      const start = resizeRef.current;
      if (!start) return;
      const nextWidth = resizeChatPane(window.innerWidth, leftBoundary, start.startWidth + start.startX - event.clientX);
      setPaneWidth(nextWidth);
      onPaneWidthChange?.(nextWidth);
    };
    const stop = () => { resizeRef.current = null; setResizing(false); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', stop, { once: true });
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop); };
  }, [leftBoundary, onPaneWidthChange, resizing]);

  const startResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    resizeRef.current = { startX: event.clientX, startWidth: paneWidth };
    setResizing(true);
  };

  const clearAutoSendTimer = () => {
    if (autoSendTimerRef.current !== null) window.clearTimeout(autoSendTimerRef.current);
    autoSendTimerRef.current = null;
    setAutoSendPending(false);
  };

  const setManualDraft = (value: string) => {
    autoSendEligibleRef.current = false;
    clearAutoSendTimer();
    setDraft(value);
  };

  const appendTranscript = (transcript: string) => {
    if (!transcript) return;
    logAppEvent('ai.transcription.completed', { transcriptLength: transcript.length });
    autoSendEligibleRef.current = true;
    setDraft((current) => `${current}${current && !/\s$/.test(current) ? ' ' : ''}${transcript}`.trimStart());
  };

  useEffect(() => {
    if (!autoSendEnabled || !listening || busy || editingMessageId || !autoSendEligibleRef.current || !canAutoSendDraft(draft)) {
      clearAutoSendTimer();
      return;
    }
    clearAutoSendTimer();
    setAutoSendPending(true);
    autoSendTimerRef.current = window.setTimeout(() => {
      autoSendTimerRef.current = null;
      setAutoSendPending(false);
      autoSendEligibleRef.current = false;
      autoSendSubmittingRef.current = true;
      draftInputRef.current?.form?.requestSubmit();
    }, AUTO_SEND_SILENCE_MS);
    return clearAutoSendTimer;
  }, [autoSendEnabled, busy, draft, editingMessageId, listening]);

  const stopTranscription = () => {
    autoSendEligibleRef.current = false;
    clearAutoSendTimer();
    shouldKeepListeningRef.current = false;
    if (vadTimerRef.current !== null) window.clearTimeout(vadTimerRef.current);
    vadTimerRef.current = null;
    recognitionRef.current?.stop?.();
    const recorderIsActive = recorderRef.current?.state === 'recording';
    if (recorderIsActive) recorderRef.current?.stop();
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    void audioContextRef.current?.close();
    audioContextRef.current = null;
    recognitionRef.current = null;
    recorderRef.current = null;
    mediaStreamRef.current = null;
    if (!recorderIsActive) recordingChunksRef.current = [];
    setListening(false);
  };

  const stopRealtime = () => {
    realtimeConnectionRef.current?.close();
    realtimeConnectionRef.current = null;
    realtimeStreamRef.current?.getTracks().forEach((track) => track.stop());
    realtimeStreamRef.current = null;
    if (realtimeAudioRef.current) realtimeAudioRef.current.srcObject = null;
    setRealtimeListening(false);
    logAppEvent('ai.realtime.stopped');
  };

  const startRealtime = async () => {
    if (realtimeListening) { stopRealtime(); return; }
    if (!apiKey && !managedAccess) { setError('Add an OpenAI API key or sign in to use Breezy Piano AI.'); return; }
    if (!window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) { setError('Real-time voice is not supported in this browser.'); return; }
    try {
      const stream = await withRealtimeSetupTimeout(navigator.mediaDevices.getUserMedia({ audio: true }));
      const connection = new RTCPeerConnection();
      realtimeStreamRef.current = stream;
      realtimeConnectionRef.current = connection;
      const remoteStream = new MediaStream();
      connection.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => remoteStream.addTrack(track));
        const audio = realtimeAudioRef.current ?? new Audio();
        realtimeAudioRef.current = audio;
        audio.srcObject = remoteStream;
        void audio.play().catch(() => undefined);
      };
      stream.getTracks().forEach((track) => connection.addTrack(track, stream));
      await connection.setLocalDescription(await connection.createOffer());
      await new Promise<void>((resolve) => {
        if (connection.iceGatheringState === 'complete') resolve();
        else connection.addEventListener('icegatheringstatechange', () => { if (connection.iceGatheringState === 'complete') resolve(); }, { once: true });
      });
      const response = await withRealtimeSetupTimeout(fetch('/api/ai/realtime', { method: 'POST', headers: await authHeaders({ 'content-type': 'application/json' }), body: JSON.stringify({ apiKey, sdp: connection.localDescription?.sdp, context }) }));
      if (!response.ok) { const payload = await response.json().catch(() => null) as { error?: string } | null; throw new Error(payload?.error || 'OpenAI real-time voice failed.'); }
      await withRealtimeSetupTimeout(connection.setRemoteDescription({ type: 'answer', sdp: await response.text() }));
      setRealtimeListening(true);
      setError(null);
      logAppEvent('ai.realtime.started');
    } catch (caught) {
      stopRealtime();
      setError(caught instanceof Error ? caught.message : 'OpenAI real-time voice failed.');
      logAppEvent('ai.realtime.failed', { errorName: caught instanceof Error ? caught.name : 'unknown' }, 'warn');
    }
  };

  useEffect(() => () => stopRealtime(), []);

  const transcribeWithOpenAi = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw new Error('Audio recording is not supported in this browser.');
    const AudioContextConstructor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) throw new Error('Local voice activity detection is not supported in this browser.');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaStreamRef.current = stream;
    const recordingFormat = chooseVoiceRecordingFormat((mimeType) => MediaRecorder.isTypeSupported(mimeType));
    const recorder = new MediaRecorder(stream, recordingFormat.mimeType ? { mimeType: recordingFormat.mimeType } : undefined);
    const audioContext = new AudioContextConstructor();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 1024;
    audioContext.createMediaStreamSource(stream).connect(analyser);
    await audioContext.resume();
    recorderRef.current = recorder;
    audioContextRef.current = audioContext;
    recordingChunksRef.current = [];
    recorder.ondataavailable = (event) => { if (event.data.size) recordingChunksRef.current.push(event.data); };
    recorder.onstop = () => {
      const chunks = recordingChunksRef.current;
      recordingChunksRef.current = [];
      if (!chunks.length) return;
      void (async () => {
        try {
          const audio = new File(chunks, `dictation.${recordingFormat.extension}`, { type: recorder.mimeType || recordingFormat.mimeType || 'audio/webm' });
          const form = new FormData();
          form.set('apiKey', apiKey);
          form.set('file', audio);
          const response = await fetch('/api/ai/transcribe', { method: 'POST', headers: await authHeaders(), body: form });
          const payload = await response.json() as { error?: string; text?: string };
          if (!response.ok) throw new Error(payload.error || 'OpenAI transcription failed.');
          appendTranscript(payload.text?.trim() ?? '');
        } catch (error) {
      setError(error instanceof Error ? error.message : 'OpenAI transcription failed.');
          logAppEvent('ai.transcription.failed', { errorName: error instanceof Error ? error.name : 'unknown' }, 'warn');
        }
      })();
    };
    shouldKeepListeningRef.current = true;
    setListening(true);
    logAppEvent('ai.transcription.started', { provider: 'openai' });
    const samples = new Float32Array(analyser.fftSize);
    const detect = () => {
      if (!shouldKeepListeningRef.current) return;
      analyser.getFloatTimeDomainData(samples);
      const now = performance.now();
      if (canCaptureVoice(midiActiveRef.current, isVoiceActive(samples))) {
        lastVoiceAtRef.current = now;
        if (recorder.state === 'inactive') recorder.start();
      } else if (recorder.state === 'recording' && now - lastVoiceAtRef.current >= 700) {
        recorder.stop();
      }
      vadTimerRef.current = window.setTimeout(detect, 50);
    };
    detect();
  };

  const transcribe = () => {
    if (listening) { stopTranscription(); return; }
    if (aiTranscriptionEnabled) {
      void transcribeWithOpenAi().catch((error: unknown) => {
        setListening(false);
        setError(error instanceof Error ? error.message : 'OpenAI transcription failed.');
        logAppEvent('ai.transcription.failed', { errorName: error instanceof Error ? error.name : 'unknown' }, 'warn');
      });
      return;
    }
    const speechWindow = window as Window & { SpeechRecognition?: new () => BrowserRecognition; webkitSpeechRecognition?: new () => BrowserRecognition };
    const SpeechRecognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognition) { setError('Voice transcription is not supported in this browser.'); logAppEvent('ai.transcription.unavailable', {}, 'warn'); return; }
    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    shouldKeepListeningRef.current = true;
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event) => { for (let index = event.resultIndex ?? 0; index < event.results.length; index += 1) appendTranscript(event.results[index]?.[0]?.transcript ?? ''); };
    recognition.onend = () => { if (shouldKeepListeningRef.current && recognitionRef.current === recognition) { window.setTimeout(() => { try { recognition.start(); } catch { /* browser is already restarting */ } }, 100); } else if (!shouldKeepListeningRef.current) { recognitionRef.current = null; setListening(false); } };
    setListening(true);
    logAppEvent('ai.transcription.started', { provider: 'browser' });
    recognition.start();
  };

  const voiceActive = listening;

  useEffect(() => () => stopTranscription(), []);

  const send = async (submittedContent = '') => {
    const content = (submittedContent || draftInputRef.current?.value || draft).trim();
    const autoSendSubmitting = autoSendSubmittingRef.current;
    autoSendSubmittingRef.current = false;
    if (!content || (voiceActive && !autoSendSubmitting)) return;
    if (busy) { logAppEvent('ai.request.ignored_busy', { messageLength: content.length }, 'debug'); return; }
    stopSpeech();
    const chatId = activeChat?.id;
    const shouldNameChat = messages.length === 0 && activeChat?.name === 'New AI chat';
    const userMessage: ChatMessage = { id: editingMessageId ?? crypto.randomUUID(), role: 'user', content };
    const nextMessages = editingMessageId ? editChatFromMessage(messages, editingMessageId, content) : [...messages, userMessage];
    setMessages(nextMessages);
    setEditingMessageId(null);
    setDraft('');
    setError(null);
    setBusy(true);
    abortRef.current = new AbortController();
    const currentApiKey = apiKey || readStoredApiKey();
    if (shouldNameChat && chatId && currentApiKey) void requestChatTitle(currentApiKey, content, context).then((name) => {
      if (!name) return;
      setChats((current) => current.map((chat) => chat.id === chatId && chat.name === 'New AI chat' ? { ...chat, name } : chat));
    }).catch(() => logAppEvent('ai.chat.naming_failed', {}, 'warn'));
    const requestId = crypto.randomUUID();
    const startedAt = currentTime();
    let phase = 'request';
    const requestMessages = nextMessages.map(({ role, content: text }) => ({ role, content: text }));
    logLocalAppEvent('ai.request.trace', { requestId, request: { messages: requestMessages, context } });
    logAppEvent('ai.request.started', { requestId, messageCount: nextMessages.length, messageLength: content.length, hasApiKey: Boolean(currentApiKey) });
    try {
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: await authHeaders({ 'content-type': 'application/json' }),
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
      const visualCalls = new Map<string, { name: string; arguments: string }>();
      const readCalls = new Map<string, { name: 'read_app'; arguments: string }>();
      const memoryCalls = new Map<string, { name: 'remember_memory' | 'recall_memory'; arguments: string }>();
      const callIdAliases = new Map<string, string>();
      const assistantId = crypto.randomUUID();
      const streamStats = { bytes: 0, eventCount: 0, textDeltaCount: 0, done: false, eventTypes: {} as Record<string, number>, responseId: undefined as string | undefined };
      setMessages((current) => [...current, { id: assistantId, role: 'assistant', content: '' }]);
      logAppEvent('ai.response.placeholder_created', { requestId, assistantId });
      if (response.headers.get('content-type')?.includes('application/json')) {
        phase = 'json';
        const payload = await response.json() as { text?: string; citations?: Citation[]; action?: unknown; visuals?: unknown[] };
        logLocalAppEvent('ai.response.trace', { requestId, response: payload });
        answer = payload.text ?? '';
        queueSpeech(answer, true);
        const visuals = payload.visuals?.map(validateAiVisual).filter((visual): visual is AiVisual => Boolean(visual)) ?? [];
        logAppEvent(answer ? 'ai.response.completed' : 'ai.response.empty', { requestId, textChars: answer.length, citationCount: payload.citations?.length ?? 0 });
        const action = validateAiAction(payload.action);
        setMessages((current) => action && !answer
          ? current.filter((message) => message.id !== assistantId)
          : current.map((message) => message.id === assistantId ? { ...message, content: answer || (visuals.length ? '' : 'The AI returned no text. Please try again.'), citations: payload.citations, visuals } : message));
        if (action) {
          if (requiresAiConfirmation(action)) { setPendingAction(action); setPendingActionContext({ requestId, apiKey: currentApiKey, messages: requestMessages }); }
          else {
            onAction(action, { requestId });
          }
        }
        return;
      }
      if (!response.body) throw new Error('The AI provider returned an empty stream.');
      phase = 'stream';
      logAppEvent('ai.stream.started', { requestId });
      const streamTraceEvents: unknown[] = [];
      const reader = response.body.getReader();
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        streamStats.bytes += chunk.value.byteLength;
        buffer += decoder.decode(chunk.value, { stream: true });
        const parsed = consumeSseBuffer(buffer);
        buffer = parsed.remainder;
        streamTraceEvents.push(...parsed.events);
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
          const item = event.item as { type?: string; name?: string; id?: string; call_id?: string } | undefined;
          const annotation = event.annotation as { type?: string; url?: string; title?: string } | undefined;
          const response = event.response as { id?: string } | undefined;
          if (response?.id) streamStats.responseId = response.id;
          if (type === 'response.output_item.added' && item?.type === 'function_call' && item.name === 'read_app') {
            const callId = item.call_id ?? item.id;
            if (callId) {
              if (item.id && item.call_id) callIdAliases.set(item.id, item.call_id);
              readCalls.set(callId, { name: 'read_app', arguments: '' });
            }
          }
          if (type === 'response.output_item.added' && item?.type === 'function_call' && (item.name === 'remember_memory' || item.name === 'recall_memory')) {
            const callId = item.call_id ?? item.id;
            if (callId) {
              if (item.id && item.call_id) callIdAliases.set(item.id, item.call_id);
              memoryCalls.set(callId, { name: item.name, arguments: '' });
            }
          }
          if (type === 'response.output_item.added' && item?.type === 'function_call' && item.name !== 'show_chord' && item.name !== 'show_sequence' && item.name !== 'read_app' && item.name !== 'remember_memory' && item.name !== 'recall_memory') actionName = item.name ?? '';
          if (type === 'response.output_item.added' && item?.type === 'function_call' && (item.name === 'show_chord' || item.name === 'show_sequence')) visualCalls.set(item.call_id ?? item.id ?? item.name, { name: item.name, arguments: '' });
          if (type === 'response.function_call_arguments.delta' && delta) {
            const eventCallId = typeof event.call_id === 'string' ? event.call_id : typeof event.item_id === 'string' ? event.item_id : undefined;
            const callId = eventCallId ? callIdAliases.get(eventCallId) ?? eventCallId : undefined;
            if (callId && readCalls.has(callId)) readCalls.set(callId, { ...readCalls.get(callId)!, arguments: readCalls.get(callId)!.arguments + delta });
            else if (callId && memoryCalls.has(callId)) memoryCalls.set(callId, { ...memoryCalls.get(callId)!, arguments: memoryCalls.get(callId)!.arguments + delta });
            else if (callId && visualCalls.has(callId)) visualCalls.set(callId, { ...visualCalls.get(callId)!, arguments: visualCalls.get(callId)!.arguments + delta });
            else actionArguments += delta;
          }
          if (type === 'response.output_text.annotation.added' && annotation?.type === 'url_citation' && annotation.url) citations.push({ url: annotation.url, title: annotation.title });
          if (type === 'response.output_text.delta' && delta) {
            streamStats.textDeltaCount += 1;
            answer += delta;
            queueSpeech(delta);
            setMessages((current) => current.map((message) => message.id === assistantId ? { ...message, content: answer, citations } : message));
          }
        }
      }
      buffer += decoder.decode();
      const finalParsed = consumeSseBuffer(buffer, true);
      streamTraceEvents.push(...finalParsed.events);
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
        const eventCallId = typeof event.call_id === 'string' ? event.call_id : typeof event.item_id === 'string' ? event.item_id : undefined;
        const callId = eventCallId ? callIdAliases.get(eventCallId) ?? eventCallId : undefined;
        if (type === 'response.function_call_arguments.done' && typeof event.arguments === 'string' && callId && readCalls.has(callId)) readCalls.set(callId, { ...readCalls.get(callId)!, arguments: event.arguments });
        if (type === 'response.function_call_arguments.done' && typeof event.arguments === 'string' && callId && memoryCalls.has(callId)) memoryCalls.set(callId, { ...memoryCalls.get(callId)!, arguments: event.arguments });
        if (type === 'response.function_call_arguments.done' && typeof event.arguments === 'string' && callId && visualCalls.has(callId)) visualCalls.set(callId, { ...visualCalls.get(callId)!, arguments: event.arguments });
      }
      const visuals = parseVisualCalls(visualCalls);
      queueSpeech('', true);
      logAppEvent('ai.stream.completed', { requestId, ...streamStats });
      logLocalAppEvent('ai.response.trace', { requestId, response: { streamStats, events: streamTraceEvents } });
      let action = actionName ? (() => {
        try { return validateAiAction({ type: actionName, ...JSON.parse(actionArguments) }); } catch { return null; }
      })() : null;
      let finalAnswer = answer;
      let finalVisuals = visuals;
      if ((readCalls.size || memoryCalls.size) && streamStats.responseId) {
        const buildContextToolItems = (calls: CollectedAiResponse['calls']) => {
          const toolCalls = calls.map((call) => ({ type: 'function_call' as const, call_id: call.callId, name: call.name, arguments: call.arguments }));
          const toolOutputs = calls.map((call) => {
            if (call.name === 'read_app') {
              try {
                return { type: 'function_call_output' as const, call_id: call.callId, output: JSON.stringify(onReadCapability(JSON.parse(call.arguments) as never)) };
              } catch {
                return { type: 'function_call_output' as const, call_id: call.callId, output: JSON.stringify({ error: 'Invalid read request.' }) };
              }
            }
            try {
              const request = JSON.parse(call.arguments) as { category?: AiMemoryCategory; content?: string; query?: string; limit?: number };
              if (call.name === 'remember_memory' && request.category && request.content) {
                const memories = addMemory(readStoredMemories(window.localStorage), { category: request.category, content: request.content });
                writeStoredMemories(window.localStorage, memories);
                logAppEvent('ai.memory.write', { requestId, category: request.category, contentChars: request.content.length, itemCount: memories.length });
                return { type: 'function_call_output' as const, call_id: call.callId, output: JSON.stringify({ ok: memories.length > 0 }) };
              }
              if (call.name === 'recall_memory' && typeof request.query === 'string') {
                const memories = recallMemories(readStoredMemories(window.localStorage), { query: request.query, category: request.category, limit: request.limit });
                logAppEvent('ai.memory.read', { requestId, category: request.category ?? null, queryChars: request.query.length, itemCount: memories.length });
                return { type: 'function_call_output' as const, call_id: call.callId, output: JSON.stringify({ memories }) };
              }
              logAppEvent('ai.memory.invalid', { requestId, name: call.name, argumentChars: call.arguments.length, fields: Object.keys(request) });
            } catch { /* invalid memory calls are reported to the model */ }
            logAppEvent('ai.memory.invalid', { requestId, name: call.name, argumentChars: call.arguments.length });
            return { type: 'function_call_output' as const, call_id: call.callId, output: JSON.stringify({ error: 'Invalid memory request.' }) };
          });
          return [...toolCalls, ...toolOutputs];
        };
        const isContextCall = (call: CollectedAiResponse['calls'][number]) => call.name === 'read_app' || call.name === 'remember_memory' || call.name === 'recall_memory';
        const initialCalls = [
          ...[...readCalls.entries()].map(([callId, call]) => ({ callId, name: call.name, arguments: call.arguments })),
          ...[...memoryCalls.entries()].map(([callId, call]) => ({ callId, name: call.name, arguments: call.arguments })),
        ];
        const requestFollowup = async (toolOutputs: ReturnType<typeof buildContextToolItems>, round: number, newCallCount: number) => {
          logAppEvent('ai.context_followup.started', {
            requestId,
            responseId: streamStats.responseId,
            round,
            toolCallCount: newCallCount,
            toolOutputCount: toolOutputs.filter((item) => item.type === 'function_call_output').length,
            replayedItemCount: toolOutputs.length,
            callNames: [...new Set(toolOutputs.filter((item) => item.type === 'function_call').map((item) => item.name))],
          });
          const followupRequest = { messages: requestMessages, context, previousResponseId: streamStats.responseId, toolOutputs };
          logLocalAppEvent('ai.context_followup.request_trace', { requestId, round, request: followupRequest });
          const followupResponse = await fetch('/api/ai', {
            method: 'POST',
            headers: await authHeaders({ 'content-type': 'application/json' }),
            body: JSON.stringify({ apiKey: currentApiKey, ...followupRequest }),
            signal: abortRef.current?.signal,
          });
          if (!followupResponse.ok) {
            const body = await followupResponse.text();
            logAppEvent('ai.context_followup.failed', {
              requestId,
              ...describeAiHttpFailure(followupResponse.status, body),
              contentType: followupResponse.headers.get('content-type') ?? 'unknown',
              responseBodyLength: body.length,
            }, 'warn');
            throw new Error('The AI context read failed.');
          }
          logAppEvent('ai.context_followup.received', { requestId, round, status: followupResponse.status, contentType: followupResponse.headers.get('content-type') ?? 'unknown' });
          const followup = await collectAiResponse(followupResponse);
          logLocalAppEvent('ai.context_followup.response_trace', { requestId, round, response: followup });
          return followup;
        };
        let toolHistory = buildContextToolItems(initialCalls);
        let followup = await requestFollowup(toolHistory, 1, initialCalls.length);
        let followupCalls = [...followup.calls];
        let followupRoundCount = 1;
        for (let round = 2; round <= 4; round += 1) {
          const nextCalls = followup.calls.filter(isContextCall);
          if (!nextCalls.length) break;
          toolHistory = [...toolHistory, ...buildContextToolItems(nextCalls)];
          followup = await requestFollowup(toolHistory, round, nextCalls.length);
          followupCalls = [...followupCalls, ...followup.calls];
          followupRoundCount = round;
        }
        logAppEvent('ai.context_followup.completed', {
          requestId,
          roundCount: followupRoundCount,
          returnedCallCount: followupCalls.length,
          textChars: followup.answer.length,
          callNames: [...new Set(followupCalls.map((call) => call.name))],
        });
        finalAnswer = followup.answer || finalAnswer;
        citations.push(...followup.citations);
        const followupAction = followupCalls.find((call) => !isContextCall(call) && call.name !== 'show_chord' && call.name !== 'show_sequence');
        if (followupAction) {
          try { action = validateAiAction({ type: followupAction.name, ...JSON.parse(followupAction.arguments) }); } catch { action = null; }
        }
        const followupVisuals = new Map(followupCalls.filter((call) => call.name === 'show_chord' || call.name === 'show_sequence').map((call) => [call.callId, { name: call.name, arguments: call.arguments }]));
        finalVisuals = parseVisualCalls(followupVisuals);
      }
      if (action) {
        if (action) {
          if (requiresAiConfirmation(action)) { setPendingAction(action); setPendingActionContext({ requestId, responseId: streamStats.responseId, apiKey: currentApiKey, messages: requestMessages }); }
          else {
            onAction(action, { requestId, responseId: streamStats.responseId });
          }
        }
      }
      setMessages((current) => action && !finalAnswer
        ? current.filter((message) => message.id !== assistantId)
        : current.map((message) => message.id === assistantId ? { ...message, content: finalAnswer || (finalVisuals.length ? '' : 'The AI returned no text. Please try again.'), citations, visuals: finalVisuals } : message));
      logAppEvent(finalAnswer ? 'ai.response.completed' : 'ai.response.empty', { requestId, textChars: finalAnswer.length, citationCount: citations.length, action: Boolean(actionName) });
    } catch (caught) {
      const error = caught as Error;
      if (error.name !== 'AbortError') {
        logLocalAppEvent('ai.response.error_trace', { requestId, phase, error: { name: error.name, message: error.message } }, 'warn');
        setError(error.message || 'The AI request failed.');
        const errorName = error.name || 'Error';
        const errorStack = error.stack;
        Sentry.withScope((scope) => {
          scope.setTag('feature', 'ai-coach');
          scope.setTag('phase', phase);
          scope.setContext('ai_request', {
            request_id: requestId,
          });
          const safeError = new Error(errorName);
          safeError.stack = errorStack;
          Sentry.captureException(safeError);
        });
            logAppEvent('ai.request.failed', { requestId, phase, errorName: error.name }, 'warn');
      } else logAppEvent('ai.request.cancelled', { requestId, phase }, 'warn');
    } finally {
      logAppEvent('ai.request.finished', { requestId, durationMs: currentTime() - startedAt, phase }, 'debug');
      abortRef.current = null;
      setBusy(false);
    }
  };

  const acceptAction = () => {
    if (!pendingAction) return;
    const result = onAction(pendingAction, pendingActionContext);
    const action = pendingAction;
    const actionContext = pendingActionContext;
    setPendingAction(null);
    setPendingActionContext({});
    void requestAiActionReply({ apiKey: actionContext.apiKey ?? apiKey, messages: actionContext.messages ?? [], context, action, result, signal: abortRef.current?.signal }).then((reply) => {
      setMessages((current) => [...current, { id: crypto.randomUUID(), role: 'assistant', content: reply || (result.ok ? 'The change was applied.' : result.error) }]);
    });
  };

  const startEdit = (message: ChatMessage) => {
    setEditingMessageId(message.id);
    setDraft(message.content);
    window.setTimeout(() => {
      inlineEditInputRef.current?.focus();
      inlineEditInputRef.current?.select();
    }, 0);
  };

  const selectChat = (chatId: string) => {
    setActiveChatId(chatId);
    setSwitcherOpen(false);
    setEditingMessageId(null);
    setDraft('');
    setError(null);
  };

  const startChatRename = (chat: ChatConversation) => {
    setSwitcherOpen(false);
    setPendingChatRenameId(chat.id);
    setChatNameDraft(chat.name);
  };

  const cancelChatRename = () => {
    setPendingChatRenameId(null);
    setChatNameDraft('');
  };

  const saveChatRename = () => {
    if (!pendingChatRenameId || !chatNameDraft.trim()) return;
    setChats((current) => renameChat(current, pendingChatRenameId, chatNameDraft));
    setPendingChatRenameId(null);
    setChatNameDraft('');
  };

  const confirmChatDelete = () => {
    if (!pendingChatDeleteId) return;
    const wasActive = pendingChatDeleteId === activeChat?.id;
    const result = removeChat(chats, pendingChatDeleteId);
    setChats(result.chats);
    if (wasActive) setActiveChatId(result.activeChatId);
    setPendingChatDeleteId(null);
    setSwitcherOpen(false);
  };

  if (!open) return <Button type="button" variant="outline" size="icon" className="fixed bottom-52 right-5 z-40 size-12 rounded-full border-purple-300/30 bg-purple-950/90 shadow-xl" onClick={() => setOpen(true)} aria-label="Open AI coach" title="Open AI coach"><MessageCircle /></Button>;

  return <aside className="fixed inset-x-0 top-0 bottom-52 z-40 flex w-full flex-col border-l border-teal-300/20 bg-zinc-950/98 shadow-2xl lg:top-4 lg:right-4 lg:bottom-52 lg:left-auto lg:w-[var(--ai-pane-width)] lg:rounded-2xl" style={{ '--ai-pane-width': `${paneWidth}px` } as CSSProperties} aria-label="AI coach" data-chat-hydrated={storageHydrated ? 'true' : 'false'}>
    <div className="relative flex items-center gap-2 border-b border-white/10 px-3 py-3">
      <Button type="button" variant="ghost" size="icon-sm" onClick={() => setOpen(false)} aria-label="Close AI coach" title="Close AI coach"><X /></Button>
      <div className="relative flex min-w-0 flex-1 items-center justify-center gap-1">
        {pendingChatRenameId === activeChat?.id ? <input ref={chatNameInputRef} aria-label="Chat name" className="h-8 w-[min(55vw,260px)] max-w-full min-w-0 rounded-md border border-amber-300 bg-transparent px-2 py-1 text-center font-semibold outline-none" value={chatNameDraft} onChange={(event) => setChatNameDraft(event.target.value)} onFocus={(event) => event.currentTarget.select()} onBlur={saveChatRename} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); saveChatRename(); } if (event.key === 'Escape') { event.preventDefault(); cancelChatRename(); } }} /> : <button type="button" className="max-w-full truncate rounded-md px-2 py-1 font-semibold hover:bg-white/5" onClick={() => activeChat && startChatRename(activeChat)} aria-label={`Rename chat ${activeChat?.name ?? 'New AI chat'}`}>{activeChat?.name ?? 'New AI chat'}</button>}
        <Button type="button" variant="ghost" size="icon-sm" onClick={() => setSwitcherOpen((current) => !current)} aria-label="Open chat list" aria-expanded={switcherOpen}><ChevronsUpDown /></Button>
        {switcherOpen ? <div className="absolute left-1/2 top-full z-50 mt-2 max-h-72 w-64 -translate-x-1/2 overflow-y-auto rounded-xl border border-white/10 bg-zinc-900 p-1 text-left shadow-2xl" role="menu" aria-label="Previous chats">{chats.map((chat) => <div key={chat.id} className="group flex items-center gap-1 rounded-lg hover:bg-white/10"><button type="button" role="menuitem" className="min-w-0 flex-1 truncate px-3 py-2 text-left text-sm" onClick={() => selectChat(chat.id)}><span className="mr-2">{chat.id === activeChat?.id ? '✓' : ''}</span>{chat.name}</button><button type="button" className="rounded p-2 text-muted-foreground opacity-100 hover:bg-red-300/10 hover:text-red-300 sm:opacity-0 sm:group-hover:opacity-100" onClick={() => setPendingChatDeleteId(chat.id)} aria-label={`Delete chat ${chat.name}`} title="Delete chat"><Trash2 className="size-3.5" /></button></div>)}</div> : null}
      </div>
      <Button type="button" variant="ghost" size="icon-sm" onClick={newChat} aria-label="New chat" title="New chat"><Plus /></Button>
    </div>
    <button type="button" aria-label="Resize AI coach" className="pointer-events-none absolute bottom-0 left-0 top-0 z-50 block w-2 cursor-col-resize border-0 bg-transparent lg:pointer-events-auto" onPointerDown={startResize} />
    <div ref={messagesScrollRef} onScroll={(event) => { const element = event.currentTarget; followStreamRef.current = isChatAtBottom(element.scrollHeight, element.scrollTop, element.clientHeight); }} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-sm">
      {!messages.length ? <p className="rounded-xl border border-dashed border-white/10 p-4 text-muted-foreground">Ask me to explain a chord, build a song, or review your practice.</p> : null}
      {!apiKey ? <div className="rounded-xl border border-amber-300/20 bg-amber-300/5 p-4 text-xs"><p className="font-medium text-amber-100">Add your OpenAI API key in Settings to start coaching.</p><Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => onAction({ type: 'navigate', view: 'settings' })}>Open Settings</Button></div> : null}
      {messages.map((message) => <div key={message.id} className={`group relative rounded-xl px-3 py-2 ${message.role === 'user' ? 'ml-8 bg-teal-300/15 text-teal-50' : 'mr-4 bg-white/5 text-foreground'}`}>{editingMessageId === message.id ? <form onSubmit={(event) => { event.preventDefault(); void send(draft); }}><Textarea ref={inlineEditInputRef} value={draft} onChange={(event) => setManualDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); cancelEdit(); } else if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} aria-label="Edit message input" className="min-h-20 resize-none bg-black/20" disabled={busy} /><div className="mt-2 flex justify-end gap-2"><Button type="button" variant="ghost" size="sm" onClick={cancelEdit}>Cancel</Button><Button type="submit" size="sm" disabled={busy}>Save</Button></div></form> : message.content ? message.role === 'assistant' ? <div className="[&_a]:text-teal-200 [&_a]:underline [&_code]:rounded [&_code]:bg-black/30 [&_code]:px-1 [&_code]:py-0.5 [&_h1]:mb-2 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_li]:ml-4 [&_li]:list-disc [&_ol>li]:list-decimal [&_p]:mb-2 [&_p:last-child]:mb-0 [&_strong]:font-semibold"><Streamdown>{message.content}</Streamdown></div> : <p className="whitespace-pre-wrap break-words pr-7">{message.content}</p> : null}{message.visuals?.length ? <div className="mt-3 space-y-3" aria-label="AI playing examples">{message.visuals.map((visual, index) => <AiVisualCard key={`${visual.type}-${index}`} visual={visual} />)}</div> : null}{message.citations?.length ? <div className="mt-2 flex flex-wrap gap-1.5 border-t border-white/10 pt-2" aria-label="Search citations">{message.citations.map((citation) => <a key={citation.url} href={citation.url} target="_blank" rel="noreferrer" className="max-w-full truncate rounded border border-teal-300/20 px-1.5 py-0.5 text-[11px] text-teal-200 underline">{citation.title || citation.url}</a>)}</div> : null}{message.role === 'user' && editingMessageId !== message.id ? <Button type="button" variant="ghost" size="icon-sm" className="absolute bottom-1 right-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100" onClick={() => startEdit(message)} aria-label="Edit message" title="Edit message"><Pencil /></Button> : null}</div>)}
      {busy ? <div className="mr-4 rounded-xl bg-white/5 px-3 py-2"><span aria-label="AI response loading" className="ai-thinking-indicator" aria-live="polite"><span>•</span><span>•</span><span>•</span></span></div> : null}
      {error ? <p role="alert" className="rounded-lg border border-red-300/20 bg-red-300/5 p-3 text-xs text-red-200">{error}</p> : null}
      {pendingAction ? <dialog open className="fixed left-1/2 top-1/2 z-50 m-0 w-[min(90vw,360px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-amber-300/30 bg-zinc-900 p-3 text-xs text-foreground shadow-2xl" aria-label="Confirm AI action"><p className="font-medium">{isDestructiveAiAction(pendingAction) ? 'Confirm deletion' : 'Apply this change?'}</p><p className="mt-1 text-amber-50">{describeAiAction(pendingAction)}</p><div className="mt-3 flex gap-2"><Button type="button" size="sm" onClick={acceptAction}>Confirm</Button><Button type="button" size="sm" variant="outline" onClick={() => setPendingAction(null)}>Cancel</Button></div></dialog> : null}
      {pendingChatDeleteId ? <dialog open className="fixed left-1/2 top-1/2 z-50 m-0 w-[min(90vw,360px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-red-300/30 bg-zinc-900 p-3 text-xs text-foreground shadow-2xl" aria-label="Confirm chat deletion"><p className="font-medium">Delete this chat?</p><p className="mt-1 text-muted-foreground">Its messages will be removed from this browser.</p><div className="mt-3 flex gap-2"><Button type="button" size="sm" variant="destructive" onClick={confirmChatDelete}>Delete</Button><Button type="button" size="sm" variant="outline" onClick={() => setPendingChatDeleteId(null)}>Cancel</Button></div></dialog> : null}
      <div ref={endRef} />
    </div>
    {listening && <output className="block px-3 py-2 text-sm text-amber-200">Listening. Speak naturally, then pause to add text.</output>}
    <form className="border-t border-white/10 p-3" onSubmit={(event) => { event.preventDefault(); const value = new FormData(event.currentTarget).get('message'); void send(typeof value === 'string' ? value : ''); }}><div className="flex items-end gap-2"><Textarea ref={draftInputRef} name="message" rows={3} className="max-h-40 min-h-16 min-w-0 flex-1 resize-none rounded-lg px-2.5 py-2 text-sm" value={editingMessageId ? '' : draft} onChange={(event) => setManualDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} placeholder="Ask your coach…" aria-label="Message AI coach" disabled={busy || Boolean(editingMessageId)} /><Button type="button" variant="ghost" size="icon" onClick={transcribe} aria-label={listening ? 'Stop transcription' : 'Transcribe voice'} title={listening ? 'Stop transcription' : 'Transcribe voice'} disabled={busy || Boolean(editingMessageId)}>{listening ? <Square /> : <Mic />}</Button>{aiRealtimeEnabled ? <Button type="button" variant={realtimeListening ? 'default' : 'ghost'} size="icon" onClick={() => void startRealtime()} aria-label={realtimeListening ? 'Stop real-time voice' : 'Start real-time voice'} title={realtimeListening ? 'Stop real-time voice' : 'Start real-time voice'} disabled={busy || Boolean(editingMessageId)}>{realtimeListening ? <Square /> : <Radio />}</Button> : null}<Button disabled={voiceActive} type={busy ? 'button' : 'submit'} size="icon" aria-label={busy ? 'Cancel AI request' : 'Send message'} onClick={busy ? () => abortRef.current?.abort() : undefined}>{busy ? <Square /> : <Send />}</Button></div>{autoSendPending ? <p className="mt-2 text-right text-xs text-muted-foreground" aria-live="polite">Sending dictated message soon…</p> : null}</form>
  </aside>;
}
