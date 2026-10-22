import assert from 'node:assert/strict';
import test from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { comparePracticeAttempts } from '../lib/practice-activity.ts';
import { appendPracticeActivity, clearAccountPracticeActivity, clearAccountPracticeActivityCache, flushPracticeActivity, readAllPracticeActivity, readPracticeActivity, readPracticeActivitySummary, syncPracticeActivity } from '../lib/practice-activity-store.ts';

const range = (lower: unknown[], upper: unknown[]) => ({ lower, upper });

const indexedDbWithRecords = (records: Map<string, Record<string, unknown>>) => ({
  open: () => {
    const request: { result?: unknown; onupgradeneeded?: () => void; onsuccess?: () => void } = {};
    queueMicrotask(() => {
      request.result = {
        objectStoreNames: { contains: () => true },
        transaction: () => {
          const transaction: { oncomplete?: () => void } = {};
          const objectStore = {
            index: () => ({
              getAll: (query: string | { lower: unknown[]; upper: unknown[] }) => {
                const getAll: { result?: Record<string, unknown>[]; onsuccess?: () => void } = {};
                queueMicrotask(() => {
                  const scope = typeof query === 'string' ? query : query.lower[0];
                  const from = typeof query === 'string' ? undefined : query.lower[1];
                  const to = typeof query === 'string' ? undefined : query.upper[1];
                  getAll.result = [...records.values()].filter((record) => record.scope === scope
                    && (from === undefined || Number(record.occurredAt) >= Number(from))
                    && (to === undefined || Number(record.occurredAt) <= Number(to)));
                  getAll.onsuccess?.();
                });
                return getAll;
              },
              openCursor: (query: string | { lower: unknown[]; upper: unknown[] }) => {
                const cursorRequest: { result?: unknown; onsuccess?: () => void } = {};
                const scope = typeof query === 'string' ? query : query.lower[0];
                const from = typeof query === 'string' ? undefined : query.lower[1];
                const to = typeof query === 'string' ? undefined : query.upper[1];
                const matching = [...records.values()].filter((record) => record.scope === scope
                  && (from === undefined || Number(record.occurredAt) >= Number(from))
                  && (to === undefined || Number(record.occurredAt) <= Number(to)));
                let index = 0;
                const advance = () => queueMicrotask(() => {
                  const record = matching[index];
                  cursorRequest.result = record ? {
                    value: record,
                    delete: () => records.delete(String(record.key)),
                    continue: () => { index += 1; advance(); },
                  } : null;
                  if (!record) transaction.oncomplete?.();
                  cursorRequest.onsuccess?.();
                });
                advance();
                return cursorRequest;
              },
            }),
            put: (record: Record<string, unknown>) => {
              records.set(String(record.key), record);
              queueMicrotask(() => transaction.oncomplete?.());
            },
          };
          return Object.assign(transaction, { objectStore: () => objectStore });
        },
      };
      request.onupgradeneeded?.();
      request.onsuccess?.();
    });
    return request;
  },
});

const records = new Map<string, Record<string, unknown>>();

void test('AI-ACTIVITY-016: a later titleless song event retains its latest known title', async () => {
  records.clear();
  const previousIndexedDb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  const previousKeyRange = Object.getOwnPropertyDescriptor(globalThis, 'IDBKeyRange');
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDbWithRecords(records) });
  Object.defineProperty(globalThis, 'IDBKeyRange', { configurable: true, value: { bound: range } });
  try {
    await appendPracticeActivity({ id: 'renamed', occurredAt: 100, kind: 'song_selected', songId: 'song-1', songTitle: 'New title' });
    await appendPracticeActivity({ id: 'selected', occurredAt: 200, kind: 'song_selected', songId: 'song-1' });
    const summary = await readPracticeActivitySummary(null, 300);
    assert.deepEqual(summary.allTime?.songs, [{ id: 'song-1', title: 'New title' }]);
  } finally {
    if (previousIndexedDb) Object.defineProperty(globalThis, 'indexedDB', previousIndexedDb);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
    if (previousKeyRange) Object.defineProperty(globalThis, 'IDBKeyRange', previousKeyRange);
    else Reflect.deleteProperty(globalThis, 'IDBKeyRange');
  }
});

void test('ACTIVITY-010: authenticated activity reads from Supabase and stays in memory', async () => {
  const userId = 'activity-store-test-user';
  const event = { id: 'remote-event', occurredAt: 100, kind: 'view_changed' as const, view: 'songs' };
  const calls: unknown[][] = [];
  const query = {
    select(value: string) { calls.push(['select', value]); return this; },
    eq(column: string, value: string) { calls.push(['eq', column, value]); return this; },
    order(column: string, options: object) { calls.push(['order', column, options]); return this; },
    range(from: number, to: number) {
      calls.push(['range', from, to]);
      return Promise.resolve({ data: [{ event }], error: null });
    },
  };
  const client = { from: (table: string) => { calls.push(['from', table]); return query; } } as unknown as SupabaseClient;

  try {
    assert.deepEqual(await readAllPracticeActivity(userId, client), [event]);
    assert.deepEqual(await readAllPracticeActivity(userId), [event]);
    assert.equal(calls.filter(([name]) => name === 'from').length, 1);
    assert.equal(calls.some(([name, table]) => name === 'from' && table === 'practice_activity_events'), true);
  } finally {
    clearAccountPracticeActivityCache(userId);
  }
});

void test('AI-ACTIVITY-004: remote attempt event reads apply their limit', async () => {
  const userId = 'activity-limited-attempt-test-user';
  const rows = [
    { id: 'event-1', occurredAt: 100, kind: 'note_on' as const, attemptId: 'attempt-1' },
    { id: 'event-2', occurredAt: 200, kind: 'note_off' as const, attemptId: 'attempt-1' },
    { id: 'event-3', occurredAt: 300, kind: 'attempt_ended' as const, attemptId: 'attempt-1' },
  ];
  let appliedLimit = 0;
  const query = {
    select() { return this; }, eq() { return this; }, order() { return this; },
    limit(value: number) {
      appliedLimit = value;
      return Promise.resolve({ data: rows.slice(-value).reverse().map((event) => ({ event })), error: null });
    },
  };
  const client = { from: () => query } as unknown as SupabaseClient;

  const result = await readPracticeActivity({ attemptId: 'attempt-1', limit: 2 }, userId, client);
  assert.equal(appliedLimit, 2);
  assert.deepEqual(result.map(({ id }) => id), ['event-2', 'event-3']);
});

void test('AI-ACTIVITY-006: authenticated all-time summaries do not double-count a pending event', async () => {
  const userId = 'activity-summary-pending-count-test-user';
  const event = { id: 'pending-event', occurredAt: 100, kind: 'note_on' as const, pitch: 60, noteId: 'note-1', songId: 'song-1' };
  records.clear();
  const previousIndexedDb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  const previousKeyRange = Object.getOwnPropertyDescriptor(globalThis, 'IDBKeyRange');
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDbWithRecords(records) });
  Object.defineProperty(globalThis, 'IDBKeyRange', { configurable: true, value: { bound: range } });
  const query = {
    select() { return this; }, eq() { return this; }, order() { return this; },
    gte() { return this; }, lte() { return this; },
    range() { return Promise.resolve({ data: [{ event }], error: null }); },
    upsert() { return Promise.resolve({ error: null }); },
  };
  const client = {
    from: () => query,
    rpc: async () => ({ data: { eventCount: 1, performedNoteCount: 1, songs: [{ id: 'song-1', title: 'Song' }] }, error: null }),
  } as unknown as SupabaseClient;

  try {
    await appendPracticeActivity(event, userId);
    const summary = await readPracticeActivitySummary(null, 200, userId, client);
    assert.equal(summary.allTime?.eventCount, 1);
    assert.equal(summary.allTime?.performedNoteCount, 1);
  } finally {
    clearAccountPracticeActivityCache(userId);
    if (previousIndexedDb) Object.defineProperty(globalThis, 'indexedDB', previousIndexedDb);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
    if (previousKeyRange) Object.defineProperty(globalThis, 'IDBKeyRange', previousKeyRange);
    else Reflect.deleteProperty(globalThis, 'IDBKeyRange');
  }
});

void test('AI-ACTIVITY-013: pending local activity remains available when remote sync fails', async () => {
  const userId = 'activity-summary-sync-failure-test-user';
  const event = { id: 'pending-offline-event', occurredAt: 100, kind: 'song_selected' as const, songId: 'song-1' };
  records.clear();
  const previousIndexedDb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  const previousKeyRange = Object.getOwnPropertyDescriptor(globalThis, 'IDBKeyRange');
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDbWithRecords(records) });
  Object.defineProperty(globalThis, 'IDBKeyRange', { configurable: true, value: { bound: range } });
  const client = {
    from: () => ({ upsert: async () => ({ error: new Error('offline') }) }),
    rpc: async () => ({ data: null, error: null }),
  } as unknown as SupabaseClient;

  try {
    await appendPracticeActivity(event, userId);
    const summary = await readPracticeActivitySummary(null, 200, userId, client);
    assert.equal(summary.recent.eventCount, 1);
    assert.equal(summary.recent.songs[0]?.id, 'song-1');
    assert.equal(summary.allTime, undefined, 'offline fallback must not label recent local data as account-wide totals');
  } finally {
    clearAccountPracticeActivityCache(userId);
    if (previousIndexedDb) Object.defineProperty(globalThis, 'indexedDB', previousIndexedDb);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
    if (previousKeyRange) Object.defineProperty(globalThis, 'IDBKeyRange', previousKeyRange);
    else Reflect.deleteProperty(globalThis, 'IDBKeyRange');
  }
});

void test('AI-ACTIVITY-014: attempt reads page through every event beyond the ordinary query limit', async () => {
  const userId = 'activity-long-attempt-test-user';
  const rows = [
    ...Array.from({ length: 251 }, (_, index) => {
      const occurredAt = index * 2;
      const noteId = `note-${index}`;
      return [
        { id: `${noteId}-on`, occurredAt, kind: 'note_on' as const, noteId, pitch: 60 + index % 12, attemptId: 'long-attempt' },
        { id: `${noteId}-off`, occurredAt: occurredAt + 1, kind: 'note_off' as const, noteId, attemptId: 'long-attempt' },
      ];
    }).flat(),
    { id: 'attempt-end', occurredAt: 1000, kind: 'attempt_ended' as const, attemptId: 'long-attempt' },
  ];
  const ranges: number[][] = [];
  const client = {
    from: () => ({
      select() { return this; },
      eq() { return this; },
      order() { return this; },
      range(from: number, to: number) {
        ranges.push([from, to]);
        return Promise.resolve({ data: rows.slice(from, to + 1).map((event) => ({ event })), error: null });
      },
    }),
  } as unknown as SupabaseClient;

  const events = await readPracticeActivity({ attemptId: 'long-attempt', limit: 200, allAttemptEvents: true }, userId, client);
  assert.equal(events.length, 503);
  assert.equal(comparePracticeAttempts(events, 'long-attempt', 'other').first.performedNoteCount, 251);
  assert.deepEqual(ranges, [[0, 499], [500, 999]]);
});

void test('ACTIVITY-010: a successful pending upload does not cache an incomplete remote history', async () => {
  const userId = 'activity-store-partial-cache-test-user';
  const localEvent = { id: 'uploaded-event', occurredAt: 100, kind: 'song_selected' as const, songId: 'song-1' };
  const oldRemoteEvent = { id: 'older-remote-event', occurredAt: 50, kind: 'song_selected' as const, songId: 'song-2' };
  records.clear();
  const previousIndexedDb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDbWithRecords(records) });
  let remoteReads = 0;
  const query = {
    select() { return this; },
    eq() { return this; },
    order() { return this; },
    range() {
      remoteReads += 1;
      return remoteReads === 1
        ? Promise.resolve({ data: null, error: new Error('temporary read failure') })
        : Promise.resolve({ data: [{ event: oldRemoteEvent }, { event: localEvent }], error: null });
    },
    upsert() { return Promise.resolve({ error: null }); },
  };
  const client = { from: () => query } as unknown as SupabaseClient;

  try {
    await appendPracticeActivity(localEvent, userId);
    await assert.rejects(syncPracticeActivity(client, userId), /temporary read failure/);
    assert.deepEqual(await readAllPracticeActivity(userId, client), [oldRemoteEvent, localEvent]);
    assert.equal(remoteReads, 2, 'ACTIVITY-010: missing full snapshot remains eligible for remote reload');
  } finally {
    clearAccountPracticeActivityCache(userId);
    if (previousIndexedDb) Object.defineProperty(globalThis, 'indexedDB', previousIndexedDb);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
  }
});

void test('ACTIVITY-010: remote read failures still return pending local activity and remain retryable', async () => {
  const userId = 'activity-store-pending-read-test-user';
  const localEvent = { id: 'pending-event', occurredAt: 100, kind: 'song_selected' as const, songId: 'song-1' };
  const remoteEvent = { id: 'remote-event', occurredAt: 50, kind: 'song_selected' as const, songId: 'song-2' };
  records.clear();
  const previousIndexedDb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDbWithRecords(records) });
  let remoteReads = 0;
  const query = {
    select() { return this; }, eq() { return this; }, order() { return this; },
    range() {
      remoteReads += 1;
      return remoteReads === 1
        ? Promise.resolve({ data: null, error: new Error('temporary read failure') })
        : Promise.resolve({ data: [{ event: remoteEvent }], error: null });
    },
  };
  const client = { from: () => query } as unknown as SupabaseClient;
  clearAccountPracticeActivityCache(userId);

  try {
    await appendPracticeActivity(localEvent, userId);
    assert.deepEqual(await readAllPracticeActivity(userId, client), [localEvent]);
    assert.deepEqual(await readAllPracticeActivity(userId, client), [remoteEvent, localEvent]);
    assert.equal(remoteReads, 2);
  } finally {
    clearAccountPracticeActivityCache(userId);
    if (previousIndexedDb) Object.defineProperty(globalThis, 'indexedDB', previousIndexedDb);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
  }
});

void test('ACTIVITY-010: older overlapping remote reads cannot replace newer cached activity', async () => {
  const userId = 'activity-store-overlap-test-user';
  const oldEvent = { id: 'old-event', occurredAt: 50, kind: 'song_selected' as const, songId: 'song-1' };
  const newEvent = { id: 'new-event', occurredAt: 100, kind: 'song_selected' as const, songId: 'song-2' };
  const responses: ((value: { data: { event: typeof oldEvent }[]; error: null }) => void)[] = [];
  const query = {
    select() { return this; }, eq() { return this; }, order() { return this; },
    range() { return new Promise<{ data: { event: typeof oldEvent }[]; error: null }>((resolve) => responses.push(resolve)); },
  };
  const client = { from: () => query } as unknown as SupabaseClient;
  clearAccountPracticeActivityCache(userId);

  try {
    const olderRead = readAllPracticeActivity(userId, client);
    const newerRead = readAllPracticeActivity(userId, client);
    responses[1]({ data: [{ event: oldEvent }, { event: newEvent }], error: null });
    assert.deepEqual(await newerRead, [oldEvent, newEvent]);
    responses[0]({ data: [{ event: oldEvent }], error: null });
    await olderRead;
    assert.deepEqual(await readAllPracticeActivity(userId), [oldEvent, newEvent]);
  } finally {
    clearAccountPracticeActivityCache(userId);
  }
});

void test('ACTIVITY-012: an upload during initial hydration survives the stale remote response', async () => {
  const userId = 'activity-store-upload-race-test-user';
  const uploadedEvent = { id: 'uploaded-during-read', occurredAt: 100, kind: 'song_selected' as const, songId: 'song-1' };
  records.clear();
  const previousIndexedDb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDbWithRecords(records) });
  let resolveRemote!: (value: { data: { event: typeof uploadedEvent }[]; error: null }) => void;
  let markStarted!: () => void;
  const started = new Promise<void>((resolve) => { markStarted = resolve; });
  const query = {
    select() { return this; }, eq() { return this; }, order() { return this; },
    range() {
      markStarted();
      return new Promise<{ data: { event: typeof uploadedEvent }[]; error: null }>((resolve) => { resolveRemote = resolve; });
    },
    upsert() { return Promise.resolve({ error: null }); },
  };
  const client = { from: () => query } as unknown as SupabaseClient;
  clearAccountPracticeActivityCache(userId);

  try {
    await appendPracticeActivity(uploadedEvent, userId);
    const hydration = readAllPracticeActivity(userId, client);
    await started;
    await flushPracticeActivity(client, userId);
    resolveRemote({ data: [], error: null });
    assert.deepEqual(await hydration, [uploadedEvent]);
    assert.deepEqual(await readAllPracticeActivity(userId), [uploadedEvent]);
  } finally {
    clearAccountPracticeActivityCache(userId);
    if (previousIndexedDb) Object.defineProperty(globalThis, 'indexedDB', previousIndexedDb);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
  }
});

void test('ACTIVITY-006/010: importing deletes only copied local events', async () => {
  const userId = 'activity-store-import-race-test-user';
  const copiedEvent = { id: 'copied-event', occurredAt: 50, kind: 'song_selected' as const, songId: 'song-1' };
  const lateEvent = { id: 'late-event', occurredAt: 100, kind: 'song_selected' as const, songId: 'song-2' };
  records.clear();
  const previousIndexedDb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDbWithRecords(records) });
  const query = {
    select() { return this; }, eq() { return this; }, order() { return this; },
    range() { return Promise.resolve({ data: [{ event: copiedEvent }], error: null }); },
    async upsert() { await appendPracticeActivity(lateEvent); return { error: null }; },
  };
  const client = { from: () => query } as unknown as SupabaseClient;

  try {
    await appendPracticeActivity(copiedEvent);
    assert.deepEqual(await syncPracticeActivity(client, userId, true), { importedCount: 1, syncedCount: 1 });
    assert.deepEqual(await readAllPracticeActivity(), [lateEvent]);
  } finally {
    clearAccountPracticeActivityCache(userId);
    if (previousIndexedDb) Object.defineProperty(globalThis, 'indexedDB', previousIndexedDb);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
  }
});

void test('ACCOUNT-079: sign-out clears only the signed-in user activity', async () => {
  const userId = 'sign-out-activity-test-user';
  records.clear();
  records.set(`account:${userId}:account-event`, { key: `account:${userId}:account-event`, scope: `account:${userId}`, id: 'account-event' });
  records.set('local:local-event', { key: 'local:local-event', scope: 'local', id: 'local-event' });
  const previousIndexedDb = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: indexedDbWithRecords(records) });

  try {
    await clearAccountPracticeActivity(userId);
    assert.deepEqual([...records.values()].map((record) => record.scope), ['local']);
  } finally {
    if (previousIndexedDb) Object.defineProperty(globalThis, 'indexedDB', previousIndexedDb);
    else Reflect.deleteProperty(globalThis, 'indexedDB');
  }
});
