import assert from 'node:assert/strict';
import test from 'node:test';

import { normalizeAccountData } from '../lib/account-sync.ts';
import { denormalizeAccountRows, saveAccountData } from '../lib/supabase-account.ts';

void test('ACCOUNT-003/017/018: account data becomes normalized domain rows', () => {
  const rows = normalizeAccountData('user-1', {
    pinnedChords: ['C'],
    songs: [{
      id: 'song-1',
      title: 'Autumn Leaves',
      artist: 'Joseph Kosma',
      bpm: 90,
      sections: [{
        id: 'section-1',
        name: 'Verse',
        progression: 'C x 2 G',
        lyrics: 'Hello',
      }],
    }],
    songGroups: [{ id: 'group-1', name: 'Favorites', songIds: ['song-1'] }],
    guidedResults: [],
    chats: [{
      id: 'chat-1',
      name: 'Practice',
      createdAt: 1,
      updatedAt: 2,
      messages: [{ id: 'message-1', role: 'user', content: 'Help', createdAt: 2 }],
    }],
    memories: [{ id: 'memory-1', category: 'goal', content: 'Learn jazz', createdAt: 1, updatedAt: 2 }],
    settings: { showNoteNames: true, openAiKey: 'browser-secret' },
  });

  assert.equal(rows.userSettings[0]?.show_note_names, true);
  assert.deepEqual(rows.songs, [{ user_id: 'user-1', id: 'song-1', title: 'Autumn Leaves', artist: 'Joseph Kosma', bpm: 90, transpose_offset: 0 }]);
  assert.deepEqual(rows.songGroups, [{ user_id: 'user-1', id: 'group-1', name: 'Favorites' }]);
  assert.deepEqual(rows.songGroupMembers, [{ user_id: 'user-1', group_id: 'group-1', song_id: 'song-1', position: 0 }]);
  assert.equal(rows.conversations[0]?.id, 'chat-1');
  assert.equal((rows.messages[0]?.payload as { content?: unknown } | undefined)?.content, 'Help');
  assert.equal(rows.memories[0]?.content, 'Learn jazz');
  assert.equal('openAiKey' in (rows.userSettings[0] ?? {}), false);

  const restored = denormalizeAccountRows(rows);
  assert.equal((restored.songs[0] as { sections: Array<{ progression: string }> }).sections[0]?.progression, 'C x 2 G');
  assert.equal((restored.chats[0] as { messages: Array<{ content: string }> }).messages[0]?.content, 'Help');
});

void test('ACCOUNT-024: normalized reads fetch every page', async () => {
  const { readAllRows } = await import('../lib/supabase-account.ts');
  const pages = [[{ id: 1 }, { id: 2 }], [{ id: 3 }], []];
  const rows = await readAllRows(async (from, _to) => pages[Math.floor(from / 2)] ?? [], 2);
  assert.deepEqual(rows, [{ id: 1 }, { id: 2 }, { id: 3 }]);
});

void test('ACCOUNT-028: account snapshots use one atomic replacement operation', async () => {
  const calls: Array<{ name: string; args: unknown }> = [];
  const client = { rpc: async (name: string, args: unknown) => { calls.push({ name, args }); return { error: null }; } } as never;
  await saveAccountData(client, 'user-1', { pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {} });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.name, 'replace_account_snapshot');
});
