import assert from 'node:assert/strict';
import test from 'node:test';

import {
  buildSyncSnapshot,
  mergeImportedData,
  sanitizeSettings,
} from '../lib/account-persistence.ts';
import { hasLocalAiAccess, matchesAiAllowlist, resolveAiAccess } from '../lib/server-ai-access.ts';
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

void test('ACCOUNT-004: settings sanitization removes only the secret key', () => {
  assert.deepEqual(
    sanitizeSettings({ openAiKey: 'sk-secret', selectedMidiInputId: 'piano', showNoteNames: true }),
    { selectedMidiInputId: 'piano', showNoteNames: true },
  );
});

void test('ACCOUNT-015: allowlisted users match by email or Supabase user ID', () => {
  const user = { id: 'USER-123', email: 'friend@example.com' };

  assert.equal(matchesAiAllowlist(user, 'other@example.com, friend@example.com'), true);
  assert.equal(matchesAiAllowlist(user, 'user-123'), true);
  assert.equal(matchesAiAllowlist(user, 'someone@example.com'), false);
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

void test('AI-PROVIDER-010: reports local server AI availability without exposing the key', () => {
  const originalKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'sk-from-env';
  try {
    assert.equal(hasLocalAiAccess(new Request('http://localhost/api/ai/status')), true);
    assert.equal(hasLocalAiAccess(new Request('https://app.example.com/api/ai/status')), false);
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
