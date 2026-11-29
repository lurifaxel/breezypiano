import assert from 'node:assert/strict';
import test from 'node:test';
import { createClient } from '@supabase/supabase-js';

import { normalizeAccountData } from '../lib/account-sync.ts';
import { AccountSnapshotConflictError, accountReadOrder, accountRevisionFor, denormalizeAccountRows, enqueueAccountDataSave, saveAccountChats, saveAccountData } from '../lib/supabase-account.ts';
import { normalizeScoreDraft } from '../lib/score-graph.ts';
import { projectScoreToSongSections } from '../lib/score-song-storage.ts';

void test('ACCOUNT-003/017/018: account data becomes normalized domain rows', () => {
  const scoreResult = normalizeScoreDraft({ title: 'Autumn Leaves', artist: 'Joseph Kosma', sections: [] });
  assert.equal(scoreResult.ok, true);
  if (!scoreResult.ok) return;
  const rows = normalizeAccountData('user-1', {
    pinnedChords: ['C'],
    songs: [{
      id: 'song-1',
      title: 'Autumn Leaves',
      artist: 'Joseph Kosma',
      bpm: 90,
      score: scoreResult.value,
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
    settings: { showNoteNames: true, pinnedChordVoicings: { 'Am/C': [72, 76, 81] }, openAiKey: 'browser-secret' },
  });

  assert.equal(rows.userSettings[0]?.show_note_names, true);
  assert.deepEqual(rows.userSettings[0]?.pinned_chord_voicings, { 'Am/C': [72, 76, 81] });
  assert.deepEqual(rows.songs, [{ user_id: 'user-1', id: 'song-1', position: 0, title: 'Autumn Leaves', artist: 'Joseph Kosma', bpm: 90, transpose_offset: 0, song_key: null, score: scoreResult.value, spotify_track_url: null }]);
  assert.deepEqual(rows.songGroups, [{ user_id: 'user-1', id: 'group-1', name: 'Favorites' }]);
  assert.deepEqual(rows.songGroupMembers, [{ user_id: 'user-1', group_id: 'group-1', song_id: 'song-1', position: 0 }]);
  assert.equal(rows.conversations[0]?.id, 'chat-1');
  assert.equal((rows.messages[0]?.payload as { content?: unknown } | undefined)?.content, 'Help');
  assert.equal(rows.memories[0]?.content, 'Learn jazz');
  assert.equal('openAiKey' in (rows.userSettings[0] ?? {}), false);

  const databaseRows = JSON.parse(JSON.stringify(rows)) as typeof rows;
  const restored = denormalizeAccountRows(databaseRows);
  assert.deepEqual((restored.songs[0] as { sections: unknown[] }).sections, []);
  assert.equal((restored.chats[0] as { messages: Array<{ content: string }> }).messages[0]?.content, 'Help');
  assert.deepEqual(restored.settings.pinnedChordVoicings, { 'Am/C': [72, 76, 81] });
});

void test('ACCOUNT-077: account sync preserves chat records when stored identifiers collide', () => {
  const data = {
    pinnedChords: [], songs: [], songGroups: [], guidedResults: [], memories: [], settings: {},
    chats: [
      { id: 'chat-1', name: 'First', createdAt: 1, updatedAt: 1, messages: [
        { id: 'message-1', role: 'user', content: 'First message' },
        { id: 'message-1', role: 'assistant', content: 'Second message' },
      ] },
      { id: 'chat-1', name: 'Second', createdAt: 2, updatedAt: 2, messages: [
        { id: 'message-1', role: 'user', content: 'Third message' },
      ] },
    ],
  };

  const rows = normalizeAccountData('user-1', data);
  const restored = denormalizeAccountRows(JSON.parse(JSON.stringify(rows)) as typeof rows);
  const restoredChats = restored.chats as Array<{ id: string; messages: Array<{ id: string; content: string }> }>;
  const messages = restoredChats.flatMap((chat) => chat.messages);

  assert.equal(new Set(restoredChats.map((chat) => chat.id)).size, 2);
  assert.equal(new Set(messages.map((message) => message.id)).size, 3);
  assert.deepEqual(messages.map((message) => message.content), ['First message', 'Second message', 'Third message']);
  assert.deepEqual(normalizeAccountData('user-1', data).messages.map((message) => message.id), rows.messages.map((message) => message.id));
});

void test('ACCOUNT-078: account sync preserves memory records when stored identifiers collide', () => {
  const data = {
    pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], settings: {},
    memories: [
      { id: 'memory-1', category: 'goal', content: 'Learn jazz', createdAt: 1 },
      { id: 'memory-1', category: 'preference', content: 'Play quietly', createdAt: 2 },
    ],
  };

  const rows = normalizeAccountData('user-1', data);
  const restored = denormalizeAccountRows(JSON.parse(JSON.stringify(rows)) as typeof rows);
  const memories = restored.memories as Array<{ content: string }>;

  assert.equal(new Set(rows.memories.map((memory) => memory.id)).size, 2);
  assert.deepEqual(memories.map((memory) => memory.content), ['Learn jazz', 'Play quietly']);
  assert.deepEqual(normalizeAccountData('user-1', data).memories.map((memory) => memory.id), rows.memories.map((memory) => memory.id));
});

void test('ACCOUNT-037: MIDI device selections remain device-local', () => {
  const rows = normalizeAccountData('user-1', {
    pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [],
    settings: { selectedMidiInputId: 'device-in', selectedMidiOutputId: 'device-out' },
  });
  assert.deepEqual(rows.userSettings, [{ user_id: 'user-1' }]);
});

void test('ACCOUNT-035: account persistence round-trips the canonical score and Spotify link', () => {
  const result = normalizeScoreDraft({
    title: 'Autumn Leaves',
    artist: 'Joseph Kosma',
    sections: [{ id: 'section-1', name: 'Verse', lyrics: 'Hello', lyricsByRow: ['Hello'], chordRowBreaks: [1], notes: [{ id: 'note-1', pitch: 60, startRational: { numerator: 1, denominator: 2 }, durationRational: { numerator: 1, denominator: 4 }, hand: 'right', velocity: 82 }] }],
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const score = result.value;
  const data = {
    pinnedChords: [],
    songs: [{ id: 'song-1', title: 'Autumn Leaves', artist: 'Joseph Kosma', bpm: 90, transposeOffset: 2, spotifyTrackUrl: 'https://open.spotify.com/track/abc123', score, sections: [{ id: 'stale-section', name: 'Stale', progression: 'C' }] }],
    songGroups: [], guidedResults: [], chats: [], memories: [], settings: {},
  };

  const rows = normalizeAccountData('user-1', data);
  assert.deepEqual(rows.songs, [{ user_id: 'user-1', id: 'song-1', position: 0, title: 'Autumn Leaves', artist: 'Joseph Kosma', bpm: 90, transpose_offset: 2, song_key: null, score, spotify_track_url: 'https://open.spotify.com/track/abc123' }]);
  assert.equal('songSections' in rows, false, 'canonical persistence must not write legacy section projections');

  const databaseRows = JSON.parse(JSON.stringify(rows)) as typeof rows;
  const restored = denormalizeAccountRows(databaseRows);
  const song = restored.songs[0] as { score: typeof score; spotifyTrackUrl: string; sections: unknown[] };
  const databaseScore = JSON.parse(JSON.stringify(score));
  assert.deepEqual(song.score, databaseScore);
  assert.equal(song.spotifyTrackUrl, 'https://open.spotify.com/track/abc123');
  assert.deepEqual(song.sections, projectScoreToSongSections(databaseScore));
});

void test('PIA-30-OVERVIEW-013: account persistence round-trips an edited song key', () => {
  const result = normalizeScoreDraft({ title: 'Keyed Song', sections: [] });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const rows = normalizeAccountData('user-1', {
    pinnedChords: [],
    songs: [{ id: 'song-1', title: 'Keyed Song', artist: '', songKey: 'F#m', score: result.value }],
    songGroups: [], guidedResults: [], chats: [], memories: [], settings: {},
  });
  assert.equal(rows.songs[0]?.song_key, 'F#m');
  const restored = denormalizeAccountRows(JSON.parse(JSON.stringify(rows)) as typeof rows);
  assert.equal((restored.songs[0] as { songKey?: string }).songKey, 'F#m');
});

void test('ACCOUNT-024: normalized reads fetch every page', async () => {
  const { readAllRows } = await import('../lib/supabase-account.ts');
  const pages = [[{ id: 1 }, { id: 2 }], [{ id: 3 }], []];
  const rows = await readAllRows(async (from, _to) => pages[Math.floor(from / 2)] ?? [], 2);
  assert.deepEqual(rows, [{ id: 1 }, { id: 2 }, { id: 3 }]);
});

void test('ACCOUNT-046: each paginated table read has a deterministic unique sort key', async () => {
  const { accountReadOrder } = await import('../lib/supabase-account.ts');
  assert.deepEqual(accountReadOrder('messages'), ['conversation_id', 'sequence_number', 'id']);
  assert.deepEqual(accountReadOrder('song_group_members'), ['group_id', 'position', 'song_id']);
  assert.deepEqual(accountReadOrder('pinned_chords'), ['chord_name']);
});

void test('ACCOUNT-091: retries the real Supabase status-zero response and stops on permanent failures', async () => {
  const { loadAccountEntitlement } = await import('../lib/supabase-account.ts');
  const { getAppLogs } = await import('../lib/app-logger.ts');
  const initialLogCount = getAppLogs().length;
  let attempts = 0;
  const client = createClient('https://example.supabase.co', 'test-key', {
    db: { retry: false },
    global: { fetch: async () => {
      attempts += 1;
      if (attempts === 1) throw new TypeError('network unavailable');
      return new Response(JSON.stringify({ tier: 'pianista' }), { headers: { 'content-type': 'application/json' } });
    } },
  });
  assert.deepEqual(await loadAccountEntitlement(client, 'user-1'), { tier: 'pianista' });
  assert.equal(attempts, 2);
  const recovered = getAppLogs().slice(initialLogCount).find((entry) => entry.event === 'account.sync.read_recovered');
  assert.deepEqual({ stage: recovered?.context.stage, count: recovered?.context.count, statusCode: recovered?.context.statusCode }, {
    stage: 'read-account-entitlements', count: 1, statusCode: 200,
  });

  let forbiddenAttempts = 0;
  const failureLogCount = getAppLogs().length;
  const forbiddenClient = createClient('https://example.supabase.co', 'test-key', {
    db: { retry: false },
    global: { fetch: async () => {
      forbiddenAttempts += 1;
      return new Response(JSON.stringify({ message: 'permission denied' }), { status: 403, headers: { 'content-type': 'application/json' } });
    } },
  });
  await assert.rejects(() => loadAccountEntitlement(forbiddenClient, 'user-1'), (error) => typeof error === 'object' && error !== null && 'message' in error && error.message === 'permission denied');
  assert.equal(forbiddenAttempts, 1);
  const failed = getAppLogs().slice(failureLogCount).find((entry) => entry.event === 'account.sync.read_failed');
  assert.deepEqual({ stage: failed?.context.stage, count: failed?.context.count, statusCode: failed?.context.statusCode }, {
    stage: 'read-account-entitlements', count: 1, statusCode: 403,
  });
  assert.doesNotMatch(JSON.stringify(failed?.context), /user-1|permission denied/);
});

void test('ACCOUNT-028: account snapshots use one atomic replacement operation', async () => {
  const calls: Array<{ name: string; args: unknown }> = [];
  const client = { rpc: async (name: string, args: unknown) => { calls.push({ name, args }); return { data: '2026-10-21T12:00:00.000Z', error: null }; } } as never;
  await saveAccountData(client, 'user-1', { pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {} });
  assert.equal(calls.length, 1);
  assert.equal(calls[0]?.name, 'replace_account_snapshot');
});

void test('ACCOUNT-095: queued account saves use the latest successful revision, not a stale app snapshot', async () => {
  const userId = 'user-queued-revision';
  accountRevisionFor(userId).current = 'revision-0';
  const expectedRevisions: unknown[] = [];
  let nextRevision = 0;
  const client = { rpc: async (_name: string, args: { p_expected_revision: unknown }) => {
    expectedRevisions.push(args.p_expected_revision);
    nextRevision += 1;
    return { data: `revision-${nextRevision}`, error: null };
  } } as never;
  const staleSnapshot = {
    pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {},
    accountRevision: 'revision-0',
  };

  await enqueueAccountDataSave(client, userId, staleSnapshot);
  await enqueueAccountDataSave(client, userId, staleSnapshot);

  assert.deepEqual(expectedRevisions, ['revision-0', 'revision-1']);
});

void test('ACCOUNT-096: expected account conflicts use conflict error and unrelated errors remain ordinary failures', async () => {
  const snapshotConflict = { code: 'PT409', message: 'Account snapshot changed on another device' };
  const chatConflict = { code: 'PT409', message: 'Account data changed on another device' };
  const client = { rpc: async (name: string) => ({ data: null, error: name === 'replace_account_snapshot' ? snapshotConflict : chatConflict }) } as never;

  await assert.rejects(() => saveAccountData(client, 'user-snapshot-conflict', {
    pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {},
  }), (error) => error instanceof AccountSnapshotConflictError && error.cause === snapshotConflict);
  await assert.rejects(() => saveAccountChats(client, 'user-chat-conflict', []),
    (error) => error instanceof AccountSnapshotConflictError && error.cause === chatConflict);

  const legacySnapshotConflict = { code: '40001', message: 'Account snapshot changed on another device' };
  await assert.rejects(() => saveAccountData({ rpc: async () => ({ data: null, error: legacySnapshotConflict }) } as never, 'user-legacy-conflict', {
    pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {},
  }), (error: unknown) => error instanceof AccountSnapshotConflictError && error.cause === legacySnapshotConflict);
  const legacyChatConflict = { code: '40001', message: 'Account data changed on another device' };
  await assert.rejects(() => saveAccountChats({ rpc: async () => ({ data: null, error: legacyChatConflict }) } as never, 'user-legacy-chat-conflict', []),
    (error: unknown) => error instanceof AccountSnapshotConflictError && error.cause === legacyChatConflict);

  const unrelatedConflict = { code: 'PT409', message: 'Different conflict' };
  await assert.rejects(() => saveAccountData({ rpc: async () => ({ data: null, error: unrelatedConflict }) } as never, 'user-unrelated-conflict', {
    pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {},
  }), (error: unknown) => error === unrelatedConflict);
  const unrelatedSerialization = { code: '40001', message: 'could not serialize access due to a concurrent update' };
  await assert.rejects(() => saveAccountData({ rpc: async () => ({ data: null, error: unrelatedSerialization }) } as never, 'user-unrelated-serialization', {
    pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {},
  }), (error: unknown) => error === unrelatedSerialization);
});

void test('ACCOUNT-097: snapshot conflicts log the writer and both revisions without account data', async () => {
  const { getAppLogs } = await import('../lib/app-logger.ts');
  const expectedRevision = '2026-11-20T21:22:29.900Z';
  const currentRevision = '2026-11-20T21:22:30.650Z';
  const currentWriterId = 'b6f85a18-71c1-49c0-a9ad-69a30f24af06';
  accountRevisionFor('user-conflict-diagnostics').current = expectedRevision;
  const calls: Array<{ name: string; args: Record<string, unknown> }> = [];
  const initialLogCount = getAppLogs().length;
  const client = { rpc: async (name: string, args: Record<string, unknown>) => {
    calls.push({ name, args });
    return { data: null, error: {
      code: 'PT409', message: 'Account snapshot changed on another device',
      details: JSON.stringify({
        expectedRevision: expectedRevision.replace('Z', '+00:00'),
        currentRevision: currentRevision.replace('Z', '+00:00'),
        currentWriterId,
      }),
    } };
  } } as never;

  await assert.rejects(() => saveAccountData(client, 'user-conflict-diagnostics', {
    pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats: [], memories: [], settings: {}, accountRevision: expectedRevision,
  }), (error) => error instanceof AccountSnapshotConflictError);

  const context = getAppLogs().slice(initialLogCount).find((entry) => entry.event === 'account.sync.conflict_detected')?.context;
  assert.equal(calls[0]?.name, 'replace_account_snapshot');
  assert.match(String(calls[0]?.args.p_writer_id), /^[0-9a-f-]{36}$/i);
  assert.equal(context?.writerId, calls[0]?.args.p_writer_id);
  assert.equal(context?.saveType, 'snapshot');
  assert.equal(context?.errorCode, 'PT409');
  assert.equal(context?.expectedRevision, expectedRevision);
  assert.equal(context?.currentRevision, currentRevision);
  assert.equal(context?.currentWriterId, currentWriterId);
  assert.equal(context?.sameWriter, false);
  assert.equal(typeof context?.expectedRevisionAgeMs, 'number');
  assert.equal(typeof context?.writeDurationMs, 'number');
  assert.match(String(context?.writeId), /^[0-9a-f-]{36}$/i);
  assert.doesNotMatch(JSON.stringify(context), /user-conflict-diagnostics|account content/);
});

void test('NAV-SONG-GROUP-010: account snapshots preserve song order', () => {
  const score = normalizeScoreDraft({ title: 'Song', artist: '', sections: [] });
  assert.equal(score.ok, true);
  if (!score.ok) return;
  const rows = normalizeAccountData('user-1', { pinnedChords: [], songs: ['z', 'a'].map((id) => ({ id, title: id, score: score.value })), songGroups: [], guidedResults: [], chats: [], memories: [], settings: {} });
  assert.deepEqual(rows.songs.map((song) => song.position), [0, 1]);
  assert.deepEqual(accountReadOrder('songs'), ['position', 'id']);
});
