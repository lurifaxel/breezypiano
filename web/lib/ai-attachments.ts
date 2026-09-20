export type ChatAttachment = {
  id: string;
  name: string;
  type: string;
  size: number;
  width?: number;
  height?: number;
};

export const MAX_CHAT_ATTACHMENTS = 4;
export const MAX_CHAT_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_CHAT_REQUEST_IMAGE_BYTES = 3 * 1024 * 1024;
export const CHAT_IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;

const databaseName = 'breezypiano-ai-attachments';
const storeName = 'images';

export const validateImageAttachment = (file: Pick<File, 'name' | 'type' | 'size'>, count = 0) => {
  if (!CHAT_IMAGE_TYPES.includes(file.type as typeof CHAT_IMAGE_TYPES[number])) return { ok: false as const, error: 'Use a PNG, JPEG, WebP, or GIF image.' };
  if (file.size > MAX_CHAT_ATTACHMENT_BYTES) return { ok: false as const, error: 'Images must be 10 MB or smaller.' };
  if (count >= MAX_CHAT_ATTACHMENTS) return { ok: false as const, error: 'You can attach up to four images per message.' };
  return { ok: true as const, attachment: { id: crypto.randomUUID(), name: file.name || 'Image', type: file.type, size: file.size } satisfies ChatAttachment };
};

export const canSubmitChat = (content: string, attachments: ChatAttachment[]) => Boolean(content.trim() || attachments.length);

export const canAcceptAttachment = (currentCount: number, pendingCount: number) => currentCount + pendingCount < MAX_CHAT_ATTACHMENTS;

const openDatabase = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open(databaseName, 1);
  request.onupgradeneeded = () => request.result.createObjectStore(storeName);
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

export const storeChatAttachment = async (attachment: ChatAttachment, file: Blob) => {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const request = database.transaction(storeName, 'readwrite').objectStore(storeName).put(file, attachment.id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
  database.close();
};

export const readChatAttachment = async (id: string) => {
  const database = await openDatabase();
  const file = await new Promise<Blob | undefined>((resolve, reject) => {
    const request = database.transaction(storeName, 'readonly').objectStore(storeName).get(id);
    request.onsuccess = () => resolve(request.result as Blob | undefined);
    request.onerror = () => reject(request.error);
  });
  database.close();
  return file ?? null;
};

export const deleteChatAttachments = async (ids: string[]) => {
  if (!ids.length || typeof indexedDB === 'undefined') return;
  const database = await openDatabase();
  await Promise.all(ids.map((id) => new Promise<void>((resolve, reject) => {
    const request = database.transaction(storeName, 'readwrite').objectStore(storeName).delete(id);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  })));
  database.close();
};

export const blobToDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === 'string') resolve(reader.result);
    else reject(new Error('The attachment could not be read.'));
  };
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(blob);
});
