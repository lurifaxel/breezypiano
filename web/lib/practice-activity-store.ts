import type { SupabaseClient } from '@supabase/supabase-js';
import { queryPracticeActivity, type ActivityQuery, type PracticeActivityEvent } from './practice-activity.ts';

type StoredEvent = PracticeActivityEvent & { key: string; scope: string; synced: boolean };
const databaseName = 'breezypiano-practice-activity';
const storeName = 'events';
const localScope = 'local';
const accountScope = (userId: string) => `account:${userId}`;
let databasePromise: Promise<IDBDatabase> | null = null;
const accountActivity = new Map<string, PracticeActivityEvent[]>();
const loadedAccountActivity = new Set<string>();

const openDatabase = () => {
  if (databasePromise) return databasePromise;
  databasePromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (database.objectStoreNames.contains(storeName)) return;
      const store = database.createObjectStore(storeName, { keyPath: 'key' });
      store.createIndex('scope', 'scope');
      store.createIndex('scope-time', ['scope', 'occurredAt']);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Practice activity storage is unavailable.'));
  }).catch((error: unknown) => {
    databasePromise = null;
    throw error;
  });
  return databasePromise!;
};

const storedKey = (scope: string, id: string) => `${scope}:${id}`;
const toEvents = (events: StoredEvent[]) => events.map(({ key: _key, scope: _scope, synced: _synced, ...event }) => event);
const mergeEvents = (...groups: PracticeActivityEvent[][]) => [...new Map(groups.flat().map((event) => [event.id, event])).values()]
  .sort((left, right) => left.occurredAt - right.occurredAt);

const allStoredEvents = async (scope: string): Promise<StoredEvent[]> => {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const request = database.transaction(storeName).objectStore(storeName).index('scope').getAll(scope);
    request.onsuccess = () => resolve((request.result as StoredEvent[]).sort((left, right) => left.occurredAt - right.occurredAt));
    request.onerror = () => reject(request.error ?? new Error('Could not read practice activity.'));
  });
};

const writeStoredEvents = async (events: StoredEvent[]) => {
  if (!events.length) return;
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    events.forEach((event) => store.put(event));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Could not save practice activity.'));
  });
};

const deleteStoredEvents = async (scope: string, ids?: Set<string>) => {
  const database = await openDatabase();
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite');
    const request = transaction.objectStore(storeName).index('scope').openCursor(scope);
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      if (!ids || ids.has((cursor.value as StoredEvent).id)) cursor.delete();
      cursor.continue();
    };
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Could not clear practice activity.'));
  });
};

const readRemoteEvents = async (client: SupabaseClient, userId: string) => {
  const events: PracticeActivityEvent[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await client.from('practice_activity_events')
      .select('event')
      .eq('user_id', userId)
      .order('occurred_at', { ascending: true })
      .range(offset, offset + 499);
    if (error) throw error;
    events.push(...(data ?? []).map((row) => row.event as PracticeActivityEvent));
    if ((data ?? []).length < 500) return events;
  }
};

export const appendPracticeActivity = async (event: PracticeActivityEvent, userId?: string | null) => {
  const scope = userId ? accountScope(userId) : localScope;
  await writeStoredEvents([{ ...event, key: storedKey(scope, event.id), scope, synced: false }]);
  if (userId) accountActivity.set(userId, mergeEvents(accountActivity.get(userId) ?? [], [event]));
};

export const readAllPracticeActivity = async (userId?: string | null, client?: SupabaseClient) => {
  if (!userId) return toEvents(await allStoredEvents(localScope));
  const pending = typeof indexedDB === 'undefined' ? [] : toEvents(await allStoredEvents(accountScope(userId)));
  let remote = accountActivity.get(userId);
  if (!loadedAccountActivity.has(userId) && client) {
    try {
      const loaded = await readRemoteEvents(client, userId);
      remote = mergeEvents(accountActivity.get(userId) ?? [], loaded);
      accountActivity.set(userId, remote);
      loadedAccountActivity.add(userId);
    } catch (error) {
      if (!pending.length) throw error;
    }
  }
  return mergeEvents(remote ?? [], pending);
};

export const readPracticeActivity = async (query: ActivityQuery = {}, userId?: string | null, client?: SupabaseClient) => {
  const events = await readAllPracticeActivity(userId, client);
  return queryPracticeActivity(events.filter((event) => query.from === undefined || event.occurredAt >= query.from)
    .filter((event) => query.to === undefined || event.occurredAt <= query.to), query);
};

export const countPracticeActivity = async (userId?: string | null, client?: SupabaseClient) =>
  (await readAllPracticeActivity(userId, client)).length;

export const clearLocalPracticeActivity = () => typeof indexedDB === 'undefined' ? Promise.resolve() : deleteStoredEvents(localScope);

export const clearAccountPracticeActivityCache = (userId: string) => {
  loadedAccountActivity.delete(userId);
  return accountActivity.delete(userId);
};

export const clearAccountPracticeActivity = async (userId: string) => {
  try {
    if (typeof indexedDB !== 'undefined') await deleteStoredEvents(accountScope(userId));
  } finally {
    clearAccountPracticeActivityCache(userId);
  }
};

const copyLocalEventsToAccount = async (userId: string) => {
  const scope = accountScope(userId);
  const localEvents = await allStoredEvents(localScope);
  await writeStoredEvents(localEvents.map(({ key: _key, scope: _scope, synced: _synced, ...event }) => ({
    ...event,
    key: storedKey(scope, event.id),
    scope,
    synced: false,
  })));
  return localEvents.map((event) => event.id);
};

const pushPendingEvents = async (client: SupabaseClient, userId: string) => {
  const scope = accountScope(userId);
  const pending = (await allStoredEvents(scope)).filter((event) => !event.synced);
  for (let offset = 0; offset < pending.length; offset += 200) {
    const batch = pending.slice(offset, offset + 200);
    const { error } = await client.from('practice_activity_events').upsert(batch.map(({ id, occurredAt, kind, songId, attemptId, key: _key, scope: _scope, synced: _synced, ...details }) => ({
      user_id: userId,
      id,
      occurred_at: new Date(occurredAt).toISOString(),
      kind,
      song_id: songId ?? null,
      attempt_id: attemptId ?? null,
      event: { id, occurredAt, kind, songId, attemptId, ...details },
    })), { onConflict: 'user_id,id', ignoreDuplicates: true });
    if (error) throw error;
    accountActivity.set(userId, mergeEvents(accountActivity.get(userId) ?? [], toEvents(batch)));
    await deleteStoredEvents(scope, new Set(batch.map((event) => event.id)));
  }
  return pending.length;
};

export const flushPracticeActivity = (client: SupabaseClient, userId: string) => pushPendingEvents(client, userId);

export const syncPracticeActivity = async (client: SupabaseClient, userId: string, importLocal = false) => {
  const importedIds = importLocal ? await copyLocalEventsToAccount(userId) : [];
  const syncedCount = await pushPendingEvents(client, userId);
  const remote = await readRemoteEvents(client, userId);
  accountActivity.set(userId, mergeEvents(accountActivity.get(userId) ?? [], remote));
  loadedAccountActivity.add(userId);
  const oldCopies = await allStoredEvents(accountScope(userId));
  await deleteStoredEvents(accountScope(userId), new Set(oldCopies.filter((event) => event.synced).map((event) => event.id)));
  if (importLocal) await deleteStoredEvents(localScope, new Set(importedIds));
  return { importedCount: importedIds.length, syncedCount };
};
