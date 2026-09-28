import type { ChatAttachment } from './ai-attachments';
import { validateAiVisual, type AiVisual } from './ai-visuals.ts';

export const transcriptionRetryMessage = "I didn't quite catch that. Please try again.";

export const getChatScrollTop = (
  command: 'top' | 'up' | 'down' | 'bottom',
  { scrollTop, scrollHeight, clientHeight }: { scrollTop: number; scrollHeight: number; clientHeight: number },
) => {
  const max = Math.max(0, scrollHeight - clientHeight);
  if (command === 'top') return 0;
  if (command === 'bottom') return max;
  const page = clientHeight * 0.8;
  return Math.max(0, Math.min(max, scrollTop + (command === 'up' ? -page : page)));
};

export type AiChatPart = { type: 'text'; text: string } | { type: 'visual'; visual: AiVisual };

export const orderAiChatParts = (output: Array<{ type?: string; name?: string; arguments?: string; content?: Array<{ type?: string; text?: string }> }>): AiChatPart[] => {
  const parts: AiChatPart[] = [];
  for (const item of output) {
    if (item.type === 'message') {
      for (const part of item.content ?? []) if (part.type === 'output_text' && part.text) parts.push({ type: 'text', text: part.text });
      continue;
    }
    if (item.type !== 'function_call' || (item.name !== 'show_chord' && item.name !== 'show_sequence') || !item.arguments) continue;
    try {
      const visual = validateAiVisual({ type: item.name === 'show_chord' ? 'chord' : 'sequence', ...JSON.parse(item.arguments) });
      if (visual) parts.push({ type: 'visual', visual });
    } catch { /* Ignore malformed visual calls. */ }
  }
  return parts;
};

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Array<{ url: string; title?: string }>;
  visuals?: import('./ai-visuals').AiVisual[];
  parts?: AiChatPart[];
  attachments?: ChatAttachment[];
  isError?: boolean;
  failed?: boolean;
  hidden?: boolean;
  source?: 'voice';
  showInChat?: boolean;
  excludedFromContext?: boolean;
  activityFrom?: number | null;
  activityThrough?: number;
};

export const createVoiceTranscript = (content: string, id: string): ChatMessage => ({ id, role: 'user', content, source: 'voice' });

export const getVisibleChatMessages = (messages: ChatMessage[], showVoiceTranscripts = false) =>
  messages.filter((message) => !message.hidden && (showVoiceTranscripts || message.source !== 'voice' || message.showInChat));

export const showVoiceCommandInChat = (messages: ChatMessage[], messageId: string) =>
  messages.map((message) => message.id === messageId && message.source === 'voice' ? { ...message, showInChat: true } : message);

export const appendVoiceCommandResult = (messages: ChatMessage[], userMessageId: string, result: ChatMessage) => [
  ...showVoiceCommandInChat(messages, userMessageId),
  result,
];

export const getChatContextMessages = (messages: ChatMessage[]) => messages.filter((message) => !message.excludedFromContext);

export const createVoiceReply = (message: Omit<ChatMessage, 'role'>) =>
  message.content || message.visuals?.length || message.parts?.length
    ? { ...message, role: 'assistant' as const }
    : null;

export const hasAiResponseOutput = (output: { text?: string; action?: unknown; visuals?: unknown[]; parts?: unknown[]; preservedDictation?: string }) =>
  Boolean(output.text || output.action || output.visuals?.length || output.parts?.length || output.preservedDictation);

export type ChatConversation = {
  id: string;
  name: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  activityCursor?: number;
  ephemeral?: boolean;
};

const isEphemeralChat = (chat: unknown) => Boolean(chat && typeof chat === 'object' && (chat as { ephemeral?: boolean }).ephemeral === true);
const isLegacyDefaultChat = (chat: unknown) => Boolean(chat && typeof chat === 'object'
  && (chat as Partial<ChatConversation>).ephemeral === undefined
  && (chat as Partial<ChatConversation>).name === 'New AI chat'
  && (chat as Partial<ChatConversation>).messages?.length === 0);
export const persistableChats = <T>(chats: T[]) => chats.filter((chat) => !isEphemeralChat(chat));
export const migrateLegacyBrowserChats = <T extends object>(chats: T[]): Array<T & { ephemeral?: boolean }> => {
  const legacy = chats.length === 1 ? chats[0] as Partial<ChatConversation> | undefined : undefined;
  if (legacy && isLegacyDefaultChat(legacy)) {
    return [{ ...legacy, ephemeral: true } as T & { ephemeral: boolean }];
  }
  return chats;
};
export const browserImportableChats = <T>(chats: T[]) => chats.length === 1 && isLegacyDefaultChat(chats[0]) ? [] : persistableChats(chats);
export const updateChatMessages = (chats: ChatConversation[], chatId: string, update: (messages: ChatMessage[]) => ChatMessage[]) => chats.map((chat) => {
  if (chat.id !== chatId) return chat;
  const { ephemeral: _ephemeral, ...updated } = chat;
  return { ...updated, ...(chat.ephemeral !== undefined ? { ephemeral: false } : {}), messages: update(chat.messages), updatedAt: Date.now() };
});

export const getVoiceChatExamples = (messages: ChatMessage[]) => {
  let index = 0;
  return messages.flatMap((message) => {
    if (message.role !== 'assistant' || message.hidden) return [];
    const visuals = message.parts?.length
      ? message.parts.flatMap((part) => part.type === 'visual' ? [part.visual] : [])
      : message.visuals ?? [];
    return visuals.map((visual) => {
      const currentIndex = index++;
      return {
        index: currentIndex,
        label: (visual.type === 'sequence' ? visual.name || visual.description : visual.description)
          ?.replace(/[\r\n\t]+/g, ' ').slice(0, 120)
          || (visual.type === 'chord' ? `${visual.chord} chord` : `Piano exercise ${currentIndex + 1}`),
      };
    });
  });
};

export const chatVisualKey = (messageId: string, visualIndex: number) => `${messageId}-${visualIndex}`;
export const chatVisualState = <T,>(state: Record<string, T>, messageId: string, visualIndex: number) =>
  state[chatVisualKey(messageId, visualIndex)];

export type ActivityTurnWindow = { from: number | null; through: number };

export const activityIntervalForTurn = (
  chat: Pick<ChatConversation, 'activityCursor'> | null | undefined,
  previousTurn: ActivityTurnWindow | null | undefined,
  through: number,
): ActivityTurnWindow => previousTurn
  ? previousTurn
  : { from: chat?.activityCursor ?? null, through };

export const advanceActivityCursor = <T extends ChatConversation>(chat: T, through: number, succeeded: boolean): T =>
  succeeded ? { ...chat, activityCursor: Math.max(chat.activityCursor ?? 0, through) } : chat;

export const getUnreferencedAttachmentIds = (ids: string[], chats: ChatConversation[]) => {
  const referenced = new Set(chats.flatMap((chat) => chat.messages.flatMap((message) => message.attachments?.map(({ id }) => id) ?? [])));
  return ids.filter((id) => !referenced.has(id));
};

export const isAttachmentUploadCurrent = (origin: { chatId: string | null; editingMessageId: string | null }, current: { chatId: string | null; editingMessageId: string | null }) =>
  origin.chatId === current.chatId && origin.editingMessageId === current.editingMessageId;

export const shouldCommitAttachmentBatch = (origin: { chatId: string | null; editingMessageId: string | null }, current: { chatId: string | null; editingMessageId: string | null }, attachments: ChatAttachment[]) =>
  attachments.length > 0 && isAttachmentUploadCurrent(origin, current);

export const isImagePreviewReady = (loadedAttachmentId: string, attachmentId: string, source: string) => loadedAttachmentId === attachmentId && Boolean(source);

export const resetEditAttachmentState = (state: { original: string[]; removed: string[]; discarded: string[] }) => ({ ...state, original: [], removed: [], discarded: [] });

export const editChatFromMessage = (messages: ChatMessage[], messageId: string, content: string, attachments?: ChatAttachment[]) => {
  const index = messages.findIndex((message) => message.id === messageId);
  if (index < 0 || messages[index]?.role !== 'user') return messages;
  const { citations: _citations, ...editedMessage } = messages[index];
  return [...messages.slice(0, index), { ...editedMessage, content, ...(attachments ? { attachments } : {}) }];
};

export const hideChatMessage = (messages: ChatMessage[], messageId: string) => messages.map((message) => message.id === messageId ? { ...message, hidden: true } : message);

export const removeChat = (chats: ChatConversation[], chatId: string) => {
  const remaining = chats.filter((chat) => chat.id !== chatId);
  return {
    chats: remaining,
    activeChatId: remaining[0]?.id ?? null,
  };
};

export const renameChat = (chats: ChatConversation[], chatId: string, name: string) => {
  const trimmedName = name.trim();
  if (!trimmedName) return chats;
  return chats.map((chat) => {
    if (chat.id !== chatId) return chat;
    const { ephemeral: _ephemeral, ...renamed } = chat;
    return { ...renamed, ...(chat.ephemeral !== undefined ? { ephemeral: false } : {}), name: trimmedName };
  });
};

export const resizeChatPane = (viewportWidth: number, leftBoundary: number, requestedWidth: number, minimumWidth = 360) => {
  const maximumWidth = Math.max(0, viewportWidth - leftBoundary - 16);
  const minimumAvailableWidth = Math.min(minimumWidth, maximumWidth);
  return Math.min(Math.max(requestedWidth, minimumAvailableWidth), maximumWidth);
};

export const isChatAtBottom = (scrollHeight: number, scrollTop: number, clientHeight: number, threshold = 24) =>
  scrollHeight - scrollTop - clientHeight <= threshold;
