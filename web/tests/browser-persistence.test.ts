import assert from 'node:assert/strict';
import test from 'node:test';

import {
  cleanupBrowserBackends,
  initializedBrowserCollectionsForWrite,
  mergeIndexedBrowserData,
  persistPendingSnapshot,
  restoreBrowserData,
} from '../lib/browser-persistence.ts';

void test('ACCOUNT-030: browser cleanup attempts legacy storage after IndexedDB failure', async () => {
  let legacyCleanup = false;
  await assert.rejects(
    cleanupBrowserBackends(
      async () => { throw new Error('IndexedDB unavailable'); },
      async () => { legacyCleanup = true; },
    ),
    /IndexedDB unavailable/,
  );
  assert.equal(legacyCleanup, true);
});

void test('ACTIVITY-011: restores legacy browser data when IndexedDB is unavailable', async () => {
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {
    localStorage: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => { values.set(key, value); },
      removeItem: (key: string) => { values.delete(key); },
    },
  } });
  const browser = { pinnedChords: [], songs: [{ id: 'local-song' }], songGroups: [], guidedResults: [], chats: [], memories: [], settings: { showNoteNames: true } };
  try {
    await restoreBrowserData(browser);
    assert.deepEqual(JSON.parse(values.get('breezypiano-songs') ?? 'null'), browser.songs);
    assert.deepEqual(JSON.parse(values.get('breezypiano-settings') ?? 'null'), browser.settings);
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});

void test('ACCOUNT-048/AI-TRANSCRIBE-054/056: indexed data merges local transcription choices and keys', () => {
  const indexed = { pinnedChords: [], songs: [{ id: 'new' }], songGroups: [], guidedResults: [], chats: [], memories: [], settings: { tempo: 90 } };
  const legacy = { pinnedChords: [], songs: [{ id: 'old' }], songGroups: [], guidedResults: [], chats: [{ id: 'legacy-chat' }], memories: [], settings: { tempo: 60 } };
  assert.deepEqual(mergeIndexedBrowserData(indexed, legacy, { openAiKey: 'local-key', mistralApiKey: 'local-mistral-key', aiTranscriptionProvider: 'voxtral' }, ['pinnedChords', 'songs', 'songGroups', 'guidedResults', 'chats', 'memories', 'settings']), {
    ...indexed,
    settings: { tempo: 90, openAiKey: 'local-key', mistralApiKey: 'local-mistral-key', aiTranscriptionProvider: 'voxtral' },
  });
});

void test('ACCOUNT-054: partial IndexedDB data falls back to legacy values per collection', () => {
  const indexed = { pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [{ id: 'indexed-chat' }], memories: [], settings: {} };
  const legacy = { pinnedChords: ['legacy-pin'], songs: [{ id: 'legacy-song' }], songGroups: [{ id: 'legacy-group' }], guidedResults: [], chats: [{ id: 'stale-chat' }], memories: [{ id: 'legacy-memory' }], settings: { tempo: 60 } };
  assert.deepEqual(mergeIndexedBrowserData(indexed, legacy, {}, ['chats']), {
    ...legacy,
    chats: indexed.chats,
  });
});

void test('ACCOUNT-054: initialized empty IndexedDB collections do not resurrect deleted legacy data', () => {
  const indexed = { pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {} };
  const legacy = { pinnedChords: [], songs: [{ id: 'stale-song' }], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {} };
  assert.deepEqual(mergeIndexedBrowserData(indexed, legacy, {}, ['songs']), indexed);
});

void test('ACCOUNT-054: domain writes mark chats initialized only when they include chats', () => {
  assert.equal(initializedBrowserCollectionsForWrite(false).includes('chats'), false);
  assert.equal(initializedBrowserCollectionsForWrite(true).includes('chats'), true);
});

void test('ACCOUNT-049: pending snapshot storage falls back without throwing on quota errors', async () => {
  const calls: string[] = [];
  const saved = await persistPendingSnapshot(
    async () => { calls.push('indexed'); throw new Error('IndexedDB unavailable'); },
    async () => { calls.push('fallback'); throw new Error('QuotaExceededError'); },
  );
  assert.equal(saved, false);
  assert.deepEqual(calls, ['indexed', 'fallback']);
});
