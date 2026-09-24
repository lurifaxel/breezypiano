import type { SupabaseClient } from '@supabase/supabase-js';
import { queryPracticeActivity, type ActivityQuery, type PracticeActivityEvent } from './practice-activity.ts';

type StoredEvent = PracticeActivityEvent & { key: string; scope: string; synced: boolean };
const databaseName = 'breezypiano-practice-activity';
const storeName = 'events';
const localScope = 'local';
const accountScope = (userId: string) => `account:${userId}`;
let databasePromise: Promise<IDBDatabase> | null = null;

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

export const appendPracticeActivity = async (event: PracticeActivityEvent, userId?: string | null) => {
  const scope = userId ? accountScope(userId) : localScope;
  await writeStoredEvents([{ ...event, key: storedKey(scope, event.id), scope, synced: false }]);
};

export const readPracticeActivity = async (query: ActivityQuery = {}, userId?: string | null) => {
  const events = (await allStoredEvents(userId ? accountScope(userId) : localScope))
    .filter((event) => query.from === undefined || event.occurredAt >= query.from)
    .filter((event) => query.to === undefined || event.occurredAt <= query.to)
    .map(({ key: _key, scope: _scope, synced: _synced, ...event }) => event);
  return queryPracticeActivity(events, query);
};

export const readAllPracticeActivity = async (userId?: string | null) => (await allStoredEvents(userId ? accountScope(userId) : localScope))
  .map(({ key: _key, scope: _scope, synced: _synced, ...event }) => event);

export const countPracticeActivity = async (userId?: string | null) =>
  (await allStoredEvents(userId ? accountScope(userId) : localScope)).length;

const copyLocalEventsToAccount = async (userId: string) => {
  const scope = accountScope(userId);
  const localEvents = await allStoredEvents(localScope);
  await writeStoredEvents(localEvents.map(({ key: _key, scope: _scope, synced: _synced, ...event }) => ({
    ...event,
    key: storedKey(scope, event.id),
    scope,
    synced: false,
  })));
  return localEvents.length;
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
    await writeStoredEvents(batch.map((event) => ({ ...event, synced: true })));
  }
  return pending.length;
};

export const flushPracticeActivity = (client: SupabaseClient, userId: string) => pushPendingEvents(client, userId);

export const syncPracticeActivity = async (client: SupabaseClient, userId: string, importLocal = false) => {
  const scope = accountScope(userId);
  const importedCount = importLocal ? await copyLocalEventsToAccount(userId) : 0;
  const syncedCount = await pushPendingEvents(client, userId);

  for (let offset = 0; ; offset += 500) {
    const { data, error } = await client.from('practice_activity_events')
      .select('event')
      .eq('user_id', userId)
      .order('occurred_at', { ascending: true })
      .range(offset, offset + 499);
    if (error) throw error;
    const remote = (data ?? []).map((row) => row.event as PracticeActivityEvent);
    await writeStoredEvents(remote.map((event) => ({ ...event, key: storedKey(scope, event.id), scope, synced: true })));
    if (remote.length < 500) break;
  }
  return { importedCount, syncedCount };
};
