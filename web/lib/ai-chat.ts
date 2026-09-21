import type { ChatAttachment } from './ai-attachments';

export type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Array<{ url: string; title?: string }>;
  visuals?: import('./ai-visuals').AiVisual[];
  attachments?: ChatAttachment[];
  isError?: boolean;
  failed?: boolean;
  hidden?: boolean;
};

export type ChatConversation = {
  id: string;
  name: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
};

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
  return chats.map((chat) => chat.id === chatId ? { ...chat, name: trimmedName } : chat);
};

export const resizeChatPane = (viewportWidth: number, leftBoundary: number, requestedWidth: number, minimumWidth = 360) => {
  const maximumWidth = Math.max(minimumWidth, viewportWidth - leftBoundary - 16);
  return Math.min(Math.max(requestedWidth, minimumWidth), maximumWidth);
};

export const isChatAtBottom = (scrollHeight: number, scrollTop: number, clientHeight: number, threshold = 24) =>
  scrollHeight - scrollTop - clientHeight <= threshold;
