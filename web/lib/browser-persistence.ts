import type { AccountData } from './account-persistence';

const databaseName = 'breezypiano-browser-data';
const databaseVersion = 3;
const credentialKey = 'breezypiano-browser-credentials';
const pendingAccountKey = 'breezypiano-pending-account-snapshot';
const pendingSnapshotStore = 'pendingAccountSnapshots';
const initializedCollectionStore = 'initializedCollections';
const stores = ['pinnedChords', 'songs', 'songGroups', 'guidedResults', 'chats', 'memories', 'settings', 'credentials'] as const;
type StoreName = typeof stores[number];
const domainStores = stores.filter((store) => store !== 'credentials');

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
    if (!request.result.objectStoreNames.contains(pendingSnapshotStore)) request.result.createObjectStore(pendingSnapshotStore, { keyPath: 'id' });
    if (!request.result.objectStoreNames.contains(initializedCollectionStore)) request.result.createObjectStore(initializedCollectionStore, { keyPath: 'id' });
  };
});

const parseLegacy = (key: string, fallback: unknown) => {
  try { return JSON.parse(window.localStorage.getItem(key) ?? JSON.stringify(fallback)) as unknown; } catch { return fallback; }
};

const asArray = (value: unknown) => Array.isArray(value) ? value : [];
const asObject = (value: unknown) => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const localCredentials = () => asObject(parseLegacy(credentialKey, {}));

export const mergeIndexedBrowserData = (indexed: AccountData, legacy: AccountData, credentials: Record<string, unknown>, initialized: readonly string[] = []): AccountData => {
  const complete = new Set(initialized);
  const collection = <K extends Exclude<keyof AccountData, 'settings' | 'activityEventCount' | 'accountRevision'>>(key: K) =>
    complete.has(key) || indexed[key].length > 0 ? indexed[key] : legacy[key];
  return {
    pinnedChords: collection('pinnedChords'),
    songs: collection('songs'),
    songGroups: collection('songGroups'),
    guidedResults: collection('guidedResults'),
    chats: collection('chats'),
    memories: collection('memories'),
    settings: { ...(complete.has('settings') ? {} : legacy.settings), ...indexed.settings, ...credentials },
  };
};

export const initializedBrowserCollectionsForWrite = (includeChats: boolean) =>
  domainStores.filter((store) => store !== 'chats' || includeChats);

export const persistPendingSnapshot = async (writeIndexed: () => Promise<void>, writeFallback: () => Promise<void>): Promise<boolean> => {
  try { await writeIndexed(); return true; } catch {
    try { await writeFallback(); return true; } catch { return false; }
  }
};

export const readLegacyBrowserData = (): AccountData => {
  const chatValue = asObject(parseLegacy(legacyKeys.chats, {}));
  return {
    pinnedChords: asArray(parseLegacy(legacyKeys.pinnedChords, [])),
    songs: asArray(parseLegacy(legacyKeys.songs, [])),
    songGroups: asArray(parseLegacy(legacyKeys.songGroups, [])),
    guidedResults: asArray(parseLegacy(legacyKeys.guidedResults, [])),
    chats: asArray(chatValue.chats ?? parseLegacy(legacyKeys.chats, [])),
    memories: asArray(parseLegacy(legacyKeys.memories, [])),
    settings: { ...asObject(parseLegacy(legacyKeys.settings, {})), ...localCredentials() },
  };
};

const keyed = (store: StoreName, value: unknown, index: number) => {
  if (store === 'settings') return { id: 'settings', value: asObject(value) };
  if (store === 'credentials') return { id: 'credentials', value: asObject(value) };
  if (store === 'pinnedChords') return { id: String(value), value };
  const id = value && typeof value === 'object' && typeof (value as { id?: unknown }).id === 'string'
    ? (value as { id: string }).id
    : `${store}-${index}`;
  return { id, value, ...(store === 'songs' ? { position: index } : {}) };
};

export const readBrowserData = async (): Promise<AccountData> => {
  if (!available()) return readLegacyBrowserData();
  let database: IDBDatabase;
  try { database = await openDatabase(); } catch { return readLegacyBrowserData(); }
  try {
    const transaction = database.transaction([...stores, initializedCollectionStore], 'readonly');
    const read = (store: StoreName) => new Promise<unknown[]>((resolve, reject) => {
      const request = transaction.objectStore(store).getAll();
      request.onsuccess = () => {
        const records = request.result as Array<{ value: unknown; position?: number }>;
        if (store === 'songs') records.sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity));
        resolve(records.map((record) => record.value));
      };
      request.onerror = () => reject(request.error ?? new Error(`Could not read ${store}.`));
    });
    const initializedRead = new Promise<string[]>((resolve, reject) => {
      const request = transaction.objectStore(initializedCollectionStore).getAll();
      request.onsuccess = () => resolve(request.result.map((record: { id: string }) => record.id));
      request.onerror = () => reject(request.error ?? new Error('Could not read initialized browser collections.'));
    });
    const [pinnedChords, songs, songGroups, guidedResults, chats, memories, settings, credentials] = await Promise.all(stores.map((store) => read(store)));
    const initialized = await initializedRead;
    const browserData = { pinnedChords, songs, songGroups, guidedResults, chats, memories, settings: { ...asObject(settings[0]), ...asObject(credentials[0]) } };
    const legacyData = readLegacyBrowserData();
    return mergeIndexedBrowserData(browserData, legacyData, localCredentials(), initialized);
  } catch { return readLegacyBrowserData();
  } finally { database.close(); }
};

type BrowserDataWrite = Omit<AccountData, 'chats'> & { chats?: unknown[] };

export const writeBrowserData = async (data: BrowserDataWrite) => {
  if (!available()) return;
  const database = await openDatabase();
  try {
    const transaction = database.transaction([...stores, initializedCollectionStore], 'readwrite');
    const initializedCollections = transaction.objectStore(initializedCollectionStore);
    initializedCollections.clear();
    initializedBrowserCollectionsForWrite(data.chats !== undefined).forEach((store) => initializedCollections.put({ id: store }));
    const localSettings = data.settings as Record<string, unknown>;
    const values: Partial<Record<StoreName, unknown>> = { ...data, credentials: {
      openAiKey: localSettings.openAiKey,
      selectedMidiInputId: localSettings.selectedMidiInputId,
      selectedMidiOutputId: localSettings.selectedMidiOutputId,
    } };
    for (const store of stores) {
      if (store === 'chats' && data.chats === undefined) continue;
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

export const restoreBrowserData = async (data: BrowserDataWrite) => {
  const legacyValues = [
    [legacyKeys.pinnedChords, data.pinnedChords],
    [legacyKeys.songs, data.songs],
    [legacyKeys.songGroups, data.songGroups],
    [legacyKeys.guidedResults, data.guidedResults],
    [legacyKeys.chats, data.chats ?? []],
    [legacyKeys.memories, data.memories],
    [legacyKeys.settings, data.settings],
  ] as const;
  let failure: unknown;
  try {
    for (const [key, value] of legacyValues) window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) { failure = error; }
  try { await writeBrowserData(data); } catch (error) { failure ??= error; }
  if (failure) throw failure;
};

export const writeBrowserChats = async (chats: unknown[]) => {
  if (!available()) return;
  const database = await openDatabase();
  try {
    const transaction = database.transaction(['chats', initializedCollectionStore], 'readwrite');
    const objectStore = transaction.objectStore('chats');
    objectStore.clear();
    chats.forEach((chat, index) => objectStore.put(keyed('chats', chat, index)));
    transaction.objectStore(initializedCollectionStore).put({ id: 'chats' });
    await new Promise<void>((resolve, reject) => {
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Could not write browser chats.'));
    });
  } finally { database.close(); }
};

export const cleanupBrowserBackends = async (clearIndexedDb: () => Promise<void>, clearLegacy: () => Promise<void> | void) => {
  let failure: unknown;
  try { await clearIndexedDb(); } catch (error) { failure = error; }
  try { await clearLegacy(); } catch (error) { failure ??= error; }
  if (failure) throw failure;
};

export const clearBrowserPersistence = async () => {
  await cleanupBrowserBackends(
    async () => {
      if (!available()) return;
      const database = await openDatabase();
      try {
        const transaction = database.transaction([...domainStores, initializedCollectionStore], 'readwrite');
        for (const store of domainStores) transaction.objectStore(store).clear();
        transaction.objectStore(initializedCollectionStore).clear();
        await new Promise<void>((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error ?? new Error('Could not clear browser data.'));
        });
      } finally { database.close(); }
    },
    () => { for (const key of Object.values(legacyKeys)) window.localStorage.removeItem(key); },
  );
};

export const writeBrowserCredentials = (credentials: Record<string, unknown>) => {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(credentialKey, JSON.stringify({ ...localCredentials(), ...credentials }));
};

const pendingKeyForUser = (userId: string) => `${pendingAccountKey}:${encodeURIComponent(userId)}`;
export const writePendingAccountSnapshot = async (userId: string, data: AccountData): Promise<boolean> => {
  if (typeof window === 'undefined') return false;
  const key = pendingKeyForUser(userId);
  return persistPendingSnapshot(async () => {
    if (!available()) throw new Error('IndexedDB is unavailable.');
    const database = await openDatabase();
    try {
      const transaction = database.transaction([pendingSnapshotStore], 'readwrite');
      transaction.objectStore(pendingSnapshotStore).put({ id: userId, value: data });
      await new Promise<void>((resolve, reject) => {
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error ?? new Error('Could not write the pending account snapshot.'));
      });
      try { window.localStorage.removeItem(key); } catch { /* IndexedDB is the authoritative copy. */ }
    } finally { database.close(); }
  }, async () => { window.localStorage.setItem(key, JSON.stringify(data)); });
};

export const readPendingAccountSnapshot = async (userId: string): Promise<AccountData | null> => {
  if (typeof window === 'undefined') return null;
  if (available()) {
    try {
      const database = await openDatabase();
      try {
        const transaction = database.transaction([pendingSnapshotStore], 'readonly');
        const value = await new Promise<AccountData | null>((resolve, reject) => {
          const request = transaction.objectStore(pendingSnapshotStore).get(userId);
          request.onsuccess = () => resolve(request.result?.value ?? null);
          request.onerror = () => reject(request.error ?? new Error('Could not read the pending account snapshot.'));
        });
        if (value && Array.isArray(value.songs)) return value;
      } finally { database.close(); }
    } catch { /* Try the older localStorage copy below. */ }
  }
  try {
    const value = JSON.parse(window.localStorage.getItem(pendingKeyForUser(userId)) ?? 'null') as AccountData | null;
    if (value && Array.isArray(value.songs)) {
      await writePendingAccountSnapshot(userId, value);
      return value;
    }
  } catch { /* Storage may be unavailable or over quota. */ }
  return null;
};

export const clearPendingAccountSnapshot = async (userId: string) => {
  if (typeof window === 'undefined') return;
  let failure: unknown;
  if (available()) {
    try {
      const database = await openDatabase();
      try {
        const transaction = database.transaction([pendingSnapshotStore], 'readwrite');
        transaction.objectStore(pendingSnapshotStore).delete(userId);
        await new Promise<void>((resolve, reject) => {
          transaction.oncomplete = () => resolve();
          transaction.onerror = () => reject(transaction.error ?? new Error('Could not clear the pending account snapshot.'));
        });
      } finally { database.close(); }
    } catch (error) { failure = error; }
  }
  try { window.localStorage.removeItem(pendingKeyForUser(userId)); } catch (error) { failure ??= error; }
  if (failure) throw failure;
};

export const browserPersistenceStores = stores;
