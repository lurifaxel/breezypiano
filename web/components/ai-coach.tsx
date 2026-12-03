'use client';

import Image from 'next/image';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { ChevronsUpDown, ImagePlus, MessageCircle, Mic, Pencil, Plus, Radio, Send, Square, Trash2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { describeAiAction, isDestructiveAiAction, requiresAiConfirmation, validateAiAction, type AiAction } from '@/lib/ai-actions';
import { appendVoiceCommandResult, chatVisualKey, chatVisualState, createVoiceReply, createVoiceTranscript, editChatFromMessage, getChatContextMessages, getChatScrollTop, getUnreferencedAttachmentIds, getVisibleChatMessages, getVoiceChatExamples, hasAiResponseOutput, hideChatMessage, isAttachmentUploadCurrent, isChatAtBottom, isImagePreviewReady, migrateLegacyBrowserChats, orderAiChatParts, persistableChats, removeChat, renameChat, resetEditAttachmentState, resizeChatPane, shouldCommitAttachmentBatch, showVoiceMessageInChat, transcriptionRetryMessage, updateChatMessages, type AiChatPart, type ChatConversation, type ChatMessage } from '@/lib/ai-chat';
import { logAppEvent, logLocalAppEvent } from '@/lib/app-logger';
import { captureProductAnalyticsEvent } from '@/lib/product-analytics';
import { reportAppError } from '@/lib/app-diagnostics';
import { createAiChatFailureDiagnostic, createAiRequestFailureMetadata } from '@/lib/ai-diagnostics';
import { consumeSseBuffer, createAiHttpError, describeAiEmptyResponse, describeAiHttpFailure, describeAiStreamFailure, getAiHttpErrorUserMessage, getAiResponseText, getAiStreamFailure } from '@/lib/ai-stream';
import { Streamdown } from 'streamdown';
import { AiVisualCard, stopActiveAiVisualPlayback } from './ai-visual-card';
import { validateAiVisual, type AiVisual } from '@/lib/ai-visuals';
import { activityIntervalForTurn } from '@/lib/ai-chat';
import { buildActivitySummary } from '@/lib/practice-activity';
import { readPracticeActivitySummary } from '@/lib/practice-activity-store';
import { aiActionSpeech, shouldSpeakAiResponse, speechText, splitSpeechSentences } from '@/lib/ai-speech';
import { canCaptureVoice, createVoiceActivityDetector, getMicInputLevel, transcriptionFailureLogContext } from '@/lib/voice-activity';
import { createVoiceClipSegmenter, encodeMonoPcmWav, type VoiceAudioClip } from '@/lib/voice-clip';
import { actionFailureMessage, appendVoiceDraftText, AUTO_SEND_SILENCE_MS, canAutoSendDraft, completeVoiceDictation, createOrderedVoiceResults, draftAfterMessageEdit, editTargetForSubmission, handleSongDeletionVoiceConfirmation, hasVoiceReplyOutput, isActionableTranscriptionFailure, isSupportedTranscriptionLanguage, isVoiceTurnBlocked, isVoiceTurnCurrent, isVoiceConfirmationCurrent, isVoiceTurnReady, queuedTurnTarget, resolveComposerVoiceCommand, resolveQueuedVoiceCommand, shouldRestartVoiceRecognition, preservedDictationFromCalls, resumeIdleWaiters, shouldAutoSendPreservedDictation, shouldQueuePreservedDictation, voiceTranscriptForGeneration, waitForRequestIdle } from '@/lib/voice-turn';
import { addFunctionCallAlias, canonicalFunctionCallId } from '@/lib/ai-stream';
import type { AiActionResult, AiReadRequest } from '@/lib/ai-capabilities';
import { addMemory, recallMemories, type AiMemory, type AiMemoryCategory } from '@/lib/ai-memory';
import { withRealtimeSetupTimeout } from '@/lib/realtime';
import { getSupabase } from '@/lib/supabase';
import { blobToDataUrl, canAcceptAttachment, canSubmitChat, deleteChatAttachments, MAX_CHAT_REQUEST_IMAGE_BYTES, readChatAttachment, storeChatAttachment, validateImageAttachment, type ChatAttachment } from '@/lib/ai-attachments';
import { activeAiPracticeNotes, addAiPracticeContext, appendAiPracticeEvents, chooseAiPracticeMatch, describeAiPracticeFeedback, describeAiPracticeMiss, evaluateAiPractice, type AiPracticeEvent, type AiPracticeFeedback, type RecentAiPractice } from '@/lib/ai-practice';
import { AccountSnapshotConflictError, enqueueAccountChatSave } from '@/lib/supabase-account';
import { readBrowserData, writeBrowserChats } from '@/lib/browser-persistence';
import { VoiceInputButton } from './voice-input-button';
import { dispatchAiCoachAction, performVoiceDialogAction, voiceActionForLocalTrace, voiceCommandSucceeded, voiceDecisionMetric, voiceDialogContext, voiceRoutingTrace, type VoiceDecision } from '@/lib/voice-command';
import { getVoiceTraceVisibility, subscribeVoiceTraceVisibility } from '@/lib/voice-trace-visibility';
import { getVoiceClipCapture } from '@/lib/voice-clip-capture-setting';

type Citation = { url: string; title?: string };

const reportAccountChatConflict = (userId: string, chats: ChatConversation[]) => {
  window.dispatchEvent(new CustomEvent('breezypiano-account-snapshot-conflict', { detail: { userId, chats } }));
};
const confirmationPrompt = (action: AiAction) => action.type === 'delete_song' || action.type === 'delete_section'
  ? `Say “confirm” or “${action.type === 'delete_song' ? 'delete song' : 'delete section'}”, or “cancel”.`
  : 'Please confirm the action in the dialog.';

type AiCoachProps = {
  context: unknown;
  apiKey: string;
  aiVoiceEnabled: boolean;
  aiTranscriptionEnabled: boolean;
  dictationRequest?: number;
  aiRealtimeEnabled: boolean;
  autoSendEnabled: boolean;
  midiActive: boolean;
  inputNotes: number[];
  onAction: (action: AiAction, diagnosticContext?: { requestId?: string; responseId?: string }) => AiActionResult;
  describeActionForConfirmation?: (action: AiAction) => string;
  onVoiceConfirmation?: (transcript: string) => boolean;
  onConfirmationPendingChange?: (pending: boolean) => void;
  voiceConfirmationToken?: unknown;
  onReadCapability: (request: AiReadRequest) => Record<string, unknown> | Promise<Record<string, unknown>>;
  activityEnabled?: boolean;
  activityUserId?: string | null;
  memories: AiMemory[];
  onMemoriesChange: (memories: AiMemory[]) => void;
  leftBoundary?: number;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onPaneWidthChange?: (width: number) => void;
  persistenceMode?: 'browser' | 'account';
  accountReady?: boolean;
};

type BrowserRecognition = { continuous: boolean; interimResults: boolean; lang?: string; onresult: ((event: { resultIndex?: number; results: ArrayLike<{ isFinal: boolean; length: number; 0?: { transcript: string } }> }) => void) | null; onend: (() => void) | null; start: () => void; stop?: () => void };
type VoiceCorrelation = { voiceSessionId: string; clipId?: string };
type VoiceConfirmationSnapshot = { action: AiAction | null; externalToken: unknown };
type QueuedChatTurn = { id: string; transcript: string; generation: number; voiceRouting: boolean; status?: 'dictating'; routeAsChat?: boolean; correlation?: VoiceCorrelation; attachments?: ChatAttachment[] };

const storageKey = 'breezypiano-ai-chat';
const paneWidthStorageKey = 'breezypiano-ai-pane-width';
const settingsKey = 'breezypiano-settings';
const getServerVoiceTranscriptVisibility = () => false;
const currentTime = () => Date.now();
const createEmptyChatPlaceholder = (): ChatConversation => {
  const now = currentTime();
  return { id: crypto.randomUUID(), name: 'New AI chat', messages: [], createdAt: now, updatedAt: now, ephemeral: true };
};
const monotonicTime = () => performance.now();
const authHeaders = async (headers: Record<string, string> = {}) => {
  const session = await getSupabase()?.auth.getSession();
  const token = session?.data.session?.access_token;
  return token ? { ...headers, authorization: `Bearer ${token}` } : headers;
};

type ProviderContent = string | Array<{ type: 'input_text'; text: string } | { type: 'input_image'; image_url: string }>;
type ProviderMessage = { role: 'user' | 'assistant'; content: ProviderContent };

const toProviderMessages = async (messages: ChatMessage[], currentMessageId?: string): Promise<ProviderMessage[]> => {
  let rawImageBytes = 0;
  const providerMessages = await Promise.all(getChatContextMessages(messages).map(async ({ id, role, content, attachments }): Promise<ProviderMessage | null> => {
    if (!attachments?.length) return { role, content };
    const imageParts = (await Promise.all(attachments.map(async (attachment) => {
      const blob = await readChatAttachment(attachment.id);
      rawImageBytes += blob?.size ?? 0;
      if (rawImageBytes > MAX_CHAT_REQUEST_IMAGE_BYTES) throw new Error('The attached images are too large to send together. Remove an image or use smaller images, then try again.');
      if (!blob && id === currentMessageId) throw new Error('The attached image is no longer available in this browser. Please attach it again and retry.');
      return blob ? { type: 'input_image' as const, image_url: await blobToDataUrl(blob) } : null;
    }))).filter((part): part is { type: 'input_image'; image_url: string } => Boolean(part));
    const providerContent = [...(content ? [{ type: 'input_text' as const, text: content }] : []), ...imageParts];
    return providerContent.length ? { role, content: providerContent } : null;
  }));
  return providerMessages.filter((message): message is ProviderMessage => Boolean(message));
};

const redactProviderMessages = (messages: Array<{ role: 'user' | 'assistant'; content: ProviderContent }>) => messages.map((message) => ({
  ...message,
  content: Array.isArray(message.content) ? message.content.map((part) => part.type === 'input_image' ? { ...part, image_url: '[image]' } : part) : message.content,
}));

type AttachmentPreviewHandler = (attachments: ChatAttachment[], index: number, button: HTMLButtonElement) => void;
let activeAttachmentPreviewHandler: AttachmentPreviewHandler | undefined;

const ChatImage = ({ attachment, previewUrl, onRemove, onOpen }: { attachment: ChatAttachment; previewUrl?: string; onRemove?: () => void; onOpen?: (button: HTMLButtonElement) => void }) => {
  const [src, setSrc] = useState(previewUrl ?? '');
  useEffect(() => {
    if (previewUrl) return undefined;
    let active = true;
    void readChatAttachment(attachment.id).then((blob) => { if (active && blob) setSrc(URL.createObjectURL(blob)); });
    return () => { active = false; };
  }, [attachment.id, previewUrl]);
  useEffect(() => () => { if (src && !previewUrl) URL.revokeObjectURL(src); }, [previewUrl, src]);
  const image = src ? <Image src={src} alt={attachment.name} width={80} height={80} unoptimized className="size-full object-cover" /> : <Image src="data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=" alt={attachment.name} width={80} height={80} unoptimized className="size-full object-cover opacity-0" />;
  return <span className="relative inline-flex max-w-24 flex-col gap-1"><span className="block size-20 overflow-hidden rounded-md border border-white/15 bg-black/20">{src && onOpen ? <Button type="button" variant="ghost" className="size-full rounded-md p-0" onClick={(event) => onOpen(event.currentTarget)} aria-label={`Preview ${attachment.name}`} title={`Preview ${attachment.name}`}>{image}</Button> : image}</span>{onRemove ? <Button type="button" variant="secondary" size="icon-sm" className="absolute -right-2 -top-2 size-6 rounded-full" onClick={onRemove} aria-label={`Remove ${attachment.name}`}><X className="size-3" /></Button> : null}<span className="max-w-24 truncate text-[10px] text-muted-foreground">{attachment.name}</span></span>;
};

const AttachmentStrip = ({ attachments, onRemove, onOpen }: { attachments: ChatAttachment[]; onRemove?: (id: string) => void; onOpen?: AttachmentPreviewHandler }) => attachments.length ? <div className="flex flex-wrap gap-2" aria-label="Image attachments">{attachments.map((attachment, index) => <ChatImage key={attachment.id} attachment={attachment} onRemove={onRemove ? () => onRemove(attachment.id) : undefined} onOpen={onOpen ?? activeAttachmentPreviewHandler ? (button) => (onOpen ?? activeAttachmentPreviewHandler)?.(attachments, index, button) : undefined} />)}</div> : null;

type ImagePreview = { attachments: ChatAttachment[]; index: number };

const ImagePreviewDialog = ({ preview, onClose, onNavigate }: { preview: ImagePreview; onClose: () => void; onNavigate: (index: number) => void }) => {
  const attachment = preview.attachments[preview.index];
  const [src, setSrc] = useState('');
  const [loadedAttachmentId, setLoadedAttachmentId] = useState('');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previewRef = useRef(preview);
  const onCloseRef = useRef(onClose);
  const onNavigateRef = useRef(onNavigate);
  useEffect(() => { previewRef.current = preview; onCloseRef.current = onClose; onNavigateRef.current = onNavigate; }, [onClose, onNavigate, preview]);
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    void readChatAttachment(attachment.id).then((blob) => { if (active && blob) { objectUrl = URL.createObjectURL(blob); setLoadedAttachmentId(attachment.id); setSrc(objectUrl); } });
    return () => { active = false; if (objectUrl) window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0); };
  }, [attachment.id]);
  useEffect(() => {
    const dialogElement = dialogRef.current;
    dialogElement?.showModal();
    closeButtonRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      const current = previewRef.current;
      if (event.key === 'Escape') { event.preventDefault(); onCloseRef.current(); }
      if (event.key === 'ArrowLeft' && current.index > 0) { event.preventDefault(); onNavigateRef.current(current.index - 1); }
      if (event.key === 'ArrowRight' && current.index < current.attachments.length - 1) { event.preventDefault(); onNavigateRef.current(current.index + 1); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('keydown', onKeyDown); document.body.style.overflow = previousOverflow; if (dialogElement?.open) dialogElement.close(); };
  }, []);
  const hasPrevious = preview.index > 0;
  const hasNext = preview.index < preview.attachments.length - 1;
  return <dialog ref={dialogRef} aria-modal="true" aria-label="Image preview" className="fixed inset-0 z-[100] flex h-full w-full items-center justify-center border-0 bg-black/80 p-4 text-foreground backdrop:bg-transparent"><button type="button" className="absolute inset-0 cursor-default" onClick={onClose} aria-label="Dismiss image preview backdrop" /><div className="relative z-10 flex max-h-full max-w-full flex-col items-center gap-3 rounded-xl bg-zinc-950/95 p-4 shadow-2xl"><div className="flex w-full items-center justify-between gap-4"><div className="min-w-0"><p className="truncate font-medium">{attachment.name}</p><p className="text-xs text-muted-foreground">Image {preview.index + 1} of {preview.attachments.length}</p></div><Button ref={closeButtonRef} type="button" variant="ghost" size="icon-sm" onClick={onClose} aria-label="Close image preview" title="Close image preview"><X /></Button></div>{isImagePreviewReady(loadedAttachmentId, attachment.id, src) ? <Image src={src} alt={attachment.name} width={1600} height={1200} unoptimized className="max-h-[calc(100vh-12rem)] max-w-[min(90vw,1200px)] object-contain" /> : <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">Image unavailable</div>}{preview.attachments.length > 1 ? <div className="flex gap-2"><Button type="button" variant="outline" size="sm" onClick={() => onNavigate(preview.index - 1)} disabled={!hasPrevious} aria-label="Previous image">Previous</Button><Button type="button" variant="outline" size="sm" onClick={() => onNavigate(preview.index + 1)} disabled={!hasNext} aria-label="Next image">Next</Button></div> : null}</div></dialog>;
};

const parseVisualCalls = (calls: Map<string, { name: string; arguments: string }>) => [...calls.values()]
  .map((call) => {
    try { return validateAiVisual({ type: call.name === 'show_chord' ? 'chord' : 'sequence', ...JSON.parse(call.arguments) }); } catch { return null; }
  })
  .filter((visual): visual is AiVisual => Boolean(visual));

const AiChatParts = ({ messageId, parts, practiceActiveNotes, practiceFeedbacks, heldNotes }: { messageId: string; parts: AiChatPart[]; practiceActiveNotes: Record<string, number[]>; practiceFeedbacks: Record<string, AiPracticeFeedback>; heldNotes: number[] }) => {
  let visualIndex = 0;
  return <div className="mt-3 space-y-3" aria-label="AI playing examples">{parts.map((part, index) => {
    if (part.type === 'text') return <div key={`text-${index}`} className="[&_a]:text-teal-200 [&_a]:underline [&_code]:rounded [&_code]:bg-black/30 [&_h1]:mb-2 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_li]:ml-4 [&_li]:list-disc [&_ol>li]:list-decimal [&_p]:mb-2 [&_p:last-child]:mb-0 [&_strong]:font-semibold"><Streamdown>{part.text}</Streamdown></div>;
    const currentVisualIndex = visualIndex++;
    return <AiVisualCard key={`visual-${index}`} visual={part.visual} userActiveNotes={(chatVisualState(practiceActiveNotes, messageId, currentVisualIndex) ?? []).filter((note) => heldNotes.includes(note))} feedback={chatVisualState(practiceFeedbacks, messageId, currentVisualIndex)} />;
  })}</div>;
};

type CollectedAiResponse = {
  answer: string;
  citations: Citation[];
  responseId?: string;
  calls: Array<{ name: string; arguments: string; callId: string }>;
  parts?: AiChatPart[];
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
  let parts: AiChatPart[] | undefined;
  const consumeResponse = (event: Record<string, unknown>, type: string) => {
    const responseData = event.response as { id?: string; output?: Array<{ type?: string; name?: string; arguments?: string; content?: Array<{ type?: string; text?: string }> }> } | undefined;
    if (responseData?.id) responseId = responseData.id;
    if (type === 'response.completed' && responseData?.output) {
      const orderedParts = orderAiChatParts(responseData.output);
      parts = orderedParts.some((part) => part.type === 'visual') ? orderedParts : undefined;
    }
  };
  const consumeCall = (event: Record<string, unknown>, type: string) => {
    const item = event.item as { type?: string; name?: string; id?: string; call_id?: string } | undefined;
    if (type === 'response.output_item.added' && item?.type === 'function_call') {
      const callId = item.call_id ?? item.id;
      if (callId && item.name) {
        addFunctionCallAlias(callIdAliases, item);
        calls.set(callId, { name: item.name, arguments: '' });
      }
    }
    const delta = typeof event.delta === 'string' ? event.delta : '';
    const eventCallId = typeof event.call_id === 'string' ? event.call_id : typeof event.item_id === 'string' ? event.item_id : undefined;
    const callId = canonicalFunctionCallId(eventCallId, callIdAliases);
    if (type === 'response.function_call_arguments.delta' && callId && calls.has(callId)) calls.set(callId, { ...calls.get(callId)!, arguments: calls.get(callId)!.arguments + delta });
    if (type === 'response.function_call_arguments.done' && callId && typeof event.arguments === 'string' && calls.has(callId)) calls.set(callId, { ...calls.get(callId)!, arguments: event.arguments });
  };
  const consumeText = (event: Record<string, unknown>, type: string) => {
    const delta = typeof event.delta === 'string' ? event.delta : '';
    if (type === 'response.output_text.delta') answer += delta;
    const annotation = event.annotation as { type?: string; url?: string; title?: string } | undefined;
    if (type === 'response.output_text.annotation.added' && annotation?.type === 'url_citation' && annotation.url) citations.push({ url: annotation.url, title: annotation.title });
    if (type === 'response.output_text.done' && typeof event.text === 'string' && !answer) answer = event.text;
    if (!answer) answer = getAiResponseText(event);
  };
  const consume = (events: Record<string, unknown>[]) => {
    for (const event of events) {
      const type = typeof event.type === 'string' ? event.type : '';
      consumeResponse(event, type);
      consumeCall(event, type);
      consumeText(event, type);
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
  return { answer, citations, responseId, calls: [...calls.entries()].map(([callId, call]) => ({ ...call, callId })), parts };
};

const requestAiActionReply = async (input: {
  apiKey: string;
  messages: Array<{ role: 'user' | 'assistant'; content: ProviderContent }>;
  context: unknown;
  action: AiAction;
  result: AiActionResult;
  latestUserText?: string;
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
      latestUserText: input.latestUserText,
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

const requestChatTitle = async (apiKey: string, content: ProviderContent, context: unknown) => {
  const messages: Array<{ role: 'user'; content: ProviderContent }> = [{ role: 'user', content: Array.isArray(content)
    ? [{ type: 'input_text' as const, text: `Give this piano-coaching conversation a short name. Return only the name, with no punctuation or explanation. Use the attached image if the user provided no question.${content.filter((part): part is { type: 'input_text'; text: string } => part.type === 'input_text' && Boolean(part.text.trim())).map((part) => ` User's first question: ${part.text}`).join('')}` }, ...content.filter((part) => part.type === 'input_image')]
    : `Give this piano-coaching conversation a short name. Return only the name, with no punctuation or explanation. User's first question: ${content}` }];
  logLocalAppEvent('ai.chat.naming.request', { messages: redactProviderMessages(messages), context });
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
  const consumeTitleEvents = (events: Record<string, unknown>[]) => {
    for (const event of events) {
      if (event.type === 'response.output_text.delta' && typeof event.delta === 'string') title += event.delta;
      if (event.type === 'response.output_text.done' && typeof event.text === 'string' && !title) title = event.text;
    }
  };
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    buffer += decoder.decode(chunk.value, { stream: true });
    const parsed = consumeSseBuffer(buffer);
    buffer = parsed.remainder;
    consumeTitleEvents(parsed.events);
  }
  const parsed = consumeSseBuffer(buffer + decoder.decode(), true);
  consumeTitleEvents(parsed.events);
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

const readStoredPaneWidth = (fallback: number) => {
  if (typeof window === 'undefined') return fallback;
  const value = window.localStorage.getItem(paneWidthStorageKey);
  if (value === null) return fallback;
  const stored = Number(value);
  return Number.isFinite(stored) && stored > 0 ? stored : fallback;
};

const persistPaneWidth = (width: number) => {
  try { window.localStorage.setItem(paneWidthStorageKey, String(width)); } catch { /* persistence should not block resizing */ }
};

export function AiCoach({ context, apiKey, aiVoiceEnabled, aiTranscriptionEnabled, dictationRequest = 0, aiRealtimeEnabled, autoSendEnabled, midiActive, inputNotes, onAction, describeActionForConfirmation, onVoiceConfirmation, onConfirmationPendingChange, voiceConfirmationToken, onReadCapability, activityEnabled = true, activityUserId, memories, onMemoriesChange, leftBoundary = 256, open: openProp, onOpenChange, onPaneWidthChange, persistenceMode = 'browser', accountReady = true }: AiCoachProps) {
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
  const showVoiceTranscripts = useSyncExternalStore(subscribeVoiceTraceVisibility, getVoiceTraceVisibility, getServerVoiceTranscriptVisibility);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [pendingChatDeleteId, setPendingChatDeleteId] = useState<string | null>(null);
  const [pendingChatRenameId, setPendingChatRenameId] = useState<string | null>(null);
  const [chatNameDraft, setChatNameDraft] = useState('');
  const [resizing, setResizing] = useState(false);
  const [storageHydrated, setStorageHydrated] = useState(false);
  const [chatSaveFailed, setChatSaveFailed] = useState(false);
  const [draft, setDraft] = useState('');
  const [draftAttachments, setDraftAttachments] = useState<ChatAttachment[]>([]);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const [pendingAttachmentUploads, setPendingAttachmentUploads] = useState(0);
  const [imagePreview, setImagePreview] = useState<ImagePreview | null>(null);
  const [busy, setBusy] = useState(false);
  const [queuedVoiceTurns, setQueuedVoiceTurns] = useState<QueuedChatTurn[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const lastDictationRequestRef = useRef(0);
  const [micInputLevel, setMicInputLevel] = useState(0);
  const [speechCandidate, setSpeechCandidate] = useState(false);
  const [recordingSegment, setRecordingSegment] = useState(false);
  const [pendingTranscriptions, setPendingTranscriptions] = useState(0);
  const [requestStatus, setRequestStatus] = useState('');
  const [realtimeListening, setRealtimeListening] = useState(false);
  const [pendingAction, setPendingAction] = useState<AiAction | null>(null);
  const [pendingActionContext, setPendingActionContext] = useState<{
    requestId?: string;
    responseId?: string;
    apiKey?: string;
    messages?: Array<{ role: 'user' | 'assistant'; content: ProviderContent }>;
    latestUserText?: string;
    userMessageId?: string;
    voiceRouting?: boolean;
    preservedDictation?: string;
  }>({});
  const [autoSendPending, setAutoSendPending] = useState(false);
  const [practiceFeedbacks, setPracticeFeedbacks] = useState<Record<string, AiPracticeFeedback>>({});
  const [practiceActiveNotes, setPracticeActiveNotes] = useState<Record<string, number[]>>({});
  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false);
  const requestStatusTimerRef = useRef<number | null>(null);
  const resizeRef = useRef<{ startX: number; startWidth: number } | null>(null);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const followStreamRef = useRef(true);
  const draftInputRef = useRef<HTMLTextAreaElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const editOriginalAttachmentIdsRef = useRef<string[]>([]);
  const voiceDraftDuringEditRef = useRef('');
  const draftNewAttachmentIdsRef = useRef(new Set<string>());
  const draftAttachmentIdsRef = useRef(new Set<string>());
  const draftAttachmentsRef = useRef<ChatAttachment[]>([]);
  const pendingAttachmentUploadsRef = useRef(0);
  const pendingActionRef = useRef<AiAction | null>(null);
  const voiceConfirmationRef = useRef(onVoiceConfirmation);
  const voiceConfirmationTokenRef = useRef(voiceConfirmationToken);
  const pendingConfirmationCallbacksRef = useRef({ accept: () => {}, cancel: () => {} });
  const chatRequestGenerationRef = useRef(0);
  const failedUserIdRef = useRef<string | null>(null);
  const failedAttachmentIdsRef = useRef(new Set<string>());
  const failedRetryRemovedAttachmentIdsRef = useRef<string[]>([]);
  const editingDraftRef = useRef<{ content: string; attachments: ChatAttachment[] } | null>(null);
  const discardedEditAttachmentIdsRef = useRef<string[]>([]);
  const attachmentContextRef = useRef<{ chatId: string | null; editingMessageId: string | null }>({ chatId: null, editingMessageId: null });
  const removedAttachmentIdsRef = useRef<string[]>([]);
  const inlineEditInputRef = useRef<HTMLTextAreaElement>(null);
  const imagePreviewTriggerRef = useRef<HTMLButtonElement | null>(null);
  const chatNameInputRef = useRef<HTMLInputElement>(null);
  const speechBufferRef = useRef('');
  const speechQueueRef = useRef<string[]>([]);
  const speechActiveRef = useRef(false);
  const speechGenerationRef = useRef(0);
  const speechAudioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<BrowserRecognition | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const voiceCaptureNodeRef = useRef<AudioWorkletNode | null>(null);
  const voiceClipSegmenterRef = useRef<ReturnType<typeof createVoiceClipSegmenter> | null>(null);
  const submitVoiceClipRef = useRef<((clip: VoiceAudioClip, dictationMessageId?: string) => void) | null>(null);
  const voiceSessionIdRef = useRef<string | null>(null);
  const speechCandidateRef = useRef(false);
  const recordingSegmentRef = useRef(false);
  const micLevelAudioContextRef = useRef<AudioContext | null>(null);
  const micLevelTimerRef = useRef<number | null>(null);
  const realtimeConnectionRef = useRef<RTCPeerConnection | null>(null);
  const realtimeStreamRef = useRef<MediaStream | null>(null);
  const realtimeAudioRef = useRef<HTMLAudioElement>(null);

  const showRequestStatus = useCallback((message: string, clearAfterMs = 0) => {
    if (requestStatusTimerRef.current !== null) window.clearTimeout(requestStatusTimerRef.current);
    setRequestStatus(message);
    requestStatusTimerRef.current = clearAfterMs ? window.setTimeout(() => {
      requestStatusTimerRef.current = null;
      setRequestStatus('');
    }, clearAfterMs) : null;
  }, []);

  useEffect(() => () => { if (requestStatusTimerRef.current !== null) window.clearTimeout(requestStatusTimerRef.current); }, []);
  const shouldKeepListeningRef = useRef(false);
  const midiActiveRef = useRef(midiActive);
  const autoSendTimerRef = useRef<number | null>(null);
  const autoSendEligibleRef = useRef(false);
  const autoSendSubmittingRef = useRef(false);
  const nextVoiceResultIndexRef = useRef(0);
  const orderedVoiceResultsRef = useRef(createOrderedVoiceResults<{ transcript: string | null; correlation: VoiceCorrelation; capturedConfirmation: VoiceConfirmationSnapshot; dictationMessageId?: string }>());
  const activeDictationMessageIdRef = useRef<string | null>(null);
  const browserDictationMessageIdsRef = useRef(new Map<number, string>());
  const browserRecognitionConfirmationRef = useRef<VoiceConfirmationSnapshot | null>(null);
  const pendingChatNavigationRef = useRef<{ command: string; exampleIndex?: number } | null>(null);
  const voiceTranscriptQueueRef = useRef<QueuedChatTurn[]>([]);
  const voiceQueueActiveRef = useRef(false);
  const voiceSendRef = useRef<(text: string, correlation: VoiceCorrelation, id: string) => Promise<void>>(async () => {});
  const queuedTextSendRef = useRef<(text: string, attachments?: ChatAttachment[]) => Promise<void>>(async () => {});
  const requestIdleWaitersRef = useRef<Array<() => void>>([]);
  const practiceEventsRef = useRef<AiPracticeEvent[]>([]);
  const previousInputNotesRef = useRef<number[]>([]);
  const lastVisualKeyRef = useRef('');
  const practiceAttemptRef = useRef(0);
  const lastPracticeReactionRef = useRef('');
  const recentPracticeRef = useRef<RecentAiPractice | null>(null);
  const practiceFeedbackTimersRef = useRef(new Map<string, number>());
  const activeChat = chats.find((chat) => chat.id === activeChatId) ?? chats[0] ?? null;
  const allMessages = activeChat?.messages ?? [];
  const messages = getVisibleChatMessages(allMessages, process.env.NODE_ENV !== 'production' && showVoiceTranscripts);
  const latestVisualKey = messages.flatMap((message) => (message.visuals ?? []).map((_, index) => chatVisualKey(message.id, index))).at(-1);
  const currentPracticeActiveNotes: Record<string, number[]> = {};
  if (latestVisualKey && practiceActiveNotes[latestVisualKey]) currentPracticeActiveNotes[latestVisualKey] = practiceActiveNotes[latestVisualKey];


  const scrolledChatIdRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    const element = messagesScrollRef.current;
    if (scrolledChatIdRef.current !== activeChat?.id) {
      scrolledChatIdRef.current = activeChat?.id ?? null;
      followStreamRef.current = true;
    }
    if (element && followStreamRef.current) element.scrollTop = element.scrollHeight;
  }, [activeChat?.id, activeChat?.messages, queuedVoiceTurns]);

  useEffect(() => {
    if (midiActive) stopActiveAiVisualPlayback();
  }, [midiActive]);

  useEffect(() => {
    const visualEntries = messages.flatMap((message) => (message.visuals ?? []).map((visual, index) => ({ visual, key: chatVisualKey(message.id, index) })));
    const candidates = [...visualEntries].reverse();
    const latestVisualKey = visualEntries.at(-1)?.key ?? '';
    if (latestVisualKey !== lastVisualKeyRef.current) {
      lastVisualKeyRef.current = latestVisualKey;
      practiceEventsRef.current = [];
      previousInputNotesRef.current = [...inputNotes];
      return;
    }
    const previousNotes = previousInputNotesRef.current;
    const currentNotes = [...new Set(inputNotes)].sort((a, b) => a - b);
    previousInputNotesRef.current = currentNotes;
    const scheduleFeedbackClear = (key: string, reactionKey: string) => {
      const existingTimer = practiceFeedbackTimersRef.current.get(key);
      if (existingTimer) window.clearTimeout(existingTimer);
      const timer = window.setTimeout(() => {
        setPracticeFeedbacks((current) => {
          if (current[key]?.token !== reactionKey) return current;
          const next = { ...current };
          delete next[key];
          return next;
        });
        practiceFeedbackTimersRef.current.delete(key);
      }, 2200);
      practiceFeedbackTimersRef.current.set(key, timer);
    };
    const handleReleasedNotes = () => {
      if (!previousNotes.length) return;
      practiceAttemptRef.current += 1;
      const chordMatch = chooseAiPracticeMatch(candidates
        .filter(({ visual }) => visual.type === 'chord')
        .map(({ visual, key }) => ({ visual, key, result: evaluateAiPractice(visual, previousNotes, []) })));
      const latestVisual = candidates[0];
      const match = chordMatch ?? (latestVisual?.visual.type === 'chord' ? { visual: latestVisual.visual, key: latestVisual.key, result: evaluateAiPractice(latestVisual.visual, previousNotes, []) } : undefined);
      if (!match) return;
      const reactionKey = `${practiceAttemptRef.current}:${match.key}:${match.result.status}:${match.result.progress}`;
      if (lastPracticeReactionRef.current === reactionKey) return;
      lastPracticeReactionRef.current = reactionKey;
      const feedback = match.result.status === 'none'
        ? { kind: 'near' as const, text: describeAiPracticeMiss(match.visual), token: reactionKey }
        : { kind: match.result.status === 'exact' ? 'success' as const : 'near' as const, text: describeAiPracticeFeedback(match.visual, match.result), token: reactionKey };
      setPracticeFeedbacks((current) => ({ ...current, [match.key]: feedback }));
      if (match.result.status === 'exact') scheduleFeedbackClear(match.key, reactionKey);
      if (match.result.status !== 'none') recentPracticeRef.current = { ...match.result, visualKey: match.key, time: Date.now() };
    };
    if (!currentNotes.length) { handleReleasedNotes(); return; }
    const handlePressedNotes = () => {
      const newlyPressed = currentNotes.filter((note) => !previousNotes.includes(note));
      if (!newlyPressed.length) return;
      const time = performance.now();
      practiceEventsRef.current = appendAiPracticeEvents(practiceEventsRef.current, previousNotes, currentNotes, time);
      let match = chooseAiPracticeMatch(candidates.map(({ visual, key }) => ({ visual, key, result: evaluateAiPractice(visual, currentNotes, practiceEventsRef.current) })));
      if (!match && practiceEventsRef.current.length > newlyPressed.length) {
        practiceEventsRef.current = newlyPressed.map((pitch) => ({ pitch, time }));
        match = chooseAiPracticeMatch(candidates.map(({ visual, key }) => ({ visual, key, result: evaluateAiPractice(visual, currentNotes, practiceEventsRef.current) })));
      }
      const latestVisual = candidates[0];
      if (!match && !latestVisual) return;
      if (match) {
        setPracticeActiveNotes({ [match.key]: activeAiPracticeNotes(match.visual, currentNotes, practiceEventsRef.current) });
        if (match.visual.type === 'chord') return;
      }
      if (!match) setPracticeActiveNotes({ [latestVisual!.key]: [] });
      const updateFeedback = () => {
        const reactionKey = match
          ? `${practiceAttemptRef.current}:${match.key}:${match.result.status}:${match.result.progress}`
          : `${practiceAttemptRef.current}:${latestVisual!.key}:miss:${newlyPressed.join(',')}`;
        if (lastPracticeReactionRef.current === reactionKey) return;
        lastPracticeReactionRef.current = reactionKey;
        const feedback = match
          ? { kind: match.result.status === 'exact' ? 'success' : match.result.status === 'near' ? 'near' : 'progress', text: describeAiPracticeFeedback(match.visual, match.result), token: reactionKey } as const
          : { kind: 'near' as const, text: describeAiPracticeMiss(latestVisual!.visual), token: reactionKey };
        setPracticeFeedbacks((current) => ({ ...current, [match?.key ?? latestVisual!.key]: feedback }));
        if (match?.result.status === 'exact') scheduleFeedbackClear(match.key, reactionKey);
        if (match) recentPracticeRef.current = { ...match.result, visualKey: match.key, time: Date.now() };
      };
      updateFeedback();
    };
    handlePressedNotes();
  }, [inputNotes, messages]);

  useEffect(() => () => {
    practiceFeedbackTimersRef.current.forEach((timer) => window.clearTimeout(timer));
  }, []);

  const openImagePreview = useCallback<AttachmentPreviewHandler>((attachments, index, button) => {
    imagePreviewTriggerRef.current = button;
    setImagePreview({ attachments, index });
  }, []);
  const closeImagePreview = () => {
    setImagePreview(null);
    window.requestAnimationFrame(() => imagePreviewTriggerRef.current?.focus());
  };
  useEffect(() => {
    activeAttachmentPreviewHandler = openImagePreview;
    return () => { if (activeAttachmentPreviewHandler === openImagePreview) activeAttachmentPreviewHandler = undefined; };
  }, [openImagePreview]);

  useEffect(() => {
    attachmentContextRef.current = { chatId: activeChat?.id ?? null, editingMessageId };
  }, [activeChat?.id, editingMessageId]);

  const discardDraftAttachments = useCallback((ids: string[]) => {
    void deleteChatAttachments(getUnreferencedAttachmentIds(ids, chats));
  }, [chats]);

  const resetTransientChatState = useCallback((chatId: string | null) => {
    chatRequestGenerationRef.current += 1;
    const queuedAttachmentIds = voiceTranscriptQueueRef.current.flatMap(({ attachments }) => attachments?.map(({ id }) => id) ?? []);
    voiceTranscriptQueueRef.current = [];
    activeDictationMessageIdRef.current = null;
    browserDictationMessageIdsRef.current.clear();
    setQueuedVoiceTurns([]);
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
    busyRef.current = false;
    setPendingAction(null);
    pendingActionRef.current = null;
    onConfirmationPendingChange?.(false);
    setPendingActionContext({});
    showRequestStatus('');
    discardDraftAttachments([
      ...draftAttachmentIdsRef.current,
      ...draftNewAttachmentIdsRef.current,
      ...queuedAttachmentIds,
      ...(editingDraftRef.current?.attachments.map(({ id }) => id) ?? []),
    ]);
    draftAttachmentIdsRef.current.clear();
    draftNewAttachmentIdsRef.current.clear();
    draftAttachmentsRef.current = [];
    setDraftAttachments([]);
    setDraft('');
    editingDraftRef.current = null;
    setEditingMessageId(null);
    voiceDraftDuringEditRef.current = '';
    failedUserIdRef.current = null;
    failedAttachmentIdsRef.current.clear();
    failedRetryRemovedAttachmentIdsRef.current = [];
    discardDraftAttachments([...removedAttachmentIdsRef.current, ...discardedEditAttachmentIdsRef.current]);
    attachmentContextRef.current = { chatId, editingMessageId: null };
    const clearedEditAttachmentState = resetEditAttachmentState({ original: editOriginalAttachmentIdsRef.current, removed: removedAttachmentIdsRef.current, discarded: discardedEditAttachmentIdsRef.current });
    editOriginalAttachmentIdsRef.current = clearedEditAttachmentState.original;
    removedAttachmentIdsRef.current = clearedEditAttachmentState.removed;
    discardedEditAttachmentIdsRef.current = clearedEditAttachmentState.discarded;
    setAttachmentError(null);
    setError(null);
    resumeIdleWaiters(false, false, requestIdleWaitersRef.current);
  }, [discardDraftAttachments, onConfirmationPendingChange, showRequestStatus]);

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
    if (!shouldSpeakAiResponse(aiVoiceEnabled, delta || (flush ? speechBufferRef.current : ''))) return;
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
    const chatId = activeChat.id;
    setChats((current) => updateChatMessages(current, chatId, typeof updater === 'function' ? updater : () => updater));
  };

  useEffect(() => {
    if (persistenceMode === 'account' || storageHydrated) return;
    let active = true;
    const hydrationTimer = window.setTimeout(() => { void (async () => {
      const browserStored = await readBrowserData().catch(() => null);
      if (!active) return;
      const legacy = readStoredChats();
      const stored = { chats: browserStored?.chats.length ? browserStored.chats as ChatConversation[] : legacy.chats, activeChatId: legacy.activeChatId, paneWidth: legacy.paneWidth };
      const hydratedChats = migrateLegacyBrowserChats(stored.chats.length ? stored.chats : [createEmptyChatPlaceholder()]);
      setChats(hydratedChats);
      setActiveChatId(stored.activeChatId ?? hydratedChats[0]?.id ?? null);
      const storedPaneWidth = resizeChatPane(window.innerWidth, leftBoundary, readStoredPaneWidth(stored.paneWidth));
      setPaneWidth(storedPaneWidth);
      onPaneWidthChange?.(storedPaneWidth);
      setStorageHydrated(true);
      logAppEvent('ai.chat.hydrated', { chatCount: stored.chats.length, messageCount: stored.chats.reduce((count, chat) => count + chat.messages.length, 0) });
    })(); }, 0);
    return () => { active = false; window.clearTimeout(hydrationTimer); };
  }, [leftBoundary, onPaneWidthChange, persistenceMode, storageHydrated]);

  useEffect(() => {
    const loadAccountChats = (event: Event) => {
      const chats = (event as CustomEvent<unknown[]>).detail;
      if (!Array.isArray(chats)) return;
      const hydratedChats = chats.length ? chats as ChatConversation[] : [createEmptyChatPlaceholder()];
      setChats(hydratedChats);
      setActiveChatId(hydratedChats[0]?.id ?? null);
      setStorageHydrated(true);
    };
    window.addEventListener('breezypiano-account-chat-load', loadAccountChats);
    return () => window.removeEventListener('breezypiano-account-chat-load', loadAccountChats);
  }, []);

  useEffect(() => {
    const reloadAccountChats = () => {
      const stored = readStoredChats();
      if (!stored.chats.length) return;
      setChats(stored.chats);
      const nextActiveChatId = stored.activeChatId ?? stored.chats[0]?.id ?? null;
      setActiveChatId(nextActiveChatId);
      resetTransientChatState(nextActiveChatId);
      const nextPaneWidth = resizeChatPane(window.innerWidth, leftBoundary, stored.paneWidth);
      setPaneWidth(nextPaneWidth);
      onPaneWidthChange?.(nextPaneWidth);
      setStorageHydrated(true);
    };
    window.addEventListener('breezypiano-account-chat-change', reloadAccountChats);
    return () => window.removeEventListener('breezypiano-account-chat-change', reloadAccountChats);
  }, [leftBoundary, onPaneWidthChange, resetTransientChatState]);

  useEffect(() => {
    const constrainPaneWidth = () => {
      setPaneWidth((current) => {
        const next = resizeChatPane(window.innerWidth, leftBoundary, current);
        if (next !== current) {
          persistPaneWidth(next);
          onPaneWidthChange?.(next);
        }
        return next;
      });
    };
    window.addEventListener('resize', constrainPaneWidth);
    constrainPaneWidth();
    return () => window.removeEventListener('resize', constrainPaneWidth);
  }, [leftBoundary, onPaneWidthChange]);

  useEffect(() => {
    if (!storageHydrated) return;
    const savedChats = persistableChats(chats);
    if (persistenceMode === 'account') {
      if (!accountReady) return;
      void getSupabase()?.auth.getUser().then(({ data: result }) => {
        const client = getSupabase();
        if (client && result.user) void enqueueAccountChatSave(client, result.user.id, savedChats).then(() => {
          setChatSaveFailed(false);
          void writeBrowserChats([]);
        }).catch((error: unknown) => {
          setChatSaveFailed(true);
          void writeBrowserChats(savedChats);
          if (error instanceof AccountSnapshotConflictError) reportAccountChatConflict(result.user.id, savedChats);
          else reportAppError(error, { feature: 'persistence', operation: 'save', stage: 'chat-save' });
          logAppEvent('ai.chat.persistence_failed', {}, 'warn');
        });
      });
    } else {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify({ chats: savedChats, activeChatId: savedChats.some((chat) => chat.id === activeChat?.id) ? activeChat?.id : null, paneWidth }));
        void writeBrowserChats(savedChats).catch(() => logAppEvent('ai.chat.persistence_failed', {}, 'warn'));
        logAppEvent('ai.chat.persisted', { chatCount: savedChats.length, messageCount: savedChats.reduce((count, chat) => count + chat.messages.length, 0) });
      } catch { logAppEvent('ai.chat.persistence_failed', {}, 'warn'); }
    }
    window.dispatchEvent(new Event('breezypiano-account-chat-updated'));
  }, [accountReady, activeChat?.id, activeChatId, chats, paneWidth, persistenceMode, storageHydrated]);

  useEffect(() => {
    if (!pendingChatRenameId) return;
    window.setTimeout(() => {
      chatNameInputRef.current?.focus();
      chatNameInputRef.current?.select();
    }, 0);
  }, [pendingChatRenameId]);

  const newChat = () => {
    const chat = { id: crypto.randomUUID(), name: 'New AI chat', messages: [], createdAt: currentTime(), updatedAt: currentTime(), ephemeral: false } satisfies ChatConversation;
    setChats((current) => [...current, chat]);
    setActiveChatId(chat.id);
    setSwitcherOpen(false);
    resetTransientChatState(chat.id);
    logAppEvent('ai.chat.reset');
  };

  const cancelEdit = () => {
    void deleteChatAttachments([...draftNewAttachmentIdsRef.current]);
    editOriginalAttachmentIdsRef.current = [];
    draftNewAttachmentIdsRef.current.clear();
    removedAttachmentIdsRef.current = [];
    setEditingMessageId(null);
    attachmentContextRef.current = { chatId: activeChat?.id ?? null, editingMessageId: null };
    const pendingComposer = editingDraftRef.current;
    editingDraftRef.current = null;
    draftAttachmentsRef.current = pendingComposer?.attachments ?? [];
    draftAttachmentIdsRef.current = new Set(pendingComposer?.attachments.map(({ id }) => id) ?? []);
    setDraft(draftAfterMessageEdit(pendingComposer?.content ?? '', voiceDraftDuringEditRef.current));
    voiceDraftDuringEditRef.current = '';
    setDraftAttachments(draftAttachmentsRef.current);
    logAppEvent('ai.message.edit_cancelled');
  };

  useEffect(() => {
    if (!resizing) return undefined;
    const move = (event: PointerEvent) => {
      const start = resizeRef.current;
      if (!start) return;
      const nextWidth = resizeChatPane(window.innerWidth, leftBoundary, start.startWidth + start.startX - event.clientX);
      setPaneWidth(nextWidth);
      persistPaneWidth(nextWidth);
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

  const addAttachmentFiles = async (files: File[]) => {
    setAttachmentError(null);
    const next: ChatAttachment[] = [];
    const origin = attachmentContextRef.current;
    const addFile = async (file: File) => {
      if (!canAcceptAttachment(draftAttachmentsRef.current.length, pendingAttachmentUploadsRef.current)) {
        setAttachmentError('You can attach up to four images per message.');
        return;
      }
      const result = validateImageAttachment(file);
      if (!result.ok) { setAttachmentError(result.error); return; }
      pendingAttachmentUploadsRef.current += 1;
      setPendingAttachmentUploads((current) => current + 1);
      try {
        await storeChatAttachment(result.attachment, file);
        if (!isAttachmentUploadCurrent(origin, attachmentContextRef.current)) {
          await deleteChatAttachments([result.attachment.id]);
          return;
        }
        if (origin.editingMessageId) draftNewAttachmentIdsRef.current.add(result.attachment.id);
        else draftAttachmentIdsRef.current.add(result.attachment.id);
        next.push(result.attachment);
      } catch {
        setAttachmentError('The image could not be saved. Please try again.');
      } finally {
        pendingAttachmentUploadsRef.current -= 1;
        setPendingAttachmentUploads((current) => current - 1);
      }
    };
    for (const file of files) await addFile(file);
    if (shouldCommitAttachmentBatch(origin, attachmentContextRef.current, next)) {
      draftAttachmentsRef.current = [...draftAttachmentsRef.current, ...next];
      setDraftAttachments(draftAttachmentsRef.current);
    } else if (next.length) {
      for (const { id } of next) {
        draftAttachmentIdsRef.current.delete(id);
        draftNewAttachmentIdsRef.current.delete(id);
      }
      await deleteChatAttachments(next.map(({ id }) => id));
    }
  };

  const removeDraftAttachment = (id: string) => {
    draftAttachmentsRef.current = draftAttachmentsRef.current.filter((attachment) => attachment.id !== id);
    setDraftAttachments(draftAttachmentsRef.current);
    const failedTurnReferencesAttachment = failedAttachmentIdsRef.current.delete(id);
    if (failedTurnReferencesAttachment) {
      draftNewAttachmentIdsRef.current.delete(id);
      draftAttachmentIdsRef.current.delete(id);
      if (!failedRetryRemovedAttachmentIdsRef.current.includes(id)) failedRetryRemovedAttachmentIdsRef.current.push(id);
    } else if (draftNewAttachmentIdsRef.current.delete(id)) void deleteChatAttachments([id]);
    else if (draftAttachmentIdsRef.current.delete(id)) {
      void deleteChatAttachments([id]);
    }
    else if (editOriginalAttachmentIdsRef.current.includes(id) && !removedAttachmentIdsRef.current.includes(id)) removedAttachmentIdsRef.current.push(id);
  };

  const captureVoiceConfirmation = (): VoiceConfirmationSnapshot => ({ action: pendingActionRef.current, externalToken: voiceConfirmationTokenRef.current });

  function removeQueuedVoiceTurn(id: string, source: 'button' | 'voice', selector?: 'latest' | 'next') {
    const index = voiceTranscriptQueueRef.current.findIndex((turn) => turn.id === id);
    if (index < 0) return false;
    const [removed] = voiceTranscriptQueueRef.current.splice(index, 1);
    setQueuedVoiceTurns([...voiceTranscriptQueueRef.current]);
    if (removed.attachments?.length) void deleteChatAttachments(removed.attachments.map(({ id: attachmentId }) => attachmentId));
    if (removed.voiceRouting) logAppEvent('ai.voice.queue.message_removed', { ...removed.correlation, source, selector, remainingCount: voiceTranscriptQueueRef.current.length });
    else logAppEvent('ai.request.queued_message_removed', { source, remainingCount: voiceTranscriptQueueRef.current.length });
    showRequestStatus('Cancelled queued message.', 3000);
    void processVoiceTranscriptQueue();
    return true;
  }

  function startDictatingTurn(correlation: VoiceCorrelation) {
    const id = crypto.randomUUID();
    const turn: QueuedChatTurn = { id, transcript: '', generation: chatRequestGenerationRef.current, voiceRouting: true, status: 'dictating', correlation };
    voiceTranscriptQueueRef.current.push(turn);
    setQueuedVoiceTurns([...voiceTranscriptQueueRef.current]);
    return id;
  }

  function removeDictatingTurn(id?: string) {
    if (!id) return;
    const index = voiceTranscriptQueueRef.current.findIndex((turn) => turn.id === id);
    if (index < 0) return;
    voiceTranscriptQueueRef.current.splice(index, 1);
    setQueuedVoiceTurns([...voiceTranscriptQueueRef.current]);
    void processVoiceTranscriptQueue();
  }

  function showConsumedDictation(id: string | undefined, transcript: string) {
    if (!id) return;
    removeDictatingTurn(id);
    setMessages((current) => current.some((message) => message.id === id)
      ? current
      : [...current, { ...createVoiceTranscript(transcript, id), showInChat: true, excludedFromContext: true }]);
  }

  function appendTranscript(transcript: string, correlation: VoiceCorrelation, capturedConfirmation?: VoiceConfirmationSnapshot, dictationMessageId?: string) {
    if (!transcript) {
      removeDictatingTurn(dictationMessageId);
      return;
    }
    if (dictationMessageId) {
      if (!voiceTranscriptQueueRef.current.some((turn) => turn.id === dictationMessageId)) return;
      voiceTranscriptQueueRef.current = completeVoiceDictation(voiceTranscriptQueueRef.current, dictationMessageId, transcript).map((turn) => turn.id === dictationMessageId ? { ...turn, correlation } : turn);
      setQueuedVoiceTurns([...voiceTranscriptQueueRef.current]);
    }
    logAppEvent('ai.transcription.completed', { ...correlation, transcriptLength: transcript.length });
    logLocalAppEvent('ai.transcription.result_trace', { ...correlation, transcript });
    const confirmationIsCurrent = !capturedConfirmation || isVoiceConfirmationCurrent(capturedConfirmation.action, pendingActionRef.current, capturedConfirmation.externalToken, voiceConfirmationTokenRef.current);
    const queueCommand = resolveQueuedVoiceCommand(transcript);
    if (queueCommand) {
      const queued = queuedTurnTarget(voiceTranscriptQueueRef.current, queueCommand, dictationMessageId);
      if (queued) removeQueuedVoiceTurn(queued.id, 'voice', queueCommand);
      else showRequestStatus('No queued voice message to cancel.', 3000);
      showConsumedDictation(dictationMessageId, transcript);
      return;
    }
    if (confirmationIsCurrent && !pendingActionRef.current && voiceConfirmationRef.current?.(transcript)) { showConsumedDictation(dictationMessageId, transcript); return; }
    if (confirmationIsCurrent && handleSongDeletionVoiceConfirmation(pendingActionRef.current?.type, transcript, pendingConfirmationCallbacksRef.current.accept, pendingConfirmationCallbacksRef.current.cancel)) { showConsumedDictation(dictationMessageId, transcript); return; }
    const handleComposerCommand = () => {
      const composerCommand = confirmationIsCurrent && !pendingActionRef.current ? resolveComposerVoiceCommand(transcript) : null;
      if (composerCommand === 'stop') {
        if (busyRef.current && abortRef.current) {
          logAppEvent('ai.request.voice_control', { command: 'stop' });
          abortRef.current.abort();
        }
        showConsumedDictation(dictationMessageId, transcript);
        return true;
      }
      if (composerCommand === 'send') {
        const currentDraft = draftInputRef.current?.value ?? draft;
        if (currentDraft.trim()) {
          logAppEvent('ai.request.voice_control', { command: 'send', messageLength: currentDraft.trim().length });
          void send(currentDraft, false, undefined, undefined, false, true);
        } else showRequestStatus('There is no message to send.', 3000);
        showConsumedDictation(dictationMessageId, transcript);
        return true;
      }
      return false;
    };
    if (handleComposerCommand()) return;
    if (!dictationMessageId) voiceTranscriptQueueRef.current.push({ id: crypto.randomUUID(), transcript, generation: chatRequestGenerationRef.current, correlation, voiceRouting: true });
    setQueuedVoiceTurns([...voiceTranscriptQueueRef.current]);
    logAppEvent('ai.voice.turn.queued', correlation);
    void processVoiceTranscriptQueue();
  }

  function completeVoiceTranscript(index: number, transcript: string | null, correlation: VoiceCorrelation, capturedConfirmation: VoiceConfirmationSnapshot, dictationMessageId?: string) {
    logAppEvent('ai.transcription.result.ready', { ...correlation, resultIndex: index, decision: transcript === null ? 'discarded' : transcript ? 'accepted' : 'empty' });
    for (const readyTranscript of orderedVoiceResultsRef.current.complete(index, { transcript, correlation, capturedConfirmation, dictationMessageId })) {
      if (readyTranscript.transcript) appendTranscript(readyTranscript.transcript, readyTranscript.correlation, readyTranscript.capturedConfirmation, readyTranscript.dictationMessageId);
      else removeDictatingTurn(readyTranscript.dictationMessageId);
    }
  }

  function resumeQueuedVoiceTurns() {
    resumeIdleWaiters(busyRef.current, Boolean(pendingActionRef.current), requestIdleWaitersRef.current);
  }

  async function processVoiceTranscriptQueue() {
    if (voiceQueueActiveRef.current) return;
    voiceQueueActiveRef.current = true;
    const processTurn = async (queued: QueuedChatTurn) => {
      if (queued.voiceRouting) logAppEvent('ai.voice.turn.waiting', { ...queued.correlation, reason: pendingActionRef.current ? 'confirmation' : busyRef.current ? 'request' : 'idle' });
      await waitForRequestIdle(() => isVoiceTurnBlocked(busyRef.current, Boolean(pendingActionRef.current), !queued.voiceRouting && shouldKeepListeningRef.current), (resume) => requestIdleWaitersRef.current.push(resume));
      if (queued.voiceRouting) logAppEvent('ai.voice.turn.resumed', { ...queued.correlation, decision: isVoiceTurnCurrent(queued.generation, chatRequestGenerationRef.current) ? 'accepted' : 'discarded' });
      const index = voiceTranscriptQueueRef.current.findIndex((turn) => turn.id === queued.id);
      if (index < 0) return;
      voiceTranscriptQueueRef.current.splice(index, 1);
      setQueuedVoiceTurns([...voiceTranscriptQueueRef.current]);
      if (!isVoiceTurnCurrent(queued.generation, chatRequestGenerationRef.current)) return;
      if (!queued.routeAsChat && queued.voiceRouting && queued.correlation) await voiceSendRef.current(queued.transcript, queued.correlation, queued.id);
      else await queuedTextSendRef.current(queued.transcript, queued.attachments);
    };
    try {
      while (voiceTranscriptQueueRef.current.length) {
        const queued = voiceTranscriptQueueRef.current[0];
        if (!queued) break;
        if (!isVoiceTurnReady(queued.status)) break;
        await processTurn(queued);
      }
    } finally {
      voiceQueueActiveRef.current = false;
      if (voiceTranscriptQueueRef.current.length && isVoiceTurnReady(voiceTranscriptQueueRef.current[0]?.status)) void processVoiceTranscriptQueue();
    }
  }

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

  const startMicLevelMonitor = async (stream: MediaStream) => {
    const AudioContextConstructor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) return false;
    const audioContext = new AudioContextConstructor();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 1024;
    audioContext.createMediaStreamSource(stream).connect(analyser);
    micLevelAudioContextRef.current = audioContext;
    await audioContext.resume();
    const samples = new Float32Array(analyser.fftSize);
    const update = () => {
      if (!shouldKeepListeningRef.current || micLevelAudioContextRef.current !== audioContext) return;
      analyser.getFloatTimeDomainData(samples);
      setMicInputLevel(getMicInputLevel(samples));
      micLevelTimerRef.current = window.setTimeout(update, 50);
    };
    update();
    return true;
  };

  const stopMicLevelMonitor = () => {
    if (micLevelTimerRef.current !== null) window.clearTimeout(micLevelTimerRef.current);
    micLevelTimerRef.current = null;
    void micLevelAudioContextRef.current?.close();
    micLevelAudioContextRef.current = null;
    setMicInputLevel(0);
  };

  const stopTranscription = (reason: 'user' | 'setup_failure' | 'capture_failure' | 'unmount' = 'user') => {
    const wasListening = shouldKeepListeningRef.current;
    const voiceSessionId = voiceSessionIdRef.current;
    if (reason !== 'user') browserDictationMessageIdsRef.current.forEach((id) => removeDictatingTurn(id));
    removeDictatingTurn(activeDictationMessageIdRef.current ?? undefined);
    activeDictationMessageIdRef.current = null;
    if (reason !== 'user') browserDictationMessageIdsRef.current.clear();
    autoSendEligibleRef.current = false;
    clearAutoSendTimer();
    shouldKeepListeningRef.current = false;
    if (voiceCaptureNodeRef.current) {
      voiceCaptureNodeRef.current.port.onmessage = null;
      voiceCaptureNodeRef.current.port.close();
      voiceCaptureNodeRef.current.disconnect();
    }
    voiceCaptureNodeRef.current = null;
    voiceClipSegmenterRef.current = null;
    submitVoiceClipRef.current = null;
    stopMicLevelMonitor();
    recognitionRef.current?.stop?.();
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    void audioContextRef.current?.close();
    audioContextRef.current = null;
    recognitionRef.current = null;
    mediaStreamRef.current = null;
    setListening(false);
    resumeQueuedVoiceTurns();
    setSpeechCandidate(false);
    setRecordingSegment(false);
    if (voiceSessionId && speechCandidateRef.current) logAppEvent('ai.transcription.capture_state', { voiceSessionId, state: 'listening' });
    if (voiceSessionId && recordingSegmentRef.current) logAppEvent('ai.transcription.capture_state', { voiceSessionId, state: 'not_recording' });
    if (wasListening) logAppEvent('ai.transcription.stopped', { voiceSessionId, reason });
    voiceSessionIdRef.current = null;
    speechCandidateRef.current = false;
    recordingSegmentRef.current = false;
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
    const voiceSessionId = crypto.randomUUID();
    voiceSessionIdRef.current = voiceSessionId;
    activeDictationMessageIdRef.current = null;
    speechCandidateRef.current = false;
    recordingSegmentRef.current = false;
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Audio recording is not supported in this browser.');
    const AudioContextConstructor = window.AudioContext ?? (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextConstructor) throw new Error('Local voice activity detection is not supported in this browser.');
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaStreamRef.current = stream;
    const audioContext = new AudioContextConstructor();
    audioContextRef.current = audioContext;
    await audioContext.resume();
    if (!audioContext.audioWorklet) throw new Error('Speech recording is not supported in this browser.');
    await audioContext.audioWorklet.addModule('/voice-capture-processor.js');
    const captureNode = new AudioWorkletNode(audioContext, 'voice-capture-processor', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      channelCount: 1,
      channelCountMode: 'explicit',
      outputChannelCount: [1],
    });
    const silenceGain = audioContext.createGain();
    silenceGain.gain.value = 0;
    audioContext.createMediaStreamSource(stream).connect(captureNode);
    captureNode.connect(silenceGain).connect(audioContext.destination);
    voiceCaptureNodeRef.current = captureNode;
    captureNode.onprocessorerror = () => {
      logAppEvent('ai.transcription.failed', { voiceSessionId, provider: 'openai', stage: 'capture_processor', errorName: 'AudioWorkletError' }, 'warn');
      stopTranscription('capture_failure');
      setError(transcriptionRetryMessage);
    };
    const voiceActivityDetector = createVoiceActivityDetector(audioContext.sampleRate);
    const segmenter = createVoiceClipSegmenter(audioContext.sampleRate);
    voiceClipSegmenterRef.current = segmenter;
    let lastLevelUpdateAt = 0;

    const submitClip = (clip: VoiceAudioClip, dictationMessageId?: string) => {
      const chatGeneration = chatRequestGenerationRef.current;
      const capturedConfirmation = captureVoiceConfirmation();
      const resultIndex = nextVoiceResultIndexRef.current++;
      const wav = encodeMonoPcmWav(clip.samples, audioContext.sampleRate);
      const durationMs = Math.round(clip.samples.length / audioContext.sampleRate * 1_000);
      const audio = new File([wav], 'dictation.wav', { type: wav.type });
      const clipId = crypto.randomUUID();
      const correlation = { voiceSessionId, clipId };
      setPendingTranscriptions((count) => count + 1);
      logAppEvent('ai.transcription.clip.ready', { ...correlation, resultIndex, durationMs, audioBytes: audio.size, endReason: clip.reason });
      logLocalAppEvent('ai.transcription.clip_trace', { ...correlation, durationMs, audioBytes: audio.size, sampleRate: audioContext.sampleRate, endReason: clip.reason });
      const archiveClip = (metadata: { capturedAt: string; durationMs: number; sampleRate: number; endReason: string; outcome: 'transcribed' | 'failed'; status: number | null; failureStage: string | null; transcript: string }) => {
        if (!getVoiceClipCapture()) return;
        const form = new FormData();
        form.set('clipId', clipId);
        form.set('audio', audio);
        form.set('metadata', JSON.stringify(metadata));
        logAppEvent('ai.transcription.clip_archive.started', { clipId, durationMs, outcome: metadata.outcome });
        void fetch('/api/debug-logs/voice-clips', { method: 'POST', body: form }).then((response) => {
          if (!response.ok) throw new Error('Local clip archive rejected the clip.');
          logAppEvent('ai.transcription.clip_archive.completed', { clipId, outcome: metadata.outcome });
        }).catch((error: unknown) => {
          logAppEvent('ai.transcription.clip_archive.failed', { clipId, errorName: error instanceof Error ? error.name : 'unknown' }, 'warn');
        });
      };
      void (async () => {
        let failureStage = 'prepare_upload';
        let responseStatus: number | undefined;
        let audioBytes: number | undefined;
        let audioType: string | undefined;
        let responseError: string | undefined;
        const uploadStartedAt = performance.now();
        try {
          audioBytes = audio.size;
          audioType = audio.type;
          const form = new FormData();
          form.set('apiKey', apiKey);
          form.set('file', audio);
          form.set('clipId', clipId);
          const language = isSupportedTranscriptionLanguage(navigator.language);
          if (language) form.set('language', language);
          failureStage = 'request';
          logAppEvent('ai.transcription.upload.started', correlation);
          const response = await fetch('/api/ai/transcribe', { method: 'POST', headers: await authHeaders(), body: form });
          responseStatus = response.status;
          const payload = await response.json() as { error?: string; text?: string };
          if (!response.ok) {
            responseError = payload.error || 'Transcription request failed.';
            throw new Error(responseError);
          }
          const transcript = payload.text?.trim() ?? '';
          logAppEvent('ai.transcription.upload.completed', { ...correlation, status: responseStatus, uploadDurationMs: Math.round(performance.now() - uploadStartedAt), transcriptLength: transcript.length });
          archiveClip({ capturedAt: new Date().toISOString(), durationMs, sampleRate: audioContext.sampleRate, endReason: clip.reason, outcome: 'transcribed', status: responseStatus ?? 200, failureStage: null, transcript });
          completeVoiceTranscript(resultIndex, voiceTranscriptForGeneration(chatGeneration, chatRequestGenerationRef.current, transcript), correlation, capturedConfirmation, dictationMessageId);
        } catch (error) {
          logAppEvent('ai.transcription.upload.failed', { ...correlation, status: responseStatus, uploadDurationMs: Math.round(performance.now() - uploadStartedAt), stage: failureStage, errorName: error instanceof Error ? error.name : 'unknown' }, 'warn');
          completeVoiceTranscript(resultIndex, null, correlation, capturedConfirmation, dictationMessageId);
          if (responseStatus !== 422 || responseError !== 'No speech was detected. Please try again.') {
            setError(isActionableTranscriptionFailure(responseStatus, responseError) ?? transcriptionRetryMessage);
            setOpen(true);
          }
          archiveClip({ capturedAt: new Date().toISOString(), durationMs, sampleRate: audioContext.sampleRate, endReason: clip.reason, outcome: 'failed', status: responseStatus ?? null, failureStage, transcript: '' });
          const context = transcriptionFailureLogContext({ stage: failureStage, status: responseStatus, audioBytes, audioType, durationMs, errorName: error instanceof Error ? error.name : 'unknown', responseError });
          logAppEvent('ai.transcription.failed', { ...correlation, ...context.standard }, 'warn');
          logLocalAppEvent('ai.transcription.failure_trace', context.local, 'warn');
        } finally {
          setPendingTranscriptions((count) => Math.max(0, count - 1));
        }
      })();
    };
    submitVoiceClipRef.current = submitClip;
    shouldKeepListeningRef.current = true;
    setListening(true);
    logAppEvent('ai.transcription.started', { voiceSessionId, provider: 'openai', capture: 'local_pcm' });
    const submitClips = (clips: ReturnType<typeof segmenter.push>) => {
    for (const clip of clips) {
      const dictationMessageId = activeDictationMessageIdRef.current ?? startDictatingTurn({ voiceSessionId });
      submitClip(clip, dictationMessageId);
      if (clip.reason === 'max_duration' && segmenter.isRecording) activeDictationMessageIdRef.current = startDictatingTurn({ voiceSessionId });
      else if (!segmenter.isRecording) activeDictationMessageIdRef.current = null;
    }
    };
    captureNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
      if (!shouldKeepListeningRef.current || voiceCaptureNodeRef.current !== captureNode) return;
      const samples = event.data instanceof Float32Array ? event.data : new Float32Array(event.data as unknown as ArrayBuffer);
      const now = performance.now();
      if (now - lastLevelUpdateAt >= 50) {
        setMicInputLevel(getMicInputLevel(samples));
        lastLevelUpdateAt = now;
      }
      const speechDetected = canCaptureVoice(midiActiveRef.current, voiceActivityDetector.isSpeech(samples));
      const candidate = voiceActivityDetector.speechCandidate;
      if (candidate !== speechCandidateRef.current) {
        speechCandidateRef.current = candidate;
        logAppEvent('ai.transcription.capture_state', { voiceSessionId, state: candidate ? 'speech_candidate' : 'listening' });
      }
      if (candidate && !activeDictationMessageIdRef.current) activeDictationMessageIdRef.current = startDictatingTurn({ voiceSessionId });
      setSpeechCandidate(candidate);
      const clips = segmenter.push(samples, voiceActivityDetector.speechCandidate, speechDetected);
      const recording = segmenter.isRecording;
      if (recording !== recordingSegmentRef.current) {
        recordingSegmentRef.current = recording;
        logAppEvent('ai.transcription.capture_state', { voiceSessionId, state: recording ? 'recording' : 'not_recording' });
      }
      setRecordingSegment(recording);
      submitClips(clips);
      if (!candidate && !recording && !clips.length && activeDictationMessageIdRef.current) {
        removeDictatingTurn(activeDictationMessageIdRef.current);
        activeDictationMessageIdRef.current = null;
      }
    };
  };

  const transcribe = () => {
    if (listening) {
      const finalClip = voiceClipSegmenterRef.current?.finish();
      const dictationMessageId = activeDictationMessageIdRef.current ?? undefined;
      if (finalClip) submitVoiceClipRef.current?.(finalClip, dictationMessageId);
      else removeDictatingTurn(dictationMessageId);
      activeDictationMessageIdRef.current = null;
      stopTranscription();
      return;
    }
    if (aiTranscriptionEnabled) {
      void transcribeWithOpenAi().catch((error: unknown) => {
        const voiceSessionId = voiceSessionIdRef.current;
        stopTranscription('setup_failure');
        setListening(false);
        setError(isActionableTranscriptionFailure(undefined, undefined, error instanceof Error ? error.name : undefined) ?? transcriptionRetryMessage);
        setOpen(true);
        logAppEvent('ai.transcription.failed', { voiceSessionId, provider: 'openai', stage: 'capture_setup', errorName: error instanceof Error ? error.name : 'unknown' }, 'warn');
      });
      return;
    }
    const speechWindow = window as Window & { SpeechRecognition?: new () => BrowserRecognition; webkitSpeechRecognition?: new () => BrowserRecognition };
    const SpeechRecognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition;
    if (!SpeechRecognition) { setError('Voice transcription is not supported in this browser.'); logAppEvent('ai.transcription.unavailable', {}, 'warn'); return; }
    const voiceSessionId = crypto.randomUUID();
    voiceSessionIdRef.current = voiceSessionId;
    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    shouldKeepListeningRef.current = true;
    recognition.lang = navigator.language || 'en-US';
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      for (let index = event.resultIndex ?? 0; index < event.results.length; index += 1) {
        let dictationMessageId = browserDictationMessageIdsRef.current.get(index);
        if (!dictationMessageId) {
          dictationMessageId = startDictatingTurn({ voiceSessionId });
          browserDictationMessageIdsRef.current.set(index, dictationMessageId);
        }
        const result = event.results[index];
        if (!result?.isFinal) continue;
        browserDictationMessageIdsRef.current.delete(index);
        appendTranscript(result[0]?.transcript ?? '', { voiceSessionId }, browserRecognitionConfirmationRef.current ?? captureVoiceConfirmation(), dictationMessageId);
      }
    };
    recognition.onend = () => { if (shouldKeepListeningRef.current && recognitionRef.current === recognition) { window.setTimeout(() => { if (!shouldRestartVoiceRecognition(shouldKeepListeningRef.current, recognitionRef.current === recognition)) return; try { browserRecognitionConfirmationRef.current = captureVoiceConfirmation(); recognition.start(); } catch { /* browser is already restarting */ } }, 100); } else if (!shouldKeepListeningRef.current) { browserDictationMessageIdsRef.current.forEach((id) => removeDictatingTurn(id)); browserDictationMessageIdsRef.current.clear(); recognitionRef.current = null; setListening(false); } };
    setListening(true);
    logAppEvent('ai.transcription.started', { voiceSessionId, provider: 'browser' });
    void (async () => {
      try {
        const stream = await navigator.mediaDevices?.getUserMedia({ audio: true });
        if (stream) {
          if (!shouldKeepListeningRef.current || recognitionRef.current !== recognition) {
            stream.getTracks().forEach((track) => track.stop());
            return;
          }
          mediaStreamRef.current = stream;
          try {
            if (!await startMicLevelMonitor(stream)) {
              stream.getTracks().forEach((track) => track.stop());
              mediaStreamRef.current = null;
            }
          } catch {
            stream.getTracks().forEach((track) => track.stop());
            mediaStreamRef.current = null;
          }
        }
      } catch { /* Browser speech recognition can still capture if level monitoring is unavailable. */ }
      if (!shouldKeepListeningRef.current || recognitionRef.current !== recognition) return;
      browserRecognitionConfirmationRef.current = captureVoiceConfirmation();
      try { recognition.start(); } catch (caught) {
        setListening(false);
        shouldKeepListeningRef.current = false;
        stopMicLevelMonitor();
        setError(caught instanceof Error ? caught.message : 'Voice transcription could not start.');
      }
    })();
  };

  useEffect(() => {
    if (dictationRequest <= lastDictationRequestRef.current) return;
    lastDictationRequestRef.current = dictationRequest;
    if (!listening && !busy && !editingMessageId) transcribe();
  }, [dictationRequest, listening, busy, editingMessageId, transcribe]);

  useEffect(() => {
    const recognition = recognitionRef.current;
    const captured = browserRecognitionConfirmationRef.current;
    if (recognition && shouldKeepListeningRef.current && captured && !isVoiceConfirmationCurrent(captured.action, pendingActionRef.current, captured.externalToken, voiceConfirmationTokenRef.current)) recognition.stop?.();
  }, [pendingAction, voiceConfirmationToken]);

  const voiceActive = listening;
  const voiceInputState = !listening ? 'inactive' : recordingSegment ? 'recording' : speechCandidate ? 'speech-detected' : 'listening';
  const canStopRequestFromComposer = busy && !canSubmitChat(draft, draftAttachments);

  useEffect(() => () => stopTranscription('unmount'), []);

  const restoreRequestToDraft = (text: string) => {
    if (!text.trim()) return;
    autoSendEligibleRef.current = false;
    setDraft((current) => appendVoiceDraftText(text, current));
  };

  const queuePreservedDictation = (text: string) => {
    if (!text.trim()) return;
    const correlation = { voiceSessionId: voiceSessionIdRef.current ?? 'unknown' };
    voiceTranscriptQueueRef.current.push({ id: crypto.randomUUID(), transcript: text.trim(), generation: chatRequestGenerationRef.current, voiceRouting: true, routeAsChat: true, correlation });
    setQueuedVoiceTurns([...voiceTranscriptQueueRef.current]);
    logAppEvent('ai.voice.turn.queued', correlation);
    void processVoiceTranscriptQueue();
  };

  const preserveVoiceDraft = (text: string) => {
    if (!text.trim()) return;
    autoSendEligibleRef.current = shouldAutoSendPreservedDictation(autoSendEnabled, text);
    if (editingMessageId) {
      voiceDraftDuringEditRef.current = appendVoiceDraftText(voiceDraftDuringEditRef.current, text);
      return;
    }
    setDraft((current) => appendVoiceDraftText(current, text));
  };

  const preserveDictation = (hasReply: boolean, original: string, text: string) => {
    if (shouldQueuePreservedDictation(hasReply, original, text)) queuePreservedDictation(text);
    else if (!hasReply) preserveVoiceDraft(text);
  };

  const performChatNavigation = useCallback((command: string, exampleIndex?: number) => {
    const element = messagesScrollRef.current;
    if (!element) return false;
    if (['top', 'up', 'down', 'bottom'].includes(command)) {
      element.scrollTo({ top: getChatScrollTop(command as 'top' | 'up' | 'down' | 'bottom', element), behavior: 'smooth' });
      followStreamRef.current = command === 'bottom';
      return true;
    }
    const examples = element.querySelectorAll<HTMLElement>('[data-testid="ai-chord-visual"], [data-testid="ai-sequence-visual"]');
    const example = command === 'first-example' ? examples[0] : command === 'example' ? examples[exampleIndex ?? -1] : undefined;
    if (!example) return false;
    example.scrollIntoView({ block: 'center', behavior: 'smooth' });
    return true;
  }, []);

  useLayoutEffect(() => {
    const pending = pendingChatNavigationRef.current;
    if (!open || !pending || !messagesScrollRef.current) return;
    pendingChatNavigationRef.current = null;
    if (!performChatNavigation(pending.command, pending.exampleIndex)) {
      setError(pending.command === 'first-example'
        ? 'There are no AI examples in this chat yet.'
        : pending.command === 'example'
          ? 'I could not find that AI example in this chat.'
          : 'I could not navigate the chat.');
    }
  }, [open, activeChat?.id, activeChat?.messages, performChatNavigation]);

  const manageChatWithVoice = (action: Extract<AiAction, { type: 'manage_chat' }>) => {
    if (action.command === 'open' || action.command === 'close') {
      const nextOpen = action.command === 'open';
      setOpen(nextOpen);
      return { ok: true };
    }
    if (!open) {
      pendingChatNavigationRef.current = { command: action.command, exampleIndex: action.exampleIndex };
      setOpen(true);
      return { ok: true };
    }
    const succeeded = performChatNavigation(action.command, action.exampleIndex);
    if (!succeeded) setError(action.command === 'first-example'
      ? 'There are no AI examples in this chat yet.'
      : action.command === 'example'
        ? 'I could not find that AI example in this chat.'
        : 'I could not navigate the chat.');
    return { ok: succeeded };
  };

  const applyVoiceAction = (action: AiAction, requestId: string) => {
    if (action.type === 'manage_chat') return manageChatWithVoice(action);
    if (action.type === 'interact_with_dialog') {
      const succeeded = performVoiceDialogAction(document, action);
      if (!succeeded) setError(`I could not find “${action.label}” in the open dialog.`);
      return { ok: succeeded };
    }
    const result = onAction(action, { requestId });
    if (!result.ok) setError(result.error);
    return result;
  };

  const logVoiceActionFailure = (error: unknown, action: AiAction, requestId: string) => {
    logAppEvent('ai.voice.command.failed', { requestId, actionType: action.type, errorName: error instanceof Error ? error.name : 'Error' }, 'warn');
    logLocalAppEvent('ai.voice.command.result_trace', { requestId, action: voiceActionForLocalTrace(action), error: { name: error instanceof Error ? error.name : 'Error', message: error instanceof Error ? error.message : String(error) } }, 'warn');
  };

  const dispatchAction = (action: AiAction, requestId: string, responseId?: string, voiceRouting = false, transcript = '', userMessageId?: string, replyText = '') => {
    showRequestStatus(`Doing: ${describeAiAction(action)}`);
    if (voiceRouting) {
      logAppEvent('ai.voice.command.started', { requestId, actionType: action.type });
      logLocalAppEvent('ai.voice.command.request_trace', { requestId, action: voiceActionForLocalTrace(action) });
    }
    let result: unknown;
    try {
      result = dispatchAiCoachAction(
        action,
        voiceRouting,
        () => applyVoiceAction(action, requestId),
        () => onAction(action, { requestId, ...(responseId ? { responseId } : {}) }),
      );
    } catch (error) {
      if (voiceRouting) logVoiceActionFailure(error, action, requestId);
      throw error;
    }
    const succeeded = voiceCommandSucceeded(result);
    if (voiceRouting && userMessageId) setMessages((current) => showVoiceMessageInChat(current, userMessageId));
    const recoverFailedAction = () => {
      restoreRequestToDraft(transcript);
      if (!voiceRouting) {
        setError(actionFailureMessage(result, 'The requested action could not be completed.'));
        if (userMessageId) failedUserIdRef.current = userMessageId;
      }
    };
    if (!succeeded) recoverFailedAction();
    const outcome = succeeded ? `Done: ${describeAiAction(action)}.` : actionFailureMessage(result, 'The requested action could not be completed.');
    queueSpeech(aiActionSpeech(aiVoiceEnabled, outcome, replyText), true);
    showRequestStatus(succeeded ? `Done: ${describeAiAction(action)}` : voiceRouting ? 'I couldn’t complete that request. It’s in your draft.' : outcome, 5000);
    if (voiceRouting) {
      logAppEvent('ai.voice.command.completed', { requestId, actionType: action.type, succeeded });
      logLocalAppEvent('ai.voice.command.result_trace', { requestId, action: voiceActionForLocalTrace(action), succeeded, result });
    }
    return result;
  };

  const appendVoiceCommandOutcome = (action: AiAction, userMessageId: string | undefined, result?: unknown, cancelled = false) => {
    if (!userMessageId) return;
    const succeeded = voiceCommandSucceeded(result);
    const content = cancelled
      ? `Cancelled: ${describeAiAction(action)}.`
      : succeeded
        ? `Done: ${describeAiAction(action)}.`
        : actionFailureMessage(result, 'The requested action could not be completed.');
    setMessages((current) => appendVoiceCommandResult(current, userMessageId, {
      id: crypto.randomUUID(), role: 'assistant', content, ...(succeeded || cancelled ? {} : { isError: true }),
    }));
  };

  const logVoiceConfirmationRequested = (action: AiAction, requestId: string, voiceRouting: boolean) => {
    if (!voiceRouting) return;
    logAppEvent('ai.voice.command.confirmation_requested', { requestId, actionType: action.type });
    logLocalAppEvent('ai.voice.command.request_trace', { requestId, action: voiceActionForLocalTrace(action), confirmationRequired: true });
  };

  const send = async (submittedContent = '', voiceRouting = false, voiceCorrelation?: VoiceCorrelation, voiceMessageId?: string, fromQueue = false, voiceControlSubmission = false, queuedAttachments?: ChatAttachment[]) => {
    const content = (fromQueue ? submittedContent : submittedContent || draftInputRef.current?.value || draft).trim();
    const attachments = voiceRouting ? [] : fromQueue ? queuedAttachments ?? [] : draftAttachments;
    const autoSendSubmitting = autoSendSubmittingRef.current;
    autoSendSubmittingRef.current = false;
    const cannotSubmit = () => !canSubmitChat(content, attachments) || (pendingAttachmentUploadsRef.current && !fromQueue) || (voiceActive && !autoSendSubmitting && !voiceRouting && !busyRef.current && !fromQueue && !voiceControlSubmission);
    if (cannotSubmit()) return;
    const queueBusyRequest = () => {
      if (voiceRouting || canSubmitChat(content, attachments)) {
        const queued: QueuedChatTurn = { id: voiceMessageId ?? crypto.randomUUID(), transcript: content, generation: chatRequestGenerationRef.current, voiceRouting, ...(!voiceRouting && attachments.length ? { attachments: [...attachments] } : {}), ...(voiceRouting ? { correlation: voiceCorrelation ?? { voiceSessionId: voiceSessionIdRef.current ?? 'unknown' } } : {}) };
        if (voiceRouting) voiceTranscriptQueueRef.current.unshift(queued);
        else {
          voiceTranscriptQueueRef.current.push(queued);
          setDraft('');
          draftAttachmentsRef.current = [];
          draftAttachmentIdsRef.current.clear();
          setDraftAttachments([]);
          autoSendEligibleRef.current = false;
          logAppEvent('ai.request.queued', { messageLength: content.length });
        }
        setQueuedVoiceTurns([...voiceTranscriptQueueRef.current]);
        void processVoiceTranscriptQueue();
      } else logAppEvent('ai.request.ignored_busy', { messageLength: content.length, voiceRouting }, 'debug');
    };
    if (busyRef.current) { queueBusyRequest(); return; }
    stopSpeech();
    const chatId = activeChat?.id;
    const requestGeneration = chatRequestGenerationRef.current;
    const isCurrentRequest = () => requestGeneration === chatRequestGenerationRef.current && attachmentContextRef.current.chatId === chatId;
    const createUserTurn = () => {
    const shouldNameChat = !voiceRouting && allMessages.length === 0 && activeChat?.name === 'New AI chat';
    const editTarget = fromQueue ? null : editTargetForSubmission(editingMessageId, voiceRouting);
    const retryId = !fromQueue && !voiceRouting && !editTarget ? failedUserIdRef.current : null;
    const existingTurn = (editTarget || retryId) ? allMessages.find((message) => message.id === (editTarget ?? retryId)) : undefined;
    const activityWindow = !voiceRouting && activityEnabled
      ? activityIntervalForTurn(activeChat, existingTurn?.activityThrough === undefined ? null : { from: existingTurn.activityFrom ?? null, through: existingTurn.activityThrough }, currentTime())
      : undefined;
      const createMessages = () => {
    const userMessage: ChatMessage = voiceRouting
      ? { ...createVoiceTranscript(content, voiceMessageId ?? crypto.randomUUID()), showInChat: true }
      : { id: editTarget ?? retryId ?? crypto.randomUUID(), role: 'user', content, ...(activityWindow ? { activityFrom: activityWindow.from, activityThrough: activityWindow.through } : {}), ...(attachments.length ? { attachments } : {}) };
    const nextMessages = editTarget
      ? editChatFromMessage(allMessages, editTarget, content, attachments)
      : retryId
        ? allMessages.map((message) => message.id === retryId ? userMessage : message)
        : [...allMessages, userMessage];
        return { userMessage, nextMessages };
      };
      const { userMessage, nextMessages } = createMessages();
      return { shouldNameChat, editTarget, retryId, activityWindow, userMessage, nextMessages };
    };
    const { shouldNameChat, editTarget, retryId, activityWindow, userMessage, nextMessages } = createUserTurn();
    const applyUserTurn = () => {
    const replacedFailedAttachmentIds = retryId ? failedRetryRemovedAttachmentIdsRef.current : [];
    if (editTarget) {
      const editIndex = allMessages.findIndex((message) => message.id === editTarget);
      discardedEditAttachmentIdsRef.current = allMessages.slice(editIndex + 1).flatMap((message) => message.attachments?.map(({ id }) => id) ?? []);
    }
    if (!fromQueue) {
      failedUserIdRef.current = null;
      failedAttachmentIdsRef.current.clear();
      failedRetryRemovedAttachmentIdsRef.current = [];
    }
    setMessages(nextMessages);
    if (replacedFailedAttachmentIds.length) void deleteChatAttachments(replacedFailedAttachmentIds);
    if (!voiceRouting && !fromQueue) {
      setEditingMessageId(null);
      attachmentContextRef.current = { chatId: activeChat?.id ?? null, editingMessageId: null };
      setDraft('');
      draftAttachmentsRef.current = [];
      draftAttachmentIdsRef.current.clear();
      setDraftAttachments([]);
    }
    };
    applyUserTurn();
    setError(null);
    setBusy(true);
    busyRef.current = true;
    showRequestStatus(voiceRouting ? 'Checking your request…' : 'Thinking…');
    abortRef.current = new AbortController();
    const currentApiKey = apiKey || readStoredApiKey();
    let assistantId = '';
    let requestMessages: Awaited<ReturnType<typeof toProviderMessages>>;
    const handlePreparationFailure = (requestError: unknown) => {
      if (!isCurrentRequest()) return;
      const errorMessage = requestError instanceof Error ? requestError.message : 'An attached image is unavailable. Please remove it and try again.';
      if (!voiceRouting && !fromQueue) {
        failedUserIdRef.current = userMessage.id;
        failedAttachmentIdsRef.current = new Set(attachments.map(({ id }) => id));
      }
      if (!voiceRouting) {
        setMessages([...nextMessages.map((message) => message.id === userMessage.id ? { ...message, failed: true } : message), { id: crypto.randomUUID(), role: 'assistant', content: errorMessage, isError: true }]);
        if (!fromQueue) restoreRequestToDraft(content);
      }
      if (!voiceRouting && !fromQueue) {
        draftAttachmentsRef.current = attachments;
        draftAttachmentIdsRef.current = new Set(attachments.map(({ id }) => id));
        setDraftAttachments(attachments);
      }
      setError(errorMessage);
      showRequestStatus(fromQueue ? 'I couldn’t complete the queued request. It remains in chat.' : 'I couldn’t complete that request. It’s in your draft.', 5000);
      setBusy(false);
      busyRef.current = false;
      requestIdleWaitersRef.current.splice(0).forEach((resume) => resume());
      abortRef.current = null;
      return;
    };
    try {
      requestMessages = await toProviderMessages(nextMessages, userMessage.id);
    } catch (requestError) {
      handlePreparationFailure(requestError);
      return;
    }
    const emptyResponseMessage = describeAiEmptyResponse(Boolean(userMessage.attachments?.length));
    const nameNewChat = () => {
    if (shouldNameChat && currentApiKey) void requestChatTitle(currentApiKey, requestMessages.at(-1)?.content ?? content, context).then((name) => {
      if (!name) return;
      setChats((current) => {
        const targetId = current.some((chat) => chat.id === chatId) ? chatId : current.find((chat) => chat.name === 'New AI chat')?.id ?? current[0]?.id;
        return current.map((chat) => chat.id === targetId && chat.name === 'New AI chat' ? { ...chat, name } : chat);
      });
    }).catch(() => logAppEvent('ai.chat.naming_failed', {}, 'warn'));
    };
    nameNewChat();
    const requestId = crypto.randomUUID();
    if (voiceRouting && voiceCorrelation) logAppEvent('ai.voice.turn.request_linked', { ...voiceCorrelation, requestId });
    const startedAt = currentTime();
    const voiceDecisionStartedAt = voiceRouting ? monotonicTime() : null;
    const logVoiceDecision = (decision: VoiceDecision, action?: AiAction) => {
      if (voiceDecisionStartedAt === null) return;
      const metric = voiceDecisionMetric(voiceDecisionStartedAt, monotonicTime(), decision);
      logAppEvent('ai.voice.routing.completed', { requestId, ...metric });
      logLocalAppEvent('ai.voice.routing.trace', voiceRoutingTrace({ requestId, transcript: content, ...metric, ...(action ? { action } : {}) }));
    };
    const loadActivitySummary = async () => {
    let activitySummary: ReturnType<typeof buildActivitySummary> | undefined;
    if (activityWindow) {
      try { activitySummary = await readPracticeActivitySummary(activityWindow.from, activityWindow.through, activityUserId, getSupabase() ?? undefined); }
      catch { activitySummary = buildActivitySummary([], { since: activityWindow.from, through: activityWindow.through }); logAppEvent('activity.read.failed', {}, 'warn'); }
    }
      return activitySummary;
    };
    const activitySummary = await loadActivitySummary();
    const requestContext = { ...addAiPracticeContext(context, recentPracticeRef.current), ...(activitySummary ? { practiceActivity: activitySummary } : {}), activeDialog: voiceDialogContext(document), voiceExamples: getVoiceChatExamples(messages), ...(voiceRouting ? { voiceCommandRouting: true } : {}) };
    let phase = 'request';
    let requestCompleted = false;
    let requestOutcome: 'completed' | 'empty' | 'filtered' | 'failed' | 'cancelled' | null = null;
    logLocalAppEvent('ai.request.trace', { requestId, request: { messages: redactProviderMessages(requestMessages), context } });
    logAppEvent('ai.request.started', { requestId, ...(voiceRouting ? voiceCorrelation : {}), messageCount: nextMessages.length, messageLength: content.length, hasApiKey: Boolean(currentApiKey) });
    const processRequest = async () => {
      const response = await fetch('/api/ai', {
        method: 'POST',
        headers: await authHeaders({ 'content-type': 'application/json' }),
        body: JSON.stringify({ apiKey: currentApiKey, messages: requestMessages, context: requestContext, latestUserText: content }),
        signal: abortRef.current!.signal,
      });
      const responseHttpStatus = response.status;
      phase = 'response';
      showRequestStatus(voiceRouting ? 'Checking your request…' : 'Preparing a reply…');
      logAppEvent('ai.response.received', { requestId, status: response.status, contentType: response.headers.get('content-type') ?? 'unknown' });
      const logRoutingProvider = () => {
      const routingProvider = response.headers.get('x-voice-routing-provider');
      if (routingProvider) {
        const readMetric = (name: string) => {
          const value = response.headers.get(`x-voice-routing-${name}`);
          return value && /^\d+$/.test(value) ? Number(value) : undefined;
        };
        logAppEvent('ai.voice.routing.provider_decision', {
          requestId, provider: routingProvider, stage: response.headers.get('x-voice-routing-outcome') ?? 'direct',
          reason: response.headers.get('x-voice-routing-fallback-reason') ?? undefined,
          providerLatencyMs: readMetric('latency-ms'), inputTokens: readMetric('input-tokens'), outputTokens: readMetric('output-tokens'),
        });
      }
      };
      logRoutingProvider();
      if (!response.ok) {
        const body = await response.text();
        throw createAiHttpError(response.status, body);
      }
      const discardNoise = () => {
      if (voiceRouting && response.headers.get('x-voice-routing-outcome') === 'discarded_noise') {
        setMessages((current) => current.map((message) => message.id === userMessage.id ? { ...message, excludedFromContext: true, showInChat: false } : message));
        logVoiceDecision('discarded_noise');
        showRequestStatus('');
        requestCompleted = true;
        return true;
      }
        return false;
      };
      if (discardNoise()) return;
      const decoder = new TextDecoder();
      let buffer = '';
      let answer = '';
      let actionName = '';
      let actionArguments = '';
      let preservedDictation = '';
      const citations: Citation[] = [];
      const visualCalls = new Map<string, { name: string; arguments: string }>();
      let orderedParts: AiChatPart[] | undefined;
      const readCalls = new Map<string, { name: 'read_app'; arguments: string }>();
      const memoryCalls = new Map<string, { name: 'remember_memory' | 'recall_memory'; arguments: string }>();
      const capabilityCalls = new Map<string, { name: 'report_capability_gap'; arguments: string }>();
      const dictationCalls = new Map<string, string>();
      const callIdAliases = new Map<string, string>();
      const captureCompletedVisualCalls = (event: Record<string, unknown>) => {
        if (event.type !== 'response.completed') return;
        const response = event.response as { output?: Array<{ type?: string; id?: string; call_id?: string; name?: string; arguments?: string; content?: Array<{ type?: string; text?: string }> }> } | undefined;
        if (response?.output) {
          const parts = orderAiChatParts(response.output);
          orderedParts = parts.some((part) => part.type === 'visual') ? parts : undefined;
        }
        for (const item of response?.output ?? []) {
          if (item.type === 'function_call' && item.name === 'preserve_dictation' && typeof item.arguments === 'string') {
            const callId = item.call_id ?? item.id ?? item.name;
            dictationCalls.set(callId, item.arguments);
          }
          if (item.type === 'function_call' && item.name === 'report_capability_gap' && typeof item.arguments === 'string') {
            const callId = item.call_id ?? item.id ?? item.name;
            capabilityCalls.set(callId, { name: 'report_capability_gap', arguments: item.arguments });
          }
          if (item.type !== 'function_call' || (item.name !== 'show_chord' && item.name !== 'show_sequence') || typeof item.arguments !== 'string') continue;
          const callId = item.call_id ?? item.id ?? item.name;
          visualCalls.set(callId, { name: item.name, arguments: item.arguments });
        }
      };
      assistantId = crypto.randomUUID();
      const streamStats = { bytes: 0, eventCount: 0, textDeltaCount: 0, done: false, eventTypes: {} as Record<string, number>, responseId: undefined as string | undefined, inputTokens: undefined as number | undefined, outputTokens: undefined as number | undefined };
      if (!voiceRouting) setMessages((current) => [...current, { id: assistantId, role: 'assistant', content: '' }]);
      logAppEvent('ai.response.placeholder_created', { requestId, assistantId });
      const processJsonResponse = async () => {
        phase = 'json';
        const payload = await response.json() as { text?: string; citations?: Citation[]; action?: unknown; visuals?: unknown[] };
        if ('error' in payload && typeof payload.error === 'string') throw new Error(payload.error);
        logLocalAppEvent('ai.response.trace', { requestId, response: payload });
        answer = payload.text ?? '';
        queueSpeech(answer, true);
        const visuals = payload.visuals?.map(validateAiVisual).filter((visual): visual is AiVisual => Boolean(visual)) ?? [];
        const action = validateAiAction(payload.action);
        const hasOutput = hasAiResponseOutput({ text: answer, action, visuals });
        requestOutcome = hasOutput ? 'completed' : 'empty';
        logAppEvent(hasOutput ? 'ai.response.completed' : 'ai.response.empty', { requestId, textChars: answer.length, citationCount: payload.citations?.length ?? 0, visualCount: visuals.length, action: Boolean(action) });
        if (!voiceRouting) setMessages((current) => action && !answer
          ? current.filter((message) => message.id !== assistantId)
          : current.map((message) => message.id === assistantId ? { ...message, content: answer || (visuals.length ? '' : emptyResponseMessage), citations: payload.citations, visuals } : message));
        const applyJsonAction = () => {
        if (action) {
          if (requiresAiConfirmation(action)) { logVoiceConfirmationRequested(action, requestId, voiceRouting); pendingActionRef.current = action; onConfirmationPendingChange?.(true); setPendingAction(action); setOpen(true); setPendingActionContext({ requestId, apiKey: currentApiKey, messages: requestMessages, latestUserText: content, userMessageId: userMessage.id, voiceRouting }); queueSpeech(confirmationPrompt(action), true); showRequestStatus('Please confirm the action in the dialog.'); }
          else {
            dispatchAction(action, requestId, undefined, voiceRouting, content, userMessage.id, answer);
          }
        }
        };
        applyJsonAction();
        if (voiceRouting) {
          if (action) logVoiceDecision('action', action);
          else if (answer || visuals.length) {
            logVoiceDecision('reply');
            const reply = createVoiceReply({ id: crypto.randomUUID(), content: answer, citations: payload.citations, visuals });
            if (reply) setMessages((current) => [...current, reply]);
            showRequestStatus('Reply added to chat.', 5000);
          } else {
            logVoiceDecision('no_response');
          }
        }
        requestCompleted = true;
        return;
      };
      if (response.headers.get('content-type')?.includes('application/json')) { await processJsonResponse(); return; }
      if (!response.body) throw new Error('The AI provider returned an empty stream.');
      phase = 'stream';
      logAppEvent('ai.stream.started', { requestId });
      const streamTraceEvents: unknown[] = [];
      const reader = response.body.getReader();
      const processStreamEvent = (event: Record<string, unknown>) => {
          const type = typeof event.type === 'string' ? event.type : 'unknown';
          streamStats.eventCount += 1;
          streamStats.eventTypes[type] = (streamStats.eventTypes[type] ?? 0) + 1;
          if (type === '__done__') { streamStats.done = true; return; }
          const failure = getAiStreamFailure(event);
          if (failure) {
            const error = Object.assign(new Error(describeAiStreamFailure(failure, { hasImage: attachments.length > 0 })), {
              code: failure.code, type: failure.type, status: responseHttpStatus,
            });
            logAppEvent('ai.stream.provider_failed', { requestId, ...createAiRequestFailureMetadata(error) }, 'warn');
            throw error;
          }
          const delta = typeof event.delta === 'string' ? event.delta : '';
          const item = event.item as { type?: string; name?: string; id?: string; call_id?: string } | undefined;
          const annotation = event.annotation as { type?: string; url?: string; title?: string } | undefined;
          const response = event.response as { id?: string; usage?: { input_tokens?: number; output_tokens?: number } } | undefined;
          if (response?.id) streamStats.responseId = response.id;
          if (type === 'response.completed' && response?.usage) {
            streamStats.inputTokens = response.usage.input_tokens;
            streamStats.outputTokens = response.usage.output_tokens;
          }
          const recordReadCalls = () => {
          if (type === 'response.output_item.added' && item?.type === 'function_call' && item.name === 'read_app') {
            const callId = item.call_id ?? item.id;
            if (callId) {
              addFunctionCallAlias(callIdAliases, item);
              readCalls.set(callId, { name: 'read_app', arguments: '' });
            }
          }
          if (type === 'response.output_item.added' && item?.type === 'function_call' && item.name === 'preserve_dictation') {
            const callId = item.call_id ?? item.id;
            if (callId) {
              addFunctionCallAlias(callIdAliases, item);
              dictationCalls.set(callId, '');
            }
          }
          if (type === 'response.output_item.added' && item?.type === 'function_call' && (item.name === 'remember_memory' || item.name === 'recall_memory')) {
            const callId = item.call_id ?? item.id;
            if (callId) {
              addFunctionCallAlias(callIdAliases, item);
              memoryCalls.set(callId, { name: item.name, arguments: '' });
            }
          }
          };
          const recordOtherCalls = () => {
          if (type === 'response.output_item.added' && item?.type === 'function_call' && item.name === 'report_capability_gap') {
            const callId = item.call_id ?? item.id;
            if (callId) {
              addFunctionCallAlias(callIdAliases, item);
              capabilityCalls.set(callId, { name: 'report_capability_gap', arguments: '' });
            }
          }
          if (type === 'response.output_item.added' && item?.type === 'function_call' && item.name !== 'show_chord' && item.name !== 'show_sequence' && item.name !== 'read_app' && item.name !== 'remember_memory' && item.name !== 'recall_memory' && item.name !== 'preserve_dictation' && item.name !== 'report_capability_gap') {
            actionName = item.name ?? '';
            if (actionName) showRequestStatus('Acting…');
          }
          if (type === 'response.output_item.added' && item?.type === 'function_call' && (item.name === 'show_chord' || item.name === 'show_sequence')) visualCalls.set(item.call_id ?? item.id ?? item.name, { name: item.name, arguments: '' });
          };
          const appendCallArguments = () => {
          if (type !== 'response.function_call_arguments.delta' || !delta) return;
            const eventCallId = typeof event.call_id === 'string' ? event.call_id : typeof event.item_id === 'string' ? event.item_id : undefined;
            const callId = canonicalFunctionCallId(eventCallId, callIdAliases);
            if (callId && readCalls.has(callId)) readCalls.set(callId, { ...readCalls.get(callId)!, arguments: readCalls.get(callId)!.arguments + delta });
            else if (callId && memoryCalls.has(callId)) memoryCalls.set(callId, { ...memoryCalls.get(callId)!, arguments: memoryCalls.get(callId)!.arguments + delta });
            else if (callId && capabilityCalls.has(callId)) capabilityCalls.set(callId, { ...capabilityCalls.get(callId)!, arguments: capabilityCalls.get(callId)!.arguments + delta });
            else if (callId && dictationCalls.has(callId)) dictationCalls.set(callId, dictationCalls.get(callId)! + delta);
            else if (callId && visualCalls.has(callId)) visualCalls.set(callId, { ...visualCalls.get(callId)!, arguments: visualCalls.get(callId)!.arguments + delta });
            else actionArguments += delta;
          };
          const finishCallArguments = () => {
          if (type === 'response.function_call_arguments.done' && typeof event.arguments === 'string') {
            const eventCallId = typeof event.call_id === 'string' ? event.call_id : typeof event.item_id === 'string' ? event.item_id : undefined;
            const callId = canonicalFunctionCallId(eventCallId, callIdAliases);
            if (dictationCalls.has(callId ?? '')) dictationCalls.set(callId!, event.arguments);
            else if (callId && capabilityCalls.has(callId)) capabilityCalls.set(callId, { ...capabilityCalls.get(callId)!, arguments: event.arguments });
            else if (!readCalls.has(callId ?? '') && !memoryCalls.has(callId ?? '') && !visualCalls.has(callId ?? '')) actionArguments = event.arguments;
          }
          };
          recordReadCalls();
          recordOtherCalls();
          appendCallArguments();
          finishCallArguments();
          if (type === 'response.output_text.annotation.added' && annotation?.type === 'url_citation' && annotation.url) citations.push({ url: annotation.url, title: annotation.title });
          captureCompletedVisualCalls(event);
          if (type === 'response.output_text.delta' && delta) {
            streamStats.textDeltaCount += 1;
            answer += delta;
            queueSpeech(delta);
            if (!voiceRouting) {
              setMessages((current) => current.map((message) => message.id === assistantId ? { ...message, content: answer, citations } : message));
            }
          }
      };
      const consumeStream = async () => {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        streamStats.bytes += chunk.value.byteLength;
        buffer += decoder.decode(chunk.value, { stream: true });
        const parsed = consumeSseBuffer(buffer);
        buffer = parsed.remainder;
        streamTraceEvents.push(...parsed.events);
        if (parsed.parseErrors) logAppEvent('ai.stream.parse_failed', { requestId, parseErrors: parsed.parseErrors }, 'warn');
        for (const event of parsed.events) processStreamEvent(event);
      }
      };
      await consumeStream();
      buffer += decoder.decode();
      const finalParsed = consumeSseBuffer(buffer, true);
      streamTraceEvents.push(...finalParsed.events);
      if (finalParsed.parseErrors) logAppEvent('ai.stream.parse_failed', { requestId, parseErrors: finalParsed.parseErrors }, 'warn');
      const processFinalEvent = (event: Record<string, unknown>) => {
        const type = typeof event.type === 'string' ? event.type : 'unknown';
        streamStats.eventCount += 1;
        streamStats.eventTypes[type] = (streamStats.eventTypes[type] ?? 0) + 1;
        if (type === '__done__') { streamStats.done = true; return; }
        const failure = getAiStreamFailure(event);
        if (failure) {
          const error = Object.assign(new Error(describeAiStreamFailure(failure, { hasImage: attachments.length > 0 })), {
            code: failure.code, type: failure.type, status: responseHttpStatus,
          });
          logAppEvent('ai.stream.provider_failed', { requestId, ...createAiRequestFailureMetadata(error) }, 'warn');
          throw error;
        }
        const response = event.response as { id?: string; usage?: { input_tokens?: number; output_tokens?: number }; output?: Array<{ content?: Array<{ type?: string; text?: string }> }> } | undefined;
        if (response?.id) streamStats.responseId = response.id;
        if (type === 'response.completed' && response?.usage) {
          streamStats.inputTokens = response.usage.input_tokens;
          streamStats.outputTokens = response.usage.output_tokens;
        }
        const recordFinalText = () => {
        if (type === 'response.output_text.done' && typeof event.text === 'string' && !answer) answer = event.text;
        if (type === 'response.completed' && !answer) {
          const completedText = response?.output?.flatMap((item) => item.content ?? []).filter((item) => item.type === 'output_text').map((item) => item.text).filter((text): text is string => Boolean(text));
          if (completedText?.length) answer = completedText.join('\n\n');
        }
        if (type === 'response.output_text.delta' && typeof event.delta === 'string') {
          streamStats.textDeltaCount += 1;
          answer += event.delta;
        }
        };
        const recordFinalCalls = () => {
        if (type !== 'response.function_call_arguments.done' || typeof event.arguments !== 'string') return;
        const eventCallId = typeof event.call_id === 'string' ? event.call_id : typeof event.item_id === 'string' ? event.item_id : undefined;
        const callId = eventCallId ? callIdAliases.get(eventCallId) ?? eventCallId : undefined;
        if (callId && dictationCalls.has(callId)) dictationCalls.set(callId, event.arguments);
        if (callId && readCalls.has(callId)) readCalls.set(callId, { ...readCalls.get(callId)!, arguments: event.arguments });
        if (callId && memoryCalls.has(callId)) memoryCalls.set(callId, { ...memoryCalls.get(callId)!, arguments: event.arguments });
        if (callId && capabilityCalls.has(callId)) capabilityCalls.set(callId, { ...capabilityCalls.get(callId)!, arguments: event.arguments });
        if (callId && visualCalls.has(callId)) visualCalls.set(callId, { ...visualCalls.get(callId)!, arguments: event.arguments });
        };
        recordFinalText();
        recordFinalCalls();
        captureCompletedVisualCalls(event);
        const eventCallId = typeof event.call_id === 'string' ? event.call_id : typeof event.item_id === 'string' ? event.item_id : undefined;
        const callId = canonicalFunctionCallId(eventCallId, callIdAliases);
        if (type === 'response.function_call_arguments.done' && typeof event.arguments === 'string' && !readCalls.has(callId ?? '') && !memoryCalls.has(callId ?? '') && !capabilityCalls.has(callId ?? '') && !dictationCalls.has(callId ?? '') && !visualCalls.has(callId ?? '')) actionArguments = event.arguments;
      };
      const processFinalEvents = () => {
        for (const event of finalParsed.events) processFinalEvent(event);
      };
      processFinalEvents();
      for (const raw of dictationCalls.values()) {
        preservedDictation = preservedDictationFromCalls([{ name: 'preserve_dictation', arguments: raw }]) || preservedDictation;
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
      let finalParts = orderedParts;
      const resolveContextCalls = async () => {
        const buildContextToolItems = async (calls: CollectedAiResponse['calls']) => {
          const toolCalls = calls.map((call) => ({ type: 'function_call' as const, call_id: call.callId, name: call.name, arguments: call.arguments }));
          const toolOutputs = await Promise.all(calls.map(async (call) => {
            if (call.name === 'report_capability_gap') {
              return { type: 'function_call_output' as const, call_id: call.callId, output: JSON.stringify({ reported: true }) };
            }
            if (call.name === 'read_app') {
              try {
                return { type: 'function_call_output' as const, call_id: call.callId, output: JSON.stringify(await onReadCapability(JSON.parse(call.arguments) as never)) };
              } catch {
                return { type: 'function_call_output' as const, call_id: call.callId, output: JSON.stringify({ error: 'Invalid read request.' }) };
              }
            }
            try {
              const request = JSON.parse(call.arguments) as { category?: AiMemoryCategory; content?: string; query?: string; limit?: number };
              if (call.name === 'remember_memory' && request.category && request.content) {
                const nextMemories = addMemory(memories, { category: request.category, content: request.content });
                onMemoriesChange(nextMemories);
                logAppEvent('ai.memory.write', { requestId, category: request.category, contentChars: request.content.length, itemCount: nextMemories.length });
                return { type: 'function_call_output' as const, call_id: call.callId, output: JSON.stringify({ ok: nextMemories.length > 0 }) };
              }
              if (call.name === 'recall_memory' && typeof request.query === 'string') {
                const matches = recallMemories(memories, { query: request.query, category: request.category, limit: request.limit });
                logAppEvent('ai.memory.read', { requestId, category: request.category ?? null, queryChars: request.query.length, itemCount: matches.length });
                return { type: 'function_call_output' as const, call_id: call.callId, output: JSON.stringify({ memories: matches }) };
              }
              logAppEvent('ai.memory.invalid', { requestId, name: call.name, argumentChars: call.arguments.length, fields: Object.keys(request) });
            } catch { /* invalid memory calls are reported to the model */ }
            logAppEvent('ai.memory.invalid', { requestId, name: call.name, argumentChars: call.arguments.length });
            return { type: 'function_call_output' as const, call_id: call.callId, output: JSON.stringify({ error: 'Invalid memory request.' }) };
          }));
          return [...toolCalls, ...toolOutputs];
        };
        const isContextCall = (call: CollectedAiResponse['calls'][number]) => call.name === 'read_app' || call.name === 'remember_memory' || call.name === 'recall_memory' || call.name === 'report_capability_gap';
        const initialCalls = [
          ...[...readCalls.entries()].map(([callId, call]) => ({ callId, name: call.name, arguments: call.arguments })),
          ...[...memoryCalls.entries()].map(([callId, call]) => ({ callId, name: call.name, arguments: call.arguments })),
          ...[...capabilityCalls.entries()].map(([callId, call]) => ({ callId, name: call.name, arguments: call.arguments })),
        ];
        type ContextToolItems = Awaited<ReturnType<typeof buildContextToolItems>>;
        const requestFollowup = async (toolOutputs: ContextToolItems, round: number, newCallCount: number) => {
          logAppEvent('ai.context_followup.started', {
            requestId,
            responseId: streamStats.responseId,
            round,
            toolCallCount: newCallCount,
            toolOutputCount: toolOutputs.filter((item) => item.type === 'function_call_output').length,
            replayedItemCount: toolOutputs.length,
            callNames: [...new Set(toolOutputs.filter((item) => item.type === 'function_call').map((item) => item.name))],
          });
          const followupRequest = { messages: requestMessages, context: requestContext, previousResponseId: streamStats.responseId, toolOutputs, latestUserText: content };
          logLocalAppEvent('ai.context_followup.request_trace', { requestId, round, request: { ...followupRequest, messages: redactProviderMessages(requestMessages) } });
          const followupResponse = await fetch('/api/ai', {
            method: 'POST',
            headers: await authHeaders({ 'content-type': 'application/json' }),
            body: JSON.stringify({ apiKey: currentApiKey, ...followupRequest }),
            signal: abortRef.current?.signal,
          });
          if (!followupResponse.ok) {
            const body = await followupResponse.text();
            const failure = describeAiHttpFailure(followupResponse.status, body);
            const error = Object.assign(new Error('The AI context read failed.'), {
              status: failure.status, code: failure.code ?? `http_${failure.status}`, type: failure.type,
            });
            logAppEvent('ai.context_followup.failed', {
              requestId,
              ...createAiRequestFailureMetadata(error),
              contentType: followupResponse.headers.get('content-type') ?? 'unknown',
              responseBodyLength: body.length,
            }, 'warn');
            throw error;
          }
          logAppEvent('ai.context_followup.received', { requestId, round, status: followupResponse.status, contentType: followupResponse.headers.get('content-type') ?? 'unknown' });
          const followup = await collectAiResponse(followupResponse);
          logLocalAppEvent('ai.context_followup.response_trace', { requestId, round, response: followup });
          return followup;
        };
        let toolHistory = await buildContextToolItems(initialCalls);
        let followup = await requestFollowup(toolHistory, 1, initialCalls.length);
        let followupCalls = [...followup.calls];
        let followupRoundCount = 1;
        for (let round = 2; round <= 4; round += 1) {
          const nextCalls = followup.calls.filter(isContextCall);
          if (!nextCalls.length) break;
          toolHistory = [...toolHistory, ...await buildContextToolItems(nextCalls)];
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
        finalParts = followup.parts;
        citations.push(...followup.citations);
        preservedDictation = preservedDictationFromCalls(followupCalls) || preservedDictation;
        const followupAction = followupCalls.find((call) => !isContextCall(call) && call.name !== 'preserve_dictation' && call.name !== 'show_chord' && call.name !== 'show_sequence');
        if (followupAction) {
          try { action = validateAiAction({ type: followupAction.name, ...JSON.parse(followupAction.arguments) }); } catch { action = null; }
        }
        const followupVisuals = new Map(followupCalls.filter((call) => call.name === 'show_chord' || call.name === 'show_sequence').map((call) => [call.callId, { name: call.name, arguments: call.arguments }]));
        finalVisuals = parseVisualCalls(followupVisuals);
      };
      if ((readCalls.size || memoryCalls.size || capabilityCalls.size) && streamStats.responseId) await resolveContextCalls();
      const applyVoiceResponse = () => {
        const actionNeedsConfirmation = Boolean(action && requiresAiConfirmation(action));
        const hasReply = hasVoiceReplyOutput(finalAnswer, finalVisuals.length, Boolean(finalParts?.length));
        let voiceActionResult: unknown;
        if (action && actionNeedsConfirmation) {
          setMessages((current) => showVoiceMessageInChat(current, userMessage.id));
          logVoiceConfirmationRequested(action, requestId, true);
          pendingActionRef.current = action;
          onConfirmationPendingChange?.(true);
          setPendingAction(action);
          setOpen(true);
          setPendingActionContext({ requestId, responseId: streamStats.responseId, apiKey: currentApiKey, messages: requestMessages, latestUserText: content, userMessageId: userMessage.id, voiceRouting: true, preservedDictation: hasReply ? '' : preservedDictation });
          queueSpeech(confirmationPrompt(action), true);
          showRequestStatus('Please confirm the action in the dialog.');
        } else if (action) voiceActionResult = dispatchAction(action, requestId, streamStats.responseId, true, content, userMessage.id, finalAnswer);
        const showVoiceReply = () => {
        if (hasReply) {
          setMessages((current) => showVoiceMessageInChat(current, userMessage.id));
          const reply = createVoiceReply({ id: crypto.randomUUID(), content: finalAnswer, citations, visuals: finalVisuals, parts: finalParts });
          if (reply) setMessages((current) => [...current, reply]);
          const replyStatus = actionNeedsConfirmation
            ? 'Reply added to chat. Please confirm the action.'
            : action && !voiceCommandSucceeded(voiceActionResult)
              ? `Reply added to chat. ${actionFailureMessage(voiceActionResult, 'The action could not be completed.')}`
              : action ? 'Action completed and reply added to chat.' : 'Reply added to chat.';
          showRequestStatus(replyStatus, 5000);
        }
        };
        showVoiceReply();
        if (action && !actionNeedsConfirmation && (!hasReply || !voiceCommandSucceeded(voiceActionResult))) {
          appendVoiceCommandOutcome(action, userMessage.id, voiceActionResult);
        }
        if (preservedDictation && !actionNeedsConfirmation && (!action || voiceCommandSucceeded(voiceActionResult))) preserveDictation(hasReply, content, preservedDictation);
        if (!action && !hasReply) setMessages((current) => current.map((message) => message.id === userMessage.id ? { ...message, excludedFromContext: true, showInChat: false } : message));
        logVoiceDecision(action ? 'action' : hasReply ? 'reply' : 'no_response', action ?? undefined);
      };
      const applyTextResponse = () => {
        if (action) {
          if (requiresAiConfirmation(action)) { pendingActionRef.current = action; onConfirmationPendingChange?.(true); setPendingAction(action); setOpen(true); setPendingActionContext({ requestId, responseId: streamStats.responseId, apiKey: currentApiKey, messages: requestMessages, latestUserText: content, userMessageId: userMessage.id }); queueSpeech(confirmationPrompt(action), true); showRequestStatus('Please confirm the action in the dialog.'); }
          else {
            dispatchAction(action, requestId, streamStats.responseId, false, content, userMessage.id, finalAnswer);
          }
        }
      };
      const applyResponseAction = () => {
        if (voiceRouting) applyVoiceResponse();
        else if (action) applyTextResponse();
      };
      applyResponseAction();
      const completeResponse = () => {
      const visualsInParts = finalParts?.flatMap((part) => part.type === 'visual' ? [part.visual] : []);
      if (visualsInParts?.length) finalVisuals = visualsInParts;
      if (!voiceRouting) setMessages((current) => action && !finalAnswer
        ? current.filter((message) => message.id !== assistantId)
        : current.map((message) => message.id === assistantId ? { ...message, content: finalAnswer || (finalVisuals.length ? '' : emptyResponseMessage), citations, visuals: finalVisuals, parts: finalParts } : message));
      if (!voiceRouting && !action) showRequestStatus('');
      const hasOutput = hasAiResponseOutput({ text: finalAnswer, action, visuals: finalVisuals, parts: finalParts, preservedDictation });
      requestOutcome = hasOutput ? 'completed' : 'empty';
      logAppEvent(hasOutput ? 'ai.response.completed' : 'ai.response.empty', { requestId, textChars: finalAnswer.length, citationCount: citations.length, visualCount: finalVisuals.length, partCount: finalParts?.length ?? 0, preservedDictation: Boolean(preservedDictation), action: Boolean(actionName) });
      requestCompleted = true;
      };
      completeResponse();
    };
    const handleRequestError = (caught: unknown) => {
      if (!isCurrentRequest()) return;
      const error = caught as Error;
    const handleFailure = () => {
        logLocalAppEvent('ai.response.error_trace', { requestId, phase, error: { name: error.name, message: error.message } }, 'warn');
        const errorCode = (error as Error & { code?: string }).code;
        const errorMessage = getAiHttpErrorUserMessage(error) ?? error.message;
        const appendErrorMessage = (current: ChatMessage[]) => assistantId
          ? current.map((message) => message.id === assistantId ? { ...message, content: errorMessage, isError: true } : message)
          : [...current, { id: crypto.randomUUID(), role: 'assistant' as const, content: errorMessage, isError: true }];
        const handleContentFilter = () => {
          if (!voiceRouting) {
            setMessages(appendErrorMessage);
            if (!fromQueue) failedUserIdRef.current = userMessage.id;
          } else {
            setMessages((current) => showVoiceMessageInChat(current, userMessage.id));
            setOpen(true);
          }
          if (voiceRouting) setError(errorMessage);
          else if (!fromQueue) restoreRequestToDraft(content);
          logAppEvent('ai.response.completed', { requestId, textChars: errorMessage.length, contentFilter: true });
          requestOutcome = 'filtered';
          requestCompleted = true;
        };
        const handleGeneralFailure = () => {
          if (!voiceRouting) setMessages((current) => appendErrorMessage(current).map((message) => message.id === userMessage.id ? { ...message, failed: true } : message));
          else setMessages((current) => showVoiceMessageInChat(current, userMessage.id));
          if (!voiceRouting && !fromQueue) {
            failedUserIdRef.current = userMessage.id;
            failedAttachmentIdsRef.current = new Set(attachments.map(({ id }) => id));
          }
          setError(errorMessage || 'The AI request failed.');
          if (voiceRouting) {
            setOpen(true);
            showRequestStatus('I couldn’t complete that voice request. Its transcript is shown in chat.', 5000);
          } else showRequestStatus(fromQueue ? 'I couldn’t complete the queued request. It remains in chat.' : 'I couldn’t complete that request. It’s in your draft.', 5000);
          if (!voiceRouting && !fromQueue) restoreRequestToDraft(content);
          if (!voiceRouting && !fromQueue) {
            draftAttachmentsRef.current = attachments;
            draftAttachmentIdsRef.current = new Set(attachments.map(({ id }) => id));
            setDraftAttachments(attachments);
          }
          const diagnostic = createAiChatFailureDiagnostic(error, { requestId, phase });
          reportAppError(error, diagnostic.context);
          logAppEvent('ai.request.failed', diagnostic.event, 'warn');
          requestOutcome = 'failed';
        };
        if (errorCode === 'content_filter') handleContentFilter();
        else handleGeneralFailure();
    };
    const handleCancellation = () => {
        logAppEvent('ai.request.cancelled', { requestId, phase }, 'warn');
        requestOutcome = 'cancelled';
        if (voiceRouting) logLocalAppEvent('ai.voice.routing.cancelled_trace', { requestId, phase, transcript: content }, 'warn');
        if (!voiceRouting) {
          if (!fromQueue) failedUserIdRef.current = userMessage.id;
          setMessages((current) => current.map((message) => message.id === userMessage.id ? { ...message, failed: true } : message).filter((message) => message.id !== assistantId));
        }
        if (!voiceRouting && !fromQueue) restoreRequestToDraft(content);
        else if (voiceRouting) {
          setMessages((current) => showVoiceMessageInChat(current, userMessage.id));
          setOpen(true);
        }
        if (attachments.length && !fromQueue) {
          draftAttachmentsRef.current = attachments;
          draftAttachmentIdsRef.current = new Set(attachments.map(({ id }) => id));
          setDraftAttachments(attachments);
          failedAttachmentIdsRef.current = new Set(attachments.map(({ id }) => id));
        }
        showRequestStatus(voiceRouting ? 'Voice request cancelled. Its transcript is shown in chat.' : fromQueue ? 'Queued request cancelled. It remains in chat.' : 'Request cancelled. Your text is back in the draft.', 5000);
    };
    if (error.name !== 'AbortError') handleFailure();
    else handleCancellation();
      if (error.name !== 'AbortError' && voiceRouting) logVoiceDecision('failed');
    };
    const finishRequest = () => {
      if (isCurrentRequest() && requestCompleted) {
        void deleteChatAttachments([...removedAttachmentIdsRef.current, ...discardedEditAttachmentIdsRef.current]);
        if (!voiceRouting) {
          const pendingComposer = editingDraftRef.current;
          if (pendingComposer) {
            setDraft(pendingComposer.content);
            draftAttachmentsRef.current = pendingComposer.attachments;
            draftAttachmentIdsRef.current = new Set(pendingComposer.attachments.map(({ id }) => id));
            setDraftAttachments(pendingComposer.attachments);
          }
          discardedEditAttachmentIdsRef.current = [];
          editingDraftRef.current = null;
          editOriginalAttachmentIdsRef.current = [];
          draftNewAttachmentIdsRef.current.clear();
          removedAttachmentIdsRef.current = [];
        }
      }
      if (isCurrentRequest() && !voiceRouting && voiceDraftDuringEditRef.current) {
        setDraft((current) => draftAfterMessageEdit(current, voiceDraftDuringEditRef.current));
        voiceDraftDuringEditRef.current = '';
      }
      if (isCurrentRequest()) {
        if (requestOutcome) captureProductAnalyticsEvent('ai_request_outcome', { outcome: requestOutcome, phase, durationMs: currentTime() - startedAt });
        if (requestCompleted && activityWindow && chatId) {
          setChats((current) => current.map((chat) => chat.id === chatId ? { ...chat, activityCursor: Math.max(chat.activityCursor ?? 0, activityWindow.through) } : chat));
        }
        logAppEvent('ai.request.finished', { requestId, durationMs: currentTime() - startedAt, phase }, 'debug');
        abortRef.current = null;
        setBusy(false);
        busyRef.current = false;
        resumeQueuedVoiceTurns();
      }
    };
    try {
      await processRequest();
    } catch (caught) {
      handleRequestError(caught);
    } finally {
      finishRequest();
    }
  };

  useLayoutEffect(() => {
    voiceSendRef.current = (text, correlation, id) => send(text, true, correlation, id);
  });
  useLayoutEffect(() => {
    queuedTextSendRef.current = (text, attachments) => send(text, false, undefined, undefined, true, false, attachments);
  });
  useLayoutEffect(() => {
    resumeQueuedVoiceTurns();
  }, [activeChat?.id, pendingAction]);

  const acceptAction = () => {
    if (!pendingAction) return;
    const result = onAction(pendingAction, pendingActionContext);
    const action = pendingAction;
    const actionContext = pendingActionContext;
    pendingActionRef.current = null;
    onConfirmationPendingChange?.(false);
    setPendingAction(null);
    setPendingActionContext({});
    resumeQueuedVoiceTurns();
    if (actionContext.voiceRouting) {
      logAppEvent('ai.voice.command.completed', { requestId: actionContext.requestId, actionType: action.type, succeeded: result.ok, confirmed: true });
      logLocalAppEvent('ai.voice.command.result_trace', { requestId: actionContext.requestId, action: voiceActionForLocalTrace(action), result, confirmed: true });
      if (!result.ok) {
        setError(result.error);
        restoreRequestToDraft(actionContext.latestUserText ?? '');
        showRequestStatus('I couldn’t complete that request. It’s in your draft.', 5000);
      } else {
        preserveDictation(false, actionContext.latestUserText ?? '', actionContext.preservedDictation ?? '');
        showRequestStatus(`Done: ${describeAiAction(action)}`, 5000);
      }
      queueSpeech(aiActionSpeech(aiVoiceEnabled, result.ok ? `Done: ${describeAiAction(action)}.` : result.error), true);
      appendVoiceCommandOutcome(action, actionContext.userMessageId, result);
      return;
    }
    if (!result.ok) {
      if (actionContext.userMessageId) failedUserIdRef.current = actionContext.userMessageId;
      restoreRequestToDraft(actionContext.latestUserText ?? '');
      showRequestStatus('I couldn’t complete that request. It’s in your draft.', 5000);
    } else showRequestStatus(`Done: ${describeAiAction(action)}`, 5000);
    void requestAiActionReply({ apiKey: actionContext.apiKey ?? apiKey, messages: actionContext.messages ?? [], context, action, result, latestUserText: actionContext.latestUserText, signal: abortRef.current?.signal }).then((reply) => {
      const responseText = reply || (result.ok ? 'The change was applied.' : result.error);
      queueSpeech(responseText, true);
      setMessages((current) => [...current, { id: crypto.randomUUID(), role: 'assistant', content: responseText }]);
    });
  };

  const cancelPendingAction = () => {
    if (pendingAction && pendingActionContext.voiceRouting) {
      appendVoiceCommandOutcome(pendingAction, pendingActionContext.userMessageId, undefined, true);
      logAppEvent('ai.voice.command.cancelled', { requestId: pendingActionContext.requestId, actionType: pendingAction.type });
      logLocalAppEvent('ai.voice.command.result_trace', { requestId: pendingActionContext.requestId, action: voiceActionForLocalTrace(pendingAction), cancelled: true });
    }
    pendingActionRef.current = null;
    onConfirmationPendingChange?.(false);
    if (pendingActionContext.voiceRouting) preserveDictation(false, pendingActionContext.latestUserText ?? '', pendingActionContext.preservedDictation ?? '');
    setPendingAction(null);
    setPendingActionContext({});
    resumeQueuedVoiceTurns();
    queueSpeech('Action cancelled.', true);
    showRequestStatus('Action cancelled.', 5000);
  };

  useLayoutEffect(() => {
    voiceConfirmationRef.current = onVoiceConfirmation;
    voiceConfirmationTokenRef.current = voiceConfirmationToken;
    pendingConfirmationCallbacksRef.current = { accept: acceptAction, cancel: cancelPendingAction };
  });

  const startEdit = (message: ChatMessage) => {
    editingDraftRef.current = { content: draft, attachments: draftAttachmentsRef.current };
    editOriginalAttachmentIdsRef.current = message.attachments?.map(({ id }) => id) ?? [];
    draftNewAttachmentIdsRef.current.clear();
    removedAttachmentIdsRef.current = [];
    setEditingMessageId(message.id);
    attachmentContextRef.current = { chatId: activeChat?.id ?? null, editingMessageId: message.id };
    setDraft(message.content);
    draftAttachmentsRef.current = message.attachments ?? [];
    draftAttachmentIdsRef.current = new Set();
    setDraftAttachments(draftAttachmentsRef.current);
    window.setTimeout(() => {
      inlineEditInputRef.current?.focus();
      inlineEditInputRef.current?.select();
    }, 0);
  };

  const selectChat = (chatId: string) => {
    setActiveChatId(chatId);
    setSwitcherOpen(false);
    resetTransientChatState(chatId);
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
    const removed = chats.find((chat) => chat.id === pendingChatDeleteId);
    void deleteChatAttachments(removed?.messages.flatMap((message) => message.attachments?.map(({ id }) => id) ?? []) ?? []);
    setChats(result.chats);
    if (wasActive) {
      setActiveChatId(result.activeChatId);
      resetTransientChatState(result.activeChatId);
    }
    setPendingChatDeleteId(null);
    setSwitcherOpen(false);
  };

  const hideErrorMessage = (messageId: string) => {
    setMessages((current) => hideChatMessage(current, messageId));
    setError(null);
  };

  const renderMessageVisuals = (message: ChatMessage) => message.visuals?.length ? <div className="mt-3 space-y-3" aria-label="AI playing examples">{message.visuals.map((visual, index) => <AiVisualCard key={`${visual.type}-${index}`} visual={visual} userActiveNotes={(chatVisualState(currentPracticeActiveNotes, message.id, index) ?? []).filter((note) => inputNotes.includes(note))} feedback={chatVisualState(practiceFeedbacks, message.id, index)} />)}</div> : null;
  const renderMessageBody = (message: ChatMessage) => {
    if (editingMessageId === message.id) return <form onSubmit={(event) => { event.preventDefault(); void send(draft); }}><AttachmentStrip attachments={draftAttachments} onRemove={removeDraftAttachment} /><Textarea ref={inlineEditInputRef} value={draft} onChange={(event) => setManualDraft(event.target.value)} onPaste={(event) => { void addAttachmentFiles([...event.clipboardData.items].filter((item) => item.kind === 'file').map((item) => item.getAsFile()).filter((file): file is File => Boolean(file))); }} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); cancelEdit(); } else if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} aria-label="Edit message input" className="min-h-20 resize-none bg-black/20" disabled={busy} /><div className="mt-2 flex justify-end gap-2"><Button type="button" variant="ghost" size="sm" onClick={() => attachmentInputRef.current?.click()} disabled={busy}><ImagePlus className="mr-1 size-4" />Add image</Button><Button type="button" variant="ghost" size="sm" onClick={cancelEdit}>Cancel</Button><Button type="submit" size="sm" disabled={busy || pendingAttachmentUploads > 0}>Save</Button></div></form>;
    if (message.parts?.length) return <AiChatParts messageId={message.id} parts={message.parts} practiceActiveNotes={currentPracticeActiveNotes} practiceFeedbacks={practiceFeedbacks} heldNotes={inputNotes} />;
    if (!message.content && !message.attachments?.length) return renderMessageVisuals(message);
    return <>{message.attachments?.length ? <AttachmentStrip attachments={message.attachments} /> : null}{message.content ? message.role === 'assistant' ? <div className="[&_a]:text-teal-200 [&_a]:underline [&_code]:rounded [&_code]:bg-black/30 [&_h1]:mb-2 [&_h1]:text-lg [&_h1]:font-semibold [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-semibold [&_li]:ml-4 [&_li]:list-disc [&_ol>li]:list-decimal [&_p]:mb-2 [&_p:last-child]:mb-0 [&_strong]:font-semibold"><Streamdown>{message.content}</Streamdown></div> : <p className="whitespace-pre-wrap break-words pr-7">{message.content}</p> : null}{renderMessageVisuals(message)}</>;
  };

  const renderHeader = () => (<div className="relative flex items-center gap-2 border-b border-white/10 bg-zinc-950/98 px-3 py-3">
      <Button type="button" variant="ghost" size="icon-sm" onClick={() => setOpen(false)} aria-label="Close AI coach" title="Close AI coach"><X /></Button>
      <div className="relative flex min-w-0 flex-1 items-center justify-center gap-1">
        {pendingChatRenameId === activeChat?.id ? <input ref={chatNameInputRef} aria-label="Chat name" className="h-8 w-[min(55vw,260px)] max-w-full min-w-0 rounded-md border border-amber-300 bg-transparent px-2 py-1 text-center font-semibold outline-none" value={chatNameDraft} onChange={(event) => setChatNameDraft(event.target.value)} onFocus={(event) => event.currentTarget.select()} onBlur={saveChatRename} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); saveChatRename(); } if (event.key === 'Escape') { event.preventDefault(); cancelChatRename(); } }} /> : <button type="button" className="max-w-full truncate rounded-md px-2 py-1 font-semibold hover:bg-white/5" onClick={() => activeChat && startChatRename(activeChat)} aria-label={`Rename chat ${activeChat?.name ?? 'New AI chat'}`}>{activeChat?.name ?? 'New AI chat'}</button>}
        <Button type="button" variant="ghost" size="icon-sm" onClick={() => setSwitcherOpen((current) => !current)} aria-label="Open chat list" aria-expanded={switcherOpen}><ChevronsUpDown /></Button>
        {switcherOpen ? <div className="absolute left-1/2 top-full z-50 mt-2 max-h-72 w-64 -translate-x-1/2 overflow-y-auto rounded-xl border border-white/10 bg-zinc-900 p-1 text-left shadow-2xl" role="menu" aria-label="Previous chats">{chats.map((chat) => <div key={chat.id} className="group flex items-center gap-1 rounded-lg hover:bg-white/10"><button type="button" role="menuitem" className="min-w-0 flex-1 truncate px-3 py-2 text-left text-sm" onClick={() => selectChat(chat.id)}><span className="mr-2">{chat.id === activeChat?.id ? '✓' : ''}</span>{chat.name}</button><button type="button" className="rounded p-2 text-muted-foreground opacity-100 hover:bg-red-300/10 hover:text-red-300 sm:opacity-0 sm:group-hover:opacity-100" onClick={() => setPendingChatDeleteId(chat.id)} aria-label={`Delete chat ${chat.name}`} title="Delete chat"><Trash2 className="size-3.5" /></button></div>)}</div> : null}
      </div>
      <Button type="button" variant="ghost" size="icon-sm" onClick={newChat} aria-label="New chat" title="New chat"><Plus /></Button>
    </div>);
  const renderMessages = () => (<div ref={messagesScrollRef} onScroll={(event) => { const element = event.currentTarget; followStreamRef.current = isChatAtBottom(element.scrollHeight, element.scrollTop, element.clientHeight); }} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 text-sm">
      {!messages.length && !queuedVoiceTurns.length ? <p className="rounded-xl border border-dashed border-white/10 p-4 text-muted-foreground">Ask me to explain a chord, build a song, or review your practice.</p> : null}
      {!apiKey ? <div className="rounded-xl border border-amber-300/20 bg-amber-300/5 p-4 text-xs"><p className="font-medium text-amber-100">Add your OpenAI API key in Settings to start coaching.</p><Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => onAction({ type: 'navigate', view: 'settings' })}>Open Settings</Button></div> : null}
      {messages.map((message) => <div key={message.id} data-testid={message.role === 'user' ? 'user-message' : 'assistant-message'} className={`group relative w-fit max-w-full text-foreground ${message.role === 'user' ? 'ml-auto' : 'mr-auto'} ${message.role === 'assistant' ? '' : message.source === 'voice' ? 'max-w-[85%] rounded-xl border border-white/10 bg-zinc-800/30 px-3 py-2' : 'max-w-[85%] rounded-xl bg-teal-300/15 px-3 py-2'}`}>
        {message.isError ? <Button type="button" variant="ghost" size="icon-sm" className="absolute right-1 top-1 text-muted-foreground hover:text-red-300" onClick={() => hideErrorMessage(message.id)} aria-label="Delete error message" title="Delete error message"><Trash2 className="size-3.5" /></Button> : null}
        {renderMessageBody(message)}
        {message.citations?.length ? <div className="mt-2 flex flex-wrap gap-1.5 border-t border-white/10 pt-2" aria-label="Search citations">{message.citations.map((citation) => <a key={citation.url} href={citation.url} target="_blank" rel="noreferrer" className="max-w-full truncate rounded border border-teal-300/20 px-1.5 py-0.5 text-[11px] text-teal-200 underline">{citation.title || citation.url}</a>)}</div> : null}
        {message.role === 'user' && editingMessageId !== message.id ? <Button type="button" variant="ghost" size="icon-sm" className="absolute bottom-1 right-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100" onClick={() => startEdit(message)} aria-label="Edit message" title="Edit message"><Pencil /></Button> : null}
      </div>)}
      {busy ? <div className="mr-4"><span aria-label="AI response loading" className="ai-thinking-indicator" aria-live="polite"><span style={{ animationDelay: '0s' }}>•</span><span style={{ animationDelay: '0.16s' }}>•</span><span style={{ animationDelay: '0.32s' }}>•</span></span></div> : null}
      {queuedVoiceTurns.map((turn, index) => <div key={turn.id} data-testid={turn.status === 'dictating' ? 'dictating-message' : 'queued-message'} className="group relative ml-auto w-fit max-w-[85%] rounded-xl border border-white/10 bg-zinc-800/30 px-3 py-2 pr-8 text-foreground">
        {turn.status === 'dictating'
          ? <output aria-label="Dictation in progress" className="ai-thinking-indicator"><span style={{ animationDelay: '0s' }}>•</span><span style={{ animationDelay: '0.16s' }}>•</span><span style={{ animationDelay: '0.32s' }}>•</span></output>
          : <><p className="whitespace-pre-wrap break-words">{turn.transcript}</p><span className="mt-1 block text-[11px] text-muted-foreground">Queued</span></>}
        <Button type="button" variant="ghost" size="icon-sm" className="absolute right-1 top-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100" onClick={() => removeQueuedVoiceTurn(turn.id, 'button')} aria-label={`Delete queued message ${index + 1}`} title="Delete queued message"><X className="size-3.5" /></Button>
      </div>)}
      {error ? <p role="alert" className="rounded-lg border border-red-300/20 bg-red-300/5 p-3 text-xs text-red-200">{error}</p> : null}
      {imagePreview ? <ImagePreviewDialog preview={imagePreview} onClose={closeImagePreview} onNavigate={(index) => setImagePreview((current) => current ? { ...current, index } : current)} /> : null}
      {pendingAction ? <dialog open className="fixed left-1/2 top-1/2 z-50 m-0 w-[min(90vw,360px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-amber-300/30 bg-zinc-900 p-3 text-xs text-foreground shadow-2xl" aria-label="Confirm AI action"><p className="font-medium">{isDestructiveAiAction(pendingAction) ? 'Confirm deletion' : 'Apply this change?'}</p><p className="mt-1 text-amber-50">{describeActionForConfirmation?.(pendingAction) ?? describeAiAction(pendingAction)}</p><div className="mt-3 flex gap-2"><Button type="button" size="sm" onClick={acceptAction}>Confirm</Button><Button type="button" size="sm" variant="outline" onClick={cancelPendingAction}>Cancel</Button></div></dialog> : null}
      {pendingChatDeleteId ? <dialog open className="fixed left-1/2 top-1/2 z-50 m-0 w-[min(90vw,360px)] -translate-x-1/2 -translate-y-1/2 rounded-xl border border-red-300/30 bg-zinc-900 p-3 text-xs text-foreground shadow-2xl" aria-label="Confirm chat deletion"><p className="font-medium">Delete this chat?</p><p className="mt-1 text-muted-foreground">Its messages will be removed from this browser.</p><div className="mt-3 flex gap-2"><Button type="button" size="sm" variant="destructive" onClick={confirmChatDelete}>Delete</Button><Button type="button" size="sm" variant="outline" onClick={() => setPendingChatDeleteId(null)}>Cancel</Button></div></dialog> : null}
    </div>);
  const renderRealtimeControl = () => aiRealtimeEnabled ? <Button type="button" variant={realtimeListening ? 'default' : 'ghost'} size="icon" className="size-9 rounded-full" onClick={() => void startRealtime()} aria-label={realtimeListening ? 'Stop real-time voice' : 'Start real-time voice'} title={realtimeListening ? 'Stop real-time voice' : 'Start real-time voice'} disabled={busy || Boolean(editingMessageId)}>{realtimeListening ? <Square /> : <Radio />}</Button> : null;
  const renderComposer = () => (<form className="p-3" onSubmit={(event) => { event.preventDefault(); const value = new FormData(event.currentTarget).get('message'); void send(typeof value === 'string' ? value : ''); }}>
      {!editingMessageId ? <AttachmentStrip attachments={draftAttachments} onRemove={removeDraftAttachment} /> : null}
      {attachmentError ? <p role="alert" className="mb-2 text-xs text-red-200">{attachmentError}</p> : null}
      <div data-testid="ai-composer-surface" className="app-input-surface rounded-xl border border-white/15 px-2.5">
      <Textarea ref={draftInputRef} data-ai-composer name="message" rows={3} className="max-h-40 min-h-16 min-w-0 resize-none border-0 !bg-transparent px-0 py-2 text-sm shadow-none focus-visible:border-transparent focus-visible:!bg-transparent focus-visible:ring-0 focus-visible:outline-none dark:!bg-transparent" value={editingMessageId ? '' : draft} onChange={(event) => setManualDraft(event.target.value)} onPaste={(event) => { void addAttachmentFiles([...event.clipboardData.items].filter((item) => item.kind === 'file').map((item) => item.getAsFile()).filter((file): file is File => Boolean(file))); }} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} placeholder="Ask your coach…" aria-label="Message AI coach" disabled={Boolean(editingMessageId)} />
        <input ref={attachmentInputRef} className="hidden" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple onChange={(event) => { void addAttachmentFiles([...event.target.files ?? []]); event.currentTarget.value = ''; }} />
        <div className="flex items-center gap-1 pb-1">
          <Button type="button" variant="ghost" size="icon" className="size-9 rounded-full" onClick={() => attachmentInputRef.current?.click()} aria-label="Attach images" title="Attach images" disabled={busy || pendingAttachmentUploads > 0}><ImagePlus /></Button>
          <div className="flex-1" />
          {renderRealtimeControl()}
          <VoiceInputButton state={voiceInputState} level={micInputLevel} transcribing={pendingTranscriptions > 0} onClick={transcribe} disabled={(busy && !listening) || Boolean(editingMessageId)} />
          {canStopRequestFromComposer
            ? <Button type="button" variant="ghost" size="icon" className="size-9 rounded-full" onClick={() => abortRef.current?.abort()} aria-label="Stop AI request" title="Stop AI request"><Square /></Button>
            : <Button className="size-9 rounded-full" disabled={(busy && !canSubmitChat(draft, draftAttachments)) || (voiceActive && !busy) || pendingAttachmentUploads > 0} type="submit" size="icon" aria-label="Send message" title="Send message"><Send /></Button>}
        </div>
      </div>
      {autoSendPending ? <p className="mt-2 text-right text-xs text-muted-foreground" aria-live="polite">Sending dictated message soon…</p> : null}
      <output className="sr-only" aria-live="polite">{requestStatus}</output>
    </form>);

  const renderShell = () => {
    if (!open) return <>
      <Button type="button" variant="outline" size="icon" className="fixed bottom-[calc(var(--global-piano-dock-height)_+_1rem)] right-5 z-40 size-12 rounded-full border-primary/40 !bg-primary !text-primary-foreground shadow-xl hover:!bg-primary/90" onClick={() => setOpen(true)} aria-label={`${listening ? 'Open AI coach. Dictation is active.' : 'Open AI coach'}${busy ? ' AI coach is working.' : ''}`} title={listening ? 'Open AI coach. Dictation is active.' : 'Open AI coach'}><MessageCircle className={listening ? 'size-4' : undefined} />{listening ? <Mic className="size-3.5" aria-hidden="true" /> : null}{busy ? <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 size-3 animate-spin rounded-full border-2 border-amber-200 border-t-transparent" /> : null}</Button>
    </>;

    return <>
     <aside className="fixed inset-x-0 top-0 bottom-[var(--global-piano-dock-height)] z-40 flex w-full flex-col border-l border-teal-300/20 bg-zinc-950/98 shadow-2xl lg:top-0 lg:right-0 lg:left-auto lg:w-[var(--ai-pane-width)] lg:max-w-[var(--ai-pane-max-width)] lg:rounded-none" style={{ '--ai-pane-width': `${paneWidth}px`, '--ai-pane-max-width': `calc(100vw - ${leftBoundary}px)` } as CSSProperties} aria-label="AI coach" data-chat-hydrated={storageHydrated ? 'true' : 'false'} aria-busy={!storageHydrated || busy}>
       {chatSaveFailed ? <div role="alert" className="flex items-center justify-between gap-2 border-b border-amber-300/20 px-3 py-2 text-xs text-amber-100"><span>Your latest chat changes could not sync.</span><Button type="button" size="sm" variant="outline" onClick={() => { const client = getSupabase(); const savedChats = persistableChats(chats); void client?.auth.getUser().then(({ data: result }) => result.user ? enqueueAccountChatSave(client, result.user.id, savedChats).then(() => { setChatSaveFailed(false); void writeBrowserChats([]); }).catch((error: unknown) => { if (error instanceof AccountSnapshotConflictError) reportAccountChatConflict(result.user!.id, savedChats); else reportAppError(error, { feature: 'persistence', operation: 'save', stage: 'chat-retry' }); }) : undefined); }}>Retry chat sync</Button></div> : null}
      {renderHeader()}
      <button type="button" aria-label="Resize AI coach" className="pointer-events-none absolute bottom-0 left-0 top-0 z-50 block w-2 cursor-col-resize border-0 bg-transparent lg:pointer-events-auto" onPointerDown={startResize} />
      {renderMessages()}
      {renderComposer()}
    </aside>
    </>;
  };
  return renderShell();
}
