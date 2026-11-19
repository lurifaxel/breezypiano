import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildSyncSnapshot,
  hasImportableData,
  importableDataCounts,
  importChoices,
  mergeAccountData,
  mergeImportedData,
  sanitizeSettings,
  isPaidEntitlement,
} from '../lib/account-persistence.ts';
import { matchesAiAllowlist, monthlyAiCreditGrant, resolveAiAccess } from '../lib/server-ai-access.ts';
import { emailAuthDescription, emailAuthLabel } from '../lib/account-auth-copy.ts';

void test('ACCOUNT-004: sync snapshots exclude the browser-local OpenAI API key', () => {
  const snapshot = buildSyncSnapshot({
    pinnedChords: ['C'],
    songs: [{ id: 'song-1', title: 'Test', artist: '', sections: [] }],
    songGroups: [],
    guidedResults: [],
    chats: [],
    memories: [],
    settings: { openAiKey: 'sk-secret', showNoteNames: false },
  });

  assert.deepEqual(snapshot.settings, { showNoteNames: false });
  assert.equal('openAiKey' in snapshot.settings, false);
});

void test('ACCOUNT-006: imported data keeps all supported non-secret collections', () => {
  const imported = mergeImportedData({
    pinnedChords: ['Am'],
    songs: [{ id: 'song-2', title: 'Imported', artist: '', sections: [] }],
    songGroups: [{ id: 'group-1', name: 'Favorites', songIds: ['song-2'] }],
    guidedResults: [],
    chats: [],
    memories: [],
    settings: { openAiKey: 'sk-secret', aiVoiceEnabled: true },
  });

  assert.deepEqual(imported.pinnedChords, ['Am']);
  assert.equal((imported.songs[0] as { title?: string } | undefined)?.title, 'Imported');
  assert.deepEqual(imported.settings, { aiVoiceEnabled: true });
});

void test('ACTIVITY-006: account import is offered for an append-only local activity timeline', () => {
  const local = {
    pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {},
    activityEventCount: 4,
  };
  assert.equal(hasImportableData(local), true, 'ACTIVITY-006: local activity makes browser data importable');
  assert.equal('activityEventCount' in buildSyncSnapshot(local), false, 'ACTIVITY-005: event timeline stays outside the account JSON snapshot');
});

void test('ACCOUNT-017/018: sign-in offers both sources and respects the chosen merge preference', () => {
  assert.deepEqual(importChoices(true, true), ['account', 'browser', 'both']);
  const browser = { pinnedChords: [], songs: [{ id: 'song-1', title: 'Browser', artist: '', sections: [] }], songGroups: [], guidedResults: [], chats: [], memories: [], settings: { showNoteNames: true } };
  const account = { pinnedChords: [], songs: [{ id: 'song-1', title: 'Account', artist: '', sections: [] }], songGroups: [], guidedResults: [], chats: [], memories: [], settings: { showNoteNames: false } };
  assert.equal((mergeAccountData(browser, account, 'account').songs[0] as { title: string }).title, 'Account');
  assert.equal((mergeAccountData(browser, account, 'browser').songs[0] as { title: string }).title, 'Browser');
});

void test('ACCOUNT-078: carryover keeps same-source duplicate memories and applies preference across sources', () => {
  const browser = { pinnedChords: [], songs: [{ id: 'song-1', title: 'Browser first' }, { id: 'song-1', title: 'Browser second' }], songGroups: [{ id: 'group-1', name: 'Browser first' }, { id: 'group-1', name: 'Browser second' }], guidedResults: [{ id: 'result-1', targetChord: 'C' }, { id: 'result-1', targetChord: 'G' }], chats: [], settings: {}, memories: [
    { id: 'shared', content: 'Browser first' }, { id: 'shared', content: 'Browser second' }, { id: 'browser-only', content: 'Browser only' },
  ] };
  const account = { pinnedChords: [], songs: [{ id: 'song-1', title: 'Account first' }, { id: 'song-1', title: 'Account second' }], songGroups: [{ id: 'group-1', name: 'Account first' }, { id: 'group-1', name: 'Account second' }], guidedResults: [{ id: 'result-1', targetChord: 'Am' }, { id: 'result-1', targetChord: 'Dm' }], chats: [], settings: {}, memories: [
    { id: 'shared', content: 'Account first' }, { id: 'shared', content: 'Account second' }, { id: 'account-only', content: 'Account only' },
  ] };

  const accountPreferred = mergeAccountData(browser, account, 'account');
  assert.equal(accountPreferred.songs.length, 1);
  assert.equal((accountPreferred.songs[0] as { title: string }).title, 'Account second');
  assert.equal(accountPreferred.songGroups.length, 1);
  assert.equal((accountPreferred.songGroups[0] as { name: string }).name, 'Account second');
  assert.equal(accountPreferred.guidedResults.length, 1);
  assert.equal((accountPreferred.guidedResults[0] as { targetChord: string }).targetChord, 'Dm');
  const browserPreferred = mergeAccountData(browser, account, 'browser');
  assert.equal(browserPreferred.songs.length, 1);
  assert.equal((browserPreferred.songs[0] as { title: string }).title, 'Browser second');
  assert.equal(browserPreferred.songGroups.length, 1);
  assert.equal((browserPreferred.songGroups[0] as { name: string }).name, 'Browser second');
  assert.equal(browserPreferred.guidedResults.length, 1);
  assert.equal((browserPreferred.guidedResults[0] as { targetChord: string }).targetChord, 'G');
  assert.deepEqual(mergeAccountData(browser, account, 'account').memories, [
    ...account.memories, browser.memories[2],
  ]);
  assert.deepEqual(mergeAccountData(browser, account, 'browser').memories, [
    ...browser.memories, account.memories[2],
  ]);
});

void test('ACCOUNT-019/020: one-sided sign-in choices avoid destructive local cleanup decisions', () => {
  assert.deepEqual(importChoices(false, true), ['account']);
  assert.deepEqual(importChoices(true, false), ['browser']);
  assert.deepEqual(importChoices(false, false), []);
});

void test('ACCOUNT-022: anonymous persistence remains local until authentication', () => {
  assert.deepEqual(importChoices(true, false), ['browser']);
  assert.deepEqual(importChoices(false, false), []);
});

void test('ACCOUNT-033: meaningful browser settings count as importable data', () => {
  const empty = { pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {} };
  assert.equal(hasImportableData(empty), false);
  assert.equal(hasImportableData({ ...empty, settings: { showNoteNames: true } }), true);
  assert.equal(hasImportableData({ ...empty, settings: { openAiKey: 'browser-secret' } }), false);
});

void test('LOG-029: import diagnostics report only privacy-safe counts', () => {
  const data = { pinnedChords: [], songs: [{ id: 'song-1' }], songGroups: [], guidedResults: [], chats: [], memories: [], settings: { showNoteNames: true, openAiKey: 'secret' }, activityEventCount: 2 };
  assert.deepEqual(importableDataCounts(data), {
    activityEventCount: 2, pinnedChordCount: 0, songCount: 1, songGroupCount: 0,
    guidedResultCount: 0, chatCount: 0, memoryCount: 0, settingCount: 1,
  }, 'LOG-029: diagnostics expose counts without setting values or credentials');
});

void test('SETTINGS-54: an automatically created empty chat is not importable browser data', () => {
  const empty = { pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {} };
  assert.equal(hasImportableData({ ...empty, chats: [{ id: 'empty', name: 'New AI chat', messages: [], ephemeral: true }] }), false);
  assert.equal(hasImportableData({ ...empty, chats: [{ id: 'legacy-empty', name: 'New AI chat', messages: [] }] }), false);
  assert.equal(hasImportableData({ ...empty, chats: [{ id: 'intentional-empty', name: 'New AI chat', messages: [], ephemeral: false }] }), true);
  assert.equal(hasImportableData({ ...empty, chats: [{ id: 'intentional-empty', name: 'New AI chat', messages: [], ephemeral: false }] }), true);
  assert.equal(hasImportableData({ ...empty, chats: [{ id: 'saved-empty', name: 'Saved blank chat', messages: [] }] }), true);
  assert.equal(hasImportableData({ ...empty, chats: [{ id: 'saved-empty', name: 'New AI chat', messages: [] }, { id: 'saved', name: 'Practice', messages: [] }] }), true);
  assert.equal(hasImportableData({ ...empty, chats: [{ id: 'used', name: 'Practice', messages: [{ id: 'user-1', role: 'user', content: 'Help me practice' }] }] }), true);
});

void test('ACCOUNT-025: only paid entitlements activate account persistence', () => {
  assert.equal(isPaidEntitlement({ tier: 'pianista' }), true);
  assert.equal(isPaidEntitlement({ tier: 'virtuoso' }), true);
  assert.equal(isPaidEntitlement({ tier: 'gratis' }), false);
  assert.equal(isPaidEntitlement(null), false);
});

void test('ACCOUNT-004: settings sanitization removes only the secret key', () => {
  assert.deepEqual(
    sanitizeSettings({ openAiKey: 'sk-secret', selectedMidiInputId: 'piano', showNoteNames: true }),
    { showNoteNames: true },
  );
});

void test('ACCOUNT-015: allowlisted users match by email or Supabase user ID', () => {
  const user = { id: 'USER-123', email: 'friend@example.com' };

  assert.equal(matchesAiAllowlist(user, 'other@example.com, friend@example.com'), true);
  assert.equal(matchesAiAllowlist(user, 'user-123'), true);
  assert.equal(matchesAiAllowlist(user, 'someone@example.com'), false);
});

void test('AI-CREDIT-002: managed AI grants 100 monthly usage credits by default', () => {
  const original = process.env.BREEZYPIANO_AI_MONTHLY_CREDITS;
  delete process.env.BREEZYPIANO_AI_MONTHLY_CREDITS;
  try {
    assert.equal(monthlyAiCreditGrant(), 100);
  } finally {
    if (original === undefined) delete process.env.BREEZYPIANO_AI_MONTHLY_CREDITS;
    else process.env.BREEZYPIANO_AI_MONTHLY_CREDITS = original;
  }
});

void test('AI-PROVIDER-009: localhost prefers the configured OpenAI key over the browser key', async () => {
  const originalKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'sk-from-env';
  try {
    const resolved = await resolveAiAccess(
      new Request('http://localhost/api/ai'),
      'sk-from-browser',
    );
    assert.deepEqual(resolved.access, { apiKey: 'sk-from-env', managed: false });
  } finally {
    if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalKey;
  }
});

void test('SETTINGS-26: email access uses registration-aware wording', () => {
  assert.equal(emailAuthLabel, 'Continue with email');
  assert.match(emailAuthDescription, /create your free account/);
  assert.match(emailAuthDescription, /sign you in/);
});
