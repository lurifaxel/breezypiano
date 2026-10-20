import assert from 'node:assert/strict';
import test from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { appendPracticeActivity, clearAccountPracticeActivity, clearAccountPracticeActivityCache, flushPracticeActivity, readAllPracticeActivity, syncPracticeActivity } from '../lib/practice-activity-store.ts';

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
              getAll: (scope: string) => {
                const getAll: { result?: Record<string, unknown>[]; onsuccess?: () => void } = {};
                queueMicrotask(() => {
                  getAll.result = [...records.values()].filter((record) => record.scope === scope);
                  getAll.onsuccess?.();
                });
                return getAll;
              },
              openCursor: (scope: string) => {
                const cursorRequest: { result?: unknown; onsuccess?: () => void } = {};
                const matching = [...records.values()].filter((record) => record.scope === scope);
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
