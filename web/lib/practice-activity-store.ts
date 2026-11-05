import type { SupabaseClient } from '@supabase/supabase-js';
import { logAppEvent } from './app-logger.ts';
import { buildActivitySummary, queryPracticeActivity, type ActivityQuery, type PracticeActivityEvent, type PracticeActivitySummary } from './practice-activity.ts';

type StoredEvent = PracticeActivityEvent & { key: string; scope: string; synced: boolean };
const databaseName = 'breezypiano-practice-activity';
const storeName = 'events';
const localScope = 'local';
const accountScope = (userId: string) => `account:${userId}`;
let databasePromise: Promise<IDBDatabase> | null = null;
const accountActivity = new Map<string, PracticeActivityEvent[]>();
const loadedAccountActivity = new Set<string>();
const accountSyncs = new Map<string, Promise<unknown>>();

const serializeAccountSync = <T>(userId: string, operation: () => Promise<T>): Promise<T> => {
  const previous = accountSyncs.get(userId) ?? Promise.resolve();
  const current = previous.catch(() => undefined).then(async () => {
    let entered = false;
    try {
      const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
      if (!locks?.request) return operation();
      return await locks.request(`breezypiano-practice-activity:${userId}`, () => {
        entered = true;
        return operation();
      });
    } catch (error) {
      if (entered) throw error;
      return operation();
    }
  });
  accountSyncs.set(userId, current);
  void current.then(() => {
    if (accountSyncs.get(userId) === current) accountSyncs.delete(userId);
  }, () => {
    if (accountSyncs.get(userId) === current) accountSyncs.delete(userId);
  });
  return current;
};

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

const readRemoteEvents = async (client: SupabaseClient, userId: string, from?: number, to?: number) => {
  const events: PracticeActivityEvent[] = [];
  for (let offset = 0; ; offset += 500) {
    let query = client.from('practice_activity_events')
      .select('event')
      .eq('user_id', userId)
      .order('occurred_at', { ascending: true });
    if (from !== undefined) query = query.gte('occurred_at', new Date(from).toISOString());
    if (to !== undefined) query = query.lte('occurred_at', new Date(to).toISOString());
    const { data, error } = await query.range(offset, offset + 499);
    if (error) throw error;
    events.push(...(data ?? []).map((row) => row.event as PracticeActivityEvent));
    if ((data ?? []).length < 500) return events;
  }
};

const readStoredEventsInRange = async (scope: string, from: number, to: number) => {
  const database = await openDatabase();
  return new Promise<PracticeActivityEvent[]>((resolve, reject) => {
    const range = IDBKeyRange.bound([scope, from], [scope, to]);
    const request = database.transaction(storeName).objectStore(storeName).index('scope-time').getAll(range);
    request.onsuccess = () => resolve(toEvents(request.result as StoredEvent[]));
    request.onerror = () => reject(request.error ?? new Error('Could not read practice activity.'));
  });
};

const summarizeStoredEvents = async (scope: string, from: number, through: number) => {
  const database = await openDatabase();
  return new Promise<{ recent: PracticeActivityEvent[]; allTime: NonNullable<PracticeActivitySummary['allTime']> }>((resolve, reject) => {
    const request = database.transaction(storeName).objectStore(storeName).index('scope-time')
      .openCursor(IDBKeyRange.bound([scope, 0], [scope, through]));
    const recent: PracticeActivityEvent[] = [];
    let eventCount = 0;
    let performedNoteCount = 0;
    const songs = new Map<string, string>();
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) {
        resolve({ recent, allTime: { eventCount, performedNoteCount, songs: [...songs].map(([id, title]) => ({ id, title })) } });
        return;
      }
      const stored = cursor.value as StoredEvent;
      eventCount += 1;
      if (stored.kind === 'note_on' && stored.noteId && stored.pitch !== undefined) performedNoteCount += 1;
      if (stored.songId && !songs.has(stored.songId)) songs.set(stored.songId, stored.songId);
      if (stored.songId && stored.songTitle?.trim()) songs.set(stored.songId, stored.songTitle.trim());
      if (stored.occurredAt >= from) {
        const { key: _key, scope: _scope, synced: _synced, ...event } = stored;
        recent.push(event);
      }
      cursor.continue();
    };
    request.onerror = () => reject(request.error ?? new Error('Could not summarize practice activity.'));
  });
};

export const readPracticeActivitySummary = async (since: number | null, through: number, userId?: string | null, client?: SupabaseClient) => {
  const from = since ?? Math.max(0, through - 30 * 60 * 1000);
  if (!userId) {
    const result = await summarizeStoredEvents(localScope, from, through);
    return buildActivitySummary(result.recent, { since, through, allTime: result.allTime });
  }
  let local = typeof indexedDB === 'undefined' ? [] : await readStoredEventsInRange(accountScope(userId), from, through);
  let remote: PracticeActivityEvent[] = [];
  let allTime: NonNullable<PracticeActivitySummary['allTime']> | undefined;
  let syncFailed = false;
  if (client) {
    try {
      await serializeAccountSync(userId, async () => {
        if (typeof indexedDB !== 'undefined') {
          local = mergeEvents(local, await readStoredEventsInRange(accountScope(userId), from, through));
        }
        await pushPendingEvents(client, userId);
      });
      remote = await readRemoteEvents(client, userId, from, through);
      if (since === null) {
        const result = await client.rpc('practice_activity_all_time_summary', { p_through: new Date(through).toISOString() });
        if (result.error) throw result.error;
        allTime = result.data as NonNullable<typeof allTime>;
      }
    } catch (error) {
      local = mergeEvents(local, (accountActivity.get(userId) ?? []).filter((event) => event.occurredAt >= from && event.occurredAt <= through));
      if (!local.length && !remote.length) throw error;
      syncFailed = true;
      logAppEvent('activity.read.fallback', {}, 'warn');
    }
  }
  return buildActivitySummary(mergeEvents(remote, local), { since: syncFailed && since === null ? from : since, through, allTime });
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
  if (!userId) {
    const to = query.to ?? Date.now();
    const events = await readStoredEventsInRange(localScope, query.from ?? 0, to);
    return queryPracticeActivity(events, query);
  }
  const to = query.to ?? Date.now();
  const from = query.from ?? 0;
  const local = typeof indexedDB === 'undefined' ? [] : await readStoredEventsInRange(accountScope(userId), from, to);
  let remote: PracticeActivityEvent[] = [];
  if (client) {
    const buildRequest = () => {
      let request = client.from('practice_activity_events').select('event').eq('user_id', userId);
      if (query.from !== undefined) request = request.gte('occurred_at', new Date(query.from).toISOString());
      if (query.to !== undefined) request = request.lte('occurred_at', new Date(query.to).toISOString());
      if (query.songId) request = request.eq('song_id', query.songId);
      if (query.attemptId) request = request.eq('attempt_id', query.attemptId);
      return request;
    };
    if (query.attemptId && query.allAttemptEvents) {
      for (let offset = 0; ; offset += 500) {
        const { data, error } = await buildRequest().order('occurred_at', { ascending: true }).range(offset, offset + 499);
        if (error) throw error;
        remote.push(...(data ?? []).map((row) => row.event as PracticeActivityEvent));
        if ((data ?? []).length < 500) break;
      }
    } else {
      const { data, error } = await buildRequest().order('occurred_at', { ascending: false }).limit(Math.max(1, Math.min(query.limit ?? 100, 200)));
      if (error) throw error;
      remote = (data ?? []).map((row) => row.event as PracticeActivityEvent).reverse();
    }
  }
  return queryPracticeActivity(mergeEvents(remote, local), query);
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

export const flushPracticeActivity = (client: SupabaseClient, userId: string) =>
  serializeAccountSync(userId, () => pushPendingEvents(client, userId));

export const syncPracticeActivity = (client: SupabaseClient, userId: string, importLocal = false) => serializeAccountSync(userId, async () => {
  const importedIds = importLocal ? await copyLocalEventsToAccount(userId) : [];
  const syncedCount = await pushPendingEvents(client, userId);
  const remote = await readRemoteEvents(client, userId);
  accountActivity.set(userId, mergeEvents(accountActivity.get(userId) ?? [], remote));
  loadedAccountActivity.add(userId);
  const oldCopies = await allStoredEvents(accountScope(userId));
  await deleteStoredEvents(accountScope(userId), new Set(oldCopies.filter((event) => event.synced).map((event) => event.id)));
  if (importLocal) await deleteStoredEvents(localScope, new Set(importedIds));
  return { importedCount: importedIds.length, syncedCount };
});
