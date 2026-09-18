import type { AccountData } from './account-persistence';

const databaseName = 'breezypiano-browser-data';
const databaseVersion = 1;
const stores = ['pinnedChords', 'songs', 'songGroups', 'guidedResults', 'chats', 'memories', 'settings', 'credentials'] as const;
type StoreName = typeof stores[number];

const legacyKeys = {
  pinnedChords: 'breezypiano-pinned-chords',
  songs: 'breezypiano-songs',
  songGroups: 'breezypiano-song-groups',
  guidedResults: 'breezypiano-guided-results',
  chats: 'breezypiano-ai-chat',
  memories: 'breezypiano-ai-memory',
  settings: 'breezypiano-settings',
} as const;

const available = () => typeof window !== 'undefined' && 'indexedDB' in window;

const openDatabase = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = window.indexedDB.open(databaseName, databaseVersion);
  request.onerror = () => reject(request.error ?? new Error('IndexedDB could not be opened.'));
  request.onsuccess = () => resolve(request.result);
  request.onupgradeneeded = () => {
    for (const store of stores) {
      if (!request.result.objectStoreNames.contains(store)) request.result.createObjectStore(store, { keyPath: 'id' });
    }
  };
});

const parseLegacy = (key: string, fallback: unknown) => {
  try { return JSON.parse(window.localStorage.getItem(key) ?? JSON.stringify(fallback)) as unknown; } catch { return fallback; }
};

const asArray = (value: unknown) => Array.isArray(value) ? value : [];
const asObject = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const hasLegacyDomainData = () => [legacyKeys.pinnedChords, legacyKeys.songs, legacyKeys.songGroups, legacyKeys.guidedResults, legacyKeys.chats, legacyKeys.memories]
  .some((key) => asArray(key === legacyKeys.chats ? asObject(parseLegacy(key, {})).chats : parseLegacy(key, [])).length > 0);

export const readLegacyBrowserData = (): AccountData => {
  const chatValue = asObject(parseLegacy(legacyKeys.chats, {}));
  return {
    pinnedChords: asArray(parseLegacy(legacyKeys.pinnedChords, [])),
    songs: asArray(parseLegacy(legacyKeys.songs, [])),
    songGroups: asArray(parseLegacy(legacyKeys.songGroups, [])),
    guidedResults: asArray(parseLegacy(legacyKeys.guidedResults, [])),
    chats: asArray(chatValue.chats ?? parseLegacy(legacyKeys.chats, [])),
    memories: asArray(parseLegacy(legacyKeys.memories, [])),
    settings: asObject(parseLegacy(legacyKeys.settings, {})),
  };
};

const keyed = (store: StoreName, value: unknown, index: number) => {
  if (store === 'settings') return { id: 'settings', value: asObject(value) };
  if (store === 'credentials') return { id: 'credentials', value: asObject(value) };
  if (store === 'pinnedChords') return { id: String(value), value };
  const id = value && typeof value === 'object' && typeof (value as { id?: unknown }).id === 'string'
    ? (value as { id: string }).id
    : `${store}-${index}`;
  return { id, value };
};

export const readBrowserData = async (): Promise<AccountData> => {
  if (!available()) return readLegacyBrowserData();
  const database = await openDatabase();
  try {
    const transaction = database.transaction(stores, 'readonly');
    const read = (store: StoreName) => new Promise<unknown[]>((resolve, reject) => {
      const request = transaction.objectStore(store).getAll();
      request.onsuccess = () => resolve(request.result.map((record: { value: unknown }) => record.value));
      request.onerror = () => reject(request.error ?? new Error(`Could not read ${store}.`));
    });
    const [pinnedChords, songs, songGroups, guidedResults, chats, memories, settings, credentials] = await Promise.all(stores.map((store) => read(store)));
    const browserData = { pinnedChords, songs, songGroups, guidedResults, chats, memories, settings: { ...asObject(settings[0]), ...asObject(credentials[0]) } };
    const hasIndexedData = [pinnedChords, songs, songGroups, guidedResults, chats, memories].some((items) => items.length > 0)
      || Object.keys(browserData.settings).length > 0;
    return hasLegacyDomainData() ? readLegacyBrowserData() : hasIndexedData ? browserData : readLegacyBrowserData();
  } finally { database.close(); }
};

export const writeBrowserData = async (data: AccountData) => {
  if (!available()) return;
  const database = await openDatabase();
  try {
    const transaction = database.transaction(stores, 'readwrite');
    const values: Record<StoreName, unknown> = { ...data, credentials: { openAiKey: data.settings.openAiKey } };
    for (const store of stores) {
      const objectStore = transaction.objectStore(store);
      objectStore.clear();
      const value = values[store];
      if (store === 'settings' || store === 'credentials') objectStore.put(keyed(store, value, 0));
      else asArray(value).forEach((item, index) => objectStore.put(keyed(store, item, index)));
    }
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Could not write browser data.'));
    });
  } finally { database.close(); }
};

export const clearBrowserPersistence = async () => {
  if (available()) {
    const database = await openDatabase();
    try {
      const transaction = database.transaction(stores.filter((store) => store !== 'credentials'), 'readwrite');
      for (const store of stores) if (store !== 'credentials') transaction.objectStore(store).clear();
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error('Could not clear browser data.'));
      });
    } finally { database.close(); }
  }
  for (const key of Object.values(legacyKeys)) window.localStorage.removeItem(key);
};

export const browserPersistenceStores = stores;
