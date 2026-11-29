import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

import { supabaseContext } from '../../scripts/supabase-local.mjs';

const context = await supabaseContext();
const auth = { persistSession: false, autoRefreshToken: false };
const admin = createClient(context.values.NEXT_PUBLIC_SUPABASE_URL, context.values.SUPABASE_SERVICE_ROLE_KEY, { auth });
const fixtureId = process.env.BREEZYPIANO_TEST_FIXTURE_ID ?? randomUUID();

const users = [
  { email: `harness-${fixtureId}-one@example.test`, password: `Harness-local-${fixtureId}-1` },
  { email: `harness-${fixtureId}-two@example.test`, password: `Harness-local-${fixtureId}-2` },
  { email: `harness-${fixtureId}-free@example.test`, password: `Harness-local-${fixtureId}-3` },
];
const created = [];

try {
  for (const credentials of users) {
    const { data, error } = await admin.auth.admin.createUser({ ...credentials, email_confirm: true });
    if (error) throw error;
    created.push(data.user.id);
  }

  const { error: entitlementError } = await admin.from('account_entitlements').insert([
    { user_id: created[0], tier: 'pianista' },
    { user_id: created[1], tier: 'virtuoso' },
  ]);
  if (entitlementError) throw entitlementError;

  const clients = [];
  for (const credentials of users) {
    const client = createClient(context.values.NEXT_PUBLIC_SUPABASE_URL, context.values.NEXT_PUBLIC_SUPABASE_ANON_KEY, { auth });
    const { data, error } = await client.auth.signInWithPassword(credentials);
    if (error) throw error;
    assert.ok(data.session, 'HARNESS-SUPABASE-003: local Auth returns a session');
    clients.push(client);
  }

  const { data: entitlement, error: entitlementReadError } = await clients[0]
    .from('account_entitlements').select('tier').eq('user_id', created[0]).single();
  assert.equal(entitlementReadError, null, 'ACCOUNT-056: authenticated user can read own entitlement');
  assert.equal(entitlement.tier, 'pianista', 'ACCOUNT-056: own entitlement tier is available');
  const { data: otherEntitlements, error: otherEntitlementError } = await clients[1]
    .from('account_entitlements').select('tier').eq('user_id', created[0]);
  assert.equal(otherEntitlementError, null, 'ACCOUNT-056: reading another entitlement is allowed but scoped by RLS');
  assert.deepEqual(otherEntitlements, [], 'ACCOUNT-056: another user cannot read entitlement details');

  const carryoverChoice = { user_id: created[0], decision: 'carry', completed_at: null };
  const { error: carryoverWriteError } = await clients[0].from('account_data_carryover').upsert(carryoverChoice, { onConflict: 'user_id', ignoreDuplicates: true });
  assert.equal(carryoverWriteError, null, 'ACCOUNT-069: paid account can store its carryover decision');
  const { data: ownCarryover, error: carryoverReadError } = await clients[0].from('account_data_carryover').select('decision,completed_at').eq('user_id', created[0]).single();
  assert.equal(carryoverReadError, null, 'ACCOUNT-069: paid account can read its carryover decision');
  assert.equal(ownCarryover.decision, 'carry', 'ACCOUNT-069: carryover decision round-trips');
  const { data: otherCarryover, error: otherCarryoverError } = await clients[1].from('account_data_carryover').select('decision').eq('user_id', created[0]);
  assert.equal(otherCarryoverError, null, 'ACCOUNT-069: decision reads remain scoped by RLS');
  assert.deepEqual(otherCarryover, [], 'ACCOUNT-069: another account cannot read the decision');
  const { error: freeCarryoverError } = await clients[2].from('account_data_carryover').insert({ user_id: created[2], decision: 'skip' });
  assert.ok(freeCarryoverError, 'ACCOUNT-069: free accounts cannot write paid carryover decisions');

  const activity = {
    user_id: created[0], id: randomUUID(), occurred_at: new Date().toISOString(),
    kind: 'view_selected', song_id: null, attempt_id: null, event: { view: 'settings' },
  };
  const { error: activityWriteError } = await clients[0]
    .from('practice_activity_events').upsert(activity, { onConflict: 'user_id,id', ignoreDuplicates: true });
  assert.equal(activityWriteError, null, 'ACTIVITY-009: authenticated user can append own activity');
  const { data: activityRows, error: activityReadError } = await clients[0]
    .from('practice_activity_events').select('event').eq('id', activity.id).single();
  assert.equal(activityReadError, null, 'ACTIVITY-009: authenticated user can read own activity');
  assert.deepEqual(activityRows.event, activity.event, 'ACTIVITY-009: own activity round-trips');
  const { data: otherActivity, error: otherActivityError } = await clients[1]
    .from('practice_activity_events').select('event').eq('id', activity.id);
  assert.equal(otherActivityError, null, 'ACTIVITY-009: another user activity query stays within RLS');
  assert.deepEqual(otherActivity, [], 'ACTIVITY-009: another user cannot read activity details');

  const renamedSongId = `${fixtureId}-renamed-song`;
  const titleHistory = [
    { user_id: created[0], id: randomUUID(), occurred_at: new Date(Date.now() - 30_000).toISOString(), kind: 'song_edited', song_id: renamedSongId, attempt_id: null, event: { songTitle: 'Zebra' } },
    { user_id: created[0], id: randomUUID(), occurred_at: new Date(Date.now() - 20_000).toISOString(), kind: 'song_edited', song_id: renamedSongId, attempt_id: null, event: { songTitle: 'Alpha' } },
    { user_id: created[0], id: randomUUID(), occurred_at: new Date(Date.now() - 10_000).toISOString(), kind: 'song_selected', song_id: renamedSongId, attempt_id: null, event: {} },
  ];
  const { error: titleHistoryError } = await clients[0].from('practice_activity_events').insert(titleHistory);
  assert.equal(titleHistoryError, null, 'AI-ACTIVITY-015: song title history is recorded');
  const { data: activitySummary, error: activitySummaryError } = await clients[0]
    .rpc('practice_activity_all_time_summary', { p_through: new Date().toISOString() });
  assert.equal(activitySummaryError, null, 'AI-ACTIVITY-015: authenticated users can read their activity summary');
  assert.equal(activitySummary.songs.find(({ id }) => id === renamedSongId)?.title, 'Alpha', 'AI-ACTIVITY-015: the latest non-null song title appears in summaries');

  const score = { schemaVersion: 1, ticksPerQuarter: 960, title: 'Local RLS proof', artist: 'Harness', sections: [], measures: [], staves: [], voices: [], notes: [], rests: [], chordAnnotations: [], relations: [], tempoMap: [{ startTick: 0, bpm: 100 }], repeats: [], dynamics: [] };
  const song = { user_id: created[0], id: `${fixtureId}-song`, title: 'Local RLS proof', artist: 'Harness', song_key: 'F#m', score, spotify_track_url: null };
  const { error: insertError } = await clients[0].from('songs').upsert(song);
  assert.equal(insertError, null, 'HARNESS-SUPABASE-003: user can write own normalized song');

  const { data: ownData, error: ownReadError } = await clients[0].from('songs').select('title,score,song_key,spotify_track_url').eq('id', song.id).single();
  assert.equal(ownReadError, null, 'HARNESS-SUPABASE-003: user can read own normalized song');
  assert.equal(ownData.title, song.title, 'HARNESS-SUPABASE-003: normalized song round-trips');
  assert.deepEqual(ownData.score, score, 'ACCOUNT-035: canonical score graph round-trips');
  assert.equal(ownData.song_key, 'F#m', 'PIA-30-OVERVIEW-013: song key round-trips in normalized song data');
  assert.equal(ownData.spotify_track_url, null, 'ACCOUNT-035: optional Spotify track URL round-trips');

  const groupId = `${fixtureId}-group`;
  const { error: groupError } = await clients[0].from('song_groups').insert({ user_id: created[0], id: groupId, name: 'Local group' });
  assert.equal(groupError, null, 'ACCOUNT-023: paid account can write normalized song groups');
  const { error: memberError } = await clients[0].from('song_group_members').insert({ user_id: created[0], group_id: groupId, song_id: song.id, position: 0 });
  assert.equal(memberError, null, 'ACCOUNT-023: paid account can write normalized group membership');

  const snapshot = {
    userSettings: [{ user_id: created[0], show_note_names: true }],
    songs: [{ ...song, transpose_offset: 0, bpm: 100, position: 7 }],
    songGroups: [{ user_id: created[0], id: groupId, name: 'Local group' }],
    songGroupMembers: [{ user_id: created[0], group_id: groupId, song_id: song.id, position: 0 }],
    pinnedChords: [], practiceResults: [],
    conversations: [], messages: [], memories: [],
  };
  const { error: snapshotError } = await clients[0].rpc('replace_account_snapshot', { p_snapshot: snapshot });
  assert.equal(snapshotError, null, 'ACCOUNT-028: paid account replacement is atomic');
  const { data: snapshotSong, error: snapshotSongError } = await clients[0].from('songs').select('song_key,position').eq('id', song.id).single();
  assert.equal(snapshotSongError, null, 'PIA-30-OVERVIEW-013: account snapshot restores a song key');
  assert.equal(snapshotSong.position, 7, 'NAV-SONG-GROUP-010: snapshot preserves song order');
  assert.equal(snapshotSong.song_key, 'F#m', 'PIA-30-OVERVIEW-013: account snapshot preserves the edited song key');
  const { data: accountRevision, error: accountRevisionError } = await clients[0]
    .from('user_settings').select('updated_at').eq('user_id', created[0]).single();
  assert.equal(accountRevisionError, null, 'ACCOUNT-029: chat replacement reads the current account revision');
  const snapshotWriterId = randomUUID();
  const { data: writtenRevision, error: writerSnapshotError } = await clients[0].rpc('replace_account_snapshot', {
    p_snapshot: snapshot, p_preserve_chats: false, p_expected_revision: accountRevision.updated_at, p_writer_id: snapshotWriterId,
  });
  assert.equal(writerSnapshotError, null, 'ACCOUNT-097: snapshots accept a writer ID');
  assert.equal(typeof writtenRevision, 'string', 'ACCOUNT-097: snapshots return the new revision');
  const { data: savedWriter } = await clients[0].from('user_settings').select('last_writer_id').eq('user_id', created[0]).single();
  assert.equal(savedWriter.last_writer_id, snapshotWriterId, 'ACCOUNT-097: snapshots persist the writer ID');
  const { error: staleSnapshotError } = await clients[0].rpc('replace_account_snapshot', {
    p_snapshot: snapshot, p_preserve_chats: false, p_expected_revision: accountRevision.updated_at, p_writer_id: randomUUID(),
  });
  assert.equal(staleSnapshotError?.code, 'PT409', 'ACCOUNT-097: stale snapshots remain rejected');
  assert.deepEqual(JSON.parse(staleSnapshotError.details), {
    expectedRevision: accountRevision.updated_at, currentRevision: writtenRevision, currentWriterId: snapshotWriterId,
  }, 'ACCOUNT-097: snapshot conflicts return safe writer and revision details');
  const { data: legacySnapshotRevision, error: legacySnapshotError } = await clients[0].rpc('replace_account_snapshot', {
    p_snapshot: snapshot, p_preserve_chats: false, p_expected_revision: writtenRevision,
  });
  assert.equal(legacySnapshotError, null, 'ACCOUNT-097: legacy snapshot saves remain compatible');
  const { data: clearedSnapshotWriter } = await clients[0].from('user_settings').select('last_writer_id').eq('user_id', created[0]).single();
  assert.equal(clearedSnapshotWriter.last_writer_id, null, 'ACCOUNT-097: legacy snapshot saves clear unknown writer attribution');

  for (const table of ['user_settings', 'songs', 'song_groups', 'song_group_members', 'pinned_chords', 'practice_results', 'conversations', 'messages', 'ai_memories']) {
    const { error } = await clients[0].from(table).select('*').eq('user_id', created[0]);
    assert.equal(error, null, `ACCOUNT-057: paid account can hydrate ${table}`);
  }

  const { data: legacyChatRevision, error: legacyChatError } = await clients[0].rpc('replace_account_chats', {
    p_snapshot: { conversations: [], messages: [] }, p_expected_revision: legacySnapshotRevision,
  });
  assert.equal(legacyChatError, null, 'ACCOUNT-097: existing chat clients remain compatible');
  const { data: legacyWriter } = await clients[0].from('user_settings').select('last_writer_id').eq('user_id', created[0]).single();
  assert.equal(legacyWriter.last_writer_id, null, 'ACCOUNT-097: legacy saves clear unknown writer attribution');
  const chatWriterId = randomUUID();
  const { data: chatRevision, error: chatSnapshotError } = await clients[0].rpc('replace_account_chats', {
    p_snapshot: {
      conversations: [{ user_id: created[0], id: `${fixtureId}-chat`, name: 'Harness chat', created_at: new Date().toISOString(), updated_at: new Date().toISOString() }],
      messages: [{ user_id: created[0], id: `${fixtureId}-message`, conversation_id: `${fixtureId}-chat`, sequence_number: 0, role: 'user', payload: { content: 'Hello' }, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }],
    },
    p_expected_revision: legacyChatRevision,
    p_writer_id: chatWriterId,
  });
  assert.equal(chatSnapshotError, null, 'ACCOUNT-029: paid account chat replacement is atomic');
  assert.equal(typeof chatRevision, 'string', 'ACCOUNT-097: chat saves return the new revision');
  const { error: staleChatError } = await clients[0].rpc('replace_account_chats', {
    p_snapshot: { conversations: [], messages: [] }, p_expected_revision: legacyChatRevision, p_writer_id: randomUUID(),
  });
  assert.equal(staleChatError?.code, 'PT409', 'ACCOUNT-097: stale chat saves remain rejected');
  assert.deepEqual(JSON.parse(staleChatError.details), {
    expectedRevision: legacyChatRevision, currentRevision: chatRevision, currentWriterId: chatWriterId,
  }, 'ACCOUNT-097: chat conflicts return safe writer and revision details');

  const { error: duplicateIdsError } = await clients[1].rpc('replace_account_chats', {
    p_snapshot: {
      conversations: [{ user_id: created[1], id: `${fixtureId}-chat`, name: 'Another account chat', created_at: new Date().toISOString(), updated_at: new Date().toISOString() }],
      messages: [{ user_id: created[1], id: `${fixtureId}-message`, conversation_id: `${fixtureId}-chat`, sequence_number: 0, role: 'user', payload: { content: 'Same IDs, different owner' }, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }],
    },
  });
  assert.equal(duplicateIdsError, null, 'ACCOUNT-047: different users can own matching conversation and message IDs');

  const { data: otherData, error: otherReadError } = await clients[1].from('songs').select('title').eq('id', song.id);
  assert.equal(otherReadError, null, 'HARNESS-SUPABASE-004: RLS hides another user data');
  assert.deepEqual(otherData, [], 'HARNESS-SUPABASE-004: RLS returns no other user rows');

  const { error: forbiddenWriteError } = await clients[1].from('songs').insert({ ...song, id: `${fixtureId}-cross-user`, user_id: created[0] });
  assert.ok(forbiddenWriteError, 'HARNESS-SUPABASE-004: RLS rejects another user write');

  const { error: freeWriteError } = await clients[2].from('songs').insert({ user_id: created[2], id: 'free-song', title: 'Blocked', artist: 'Harness' });
  assert.ok(freeWriteError, 'ACCOUNT-022: free authenticated users cannot write normalized data');

  const { error: memoryError } = await clients[0].from('ai_memories').insert({
    user_id: created[0], id: `${fixtureId}-memory`, category: 'goal', content: 'Learn piano',
    created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
  });
  assert.equal(memoryError, null, 'AI-MEMORY-022: authenticated memories persist in Supabase');

  const { error: removeSettingsError } = await admin.from('user_settings').delete().eq('user_id', created[0]);
  assert.equal(removeSettingsError, null, 'ACCOUNT-089: the fixture can model an account without settings');
  const { data: firstChatRevision, error: firstChatSaveError } = await clients[0].rpc('replace_account_chats', {
    p_snapshot: { conversations: [], messages: [] }, p_expected_revision: null,
  });
  assert.equal(firstChatSaveError, null, 'ACCOUNT-089: first chat save works before an account snapshot');
  assert.equal(typeof firstChatRevision, 'string', 'ACCOUNT-089: first chat save creates a revision row');

  const { data: firstCredit, error: firstCreditError } = await admin.rpc('consume_ai_credits', {
    p_user_id: created[0], p_monthly_credits: 100, p_cost: 100,
  });
  assert.equal(firstCreditError, null, 'HARNESS-SUPABASE-003: credit RPC is available');
  assert.equal(firstCredit, true, 'HARNESS-SUPABASE-003: initial credit balance is available');

  const { data: secondCredit, error: secondCreditError } = await admin.rpc('consume_ai_credits', {
    p_user_id: created[0], p_monthly_credits: 100, p_cost: 1,
  });
  assert.equal(secondCreditError, null, 'HARNESS-SUPABASE-003: credit exhaustion RPC is available');
  assert.equal(secondCredit, false, 'HARNESS-SUPABASE-003: exhausted credits reject requests');

  console.log(JSON.stringify({ projectId: context.projectId, fixtureId, configured: true, users: 3, rls: true, credits: true }));
} finally {
  await Promise.all(created.map((id) => admin.auth.admin.deleteUser(id)));
}
