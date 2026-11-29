import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const migration = await readFile(new URL('../../supabase/migrations/20260917000000_normalized_account_data.sql', import.meta.url), 'utf8');
const songKeyMigration = await readFile(new URL('../../supabase/migrations/20261006000000_song_key.sql', import.meta.url), 'utf8').catch(() => '');
const pinnedVoicingMigration = await readFile(new URL('../../supabase/migrations/20261015000000_pinned_chord_voicings.sql', import.meta.url), 'utf8');
const conflictBaseMigration = await readFile(new URL('../../supabase/migrations/20261121000000_nonretryable_account_revision_conflicts.sql', import.meta.url), 'utf8');
const conflictDiagnosticsMigration = await readFile(new URL('../../supabase/migrations/20261121000002_account_sync_writer_diagnostics.sql', import.meta.url), 'utf8');

const tables = [
  'user_settings', 'account_entitlements', 'songs', 'song_groups', 'song_group_members', 'pinned_chords',
  'practice_results', 'conversations', 'messages', 'ai_memories', 'ai_credit_accounts',
  'ai_credit_ledger', 'spotify_connections',
];

void test('ACCOUNT-003/010 and AI-PERSIST-003/004: normalized account tables exist with ownership controls', () => {
  for (const table of tables) {
    assert.match(migration, new RegExp(`create table (if not exists )?public\\.${table}\\b`), `missing table ${table}`);
    if (table.startsWith('ai_credit_')) assert.match(migration, new RegExp(`alter table public\\.${table} enable row level security`), `missing RLS registration for ${table}`);
    else if (table === 'account_entitlements') assert.match(migration, /alter table public\.account_entitlements enable row level security/);
    else if (table === 'spotify_connections') assert.match(migration, /alter table public\.spotify_connections enable row level security/);
    else assert.match(migration, new RegExp(`'${table}'`), `missing RLS registration for ${table}`);
  }
  assert.match(migration, /alter table public\.%I enable row level security/);
  assert.match(migration, /auth\.uid\(\) = user_id/);
});

void test('SPOTIFY-CONNECTION-003: Spotify tokens have a service-only persistence boundary', () => {
  assert.match(migration, /create table public\.spotify_connections/);
  assert.match(migration, /refresh_token_encrypted text not null/);
  assert.match(migration, /access_token_encrypted text not null/);
  assert.match(migration, /alter table public\.spotify_connections enable row level security/);
  assert.match(migration, /revoke all on public\.spotify_connections from anon, authenticated/);
});

void test('AI-PERSIST-005/007/008: messages preserve payloads and enforce ordering and idempotency', () => {
  assert.match(migration, /payload jsonb not null/);
  assert.match(migration, /unique \(user_id, conversation_id, id\)/);
  assert.match(migration, /sequence_number integer not null/);
});

void test('AI-PERSIST-009: credit balances are readable but server-managed', () => {
  assert.doesNotMatch(migration, /create policy "Users own ai_credit_accounts"[^]*?for all/);
  assert.match(migration, /create policy "Users can read their own credit balance"[^]*?for select/);
  assert.match(migration, /create policy "Users can read their own credit ledger"[^]*?for select/);
  assert.match(migration, /create table if not exists public\.ai_credit_accounts/);
  assert.doesNotMatch(migration, /drop table if exists public\.ai_credit_accounts/);
});

void test('ACCOUNT-022/028: paid entitlement gates normalized writes and replacement is atomic', () => {
  assert.match(migration, /create or replace function public\.has_paid_entitlement/);
  assert.match(migration, /has_paid_entitlement\(auth\.uid\(\)\)/);
  assert.match(migration, /create or replace function public\.replace_account_snapshot/);
  assert.match(migration, /create or replace function public\.replace_account_chats/);
  assert.match(migration, /jsonb_populate_recordset/);
});

void test('ACCOUNT-097: account conflict metadata is returned by both save RPCs', () => {
  assert.match(conflictDiagnosticsMigration, /alter table public\.user_settings add column last_writer_id uuid/);
  assert.equal((conflictDiagnosticsMigration.match(/currentWriterId/g) ?? []).length, 2);
  assert.match(conflictDiagnosticsMigration, /replace_account_snapshot\([\s\S]+p_writer_id uuid/);
  assert.match(conflictDiagnosticsMigration, /replace_account_chats\([\s\S]+p_writer_id uuid/);
  assert.match(conflictDiagnosticsMigration, /return public\.replace_account_snapshot\(p_snapshot, p_preserve_chats, p_expected_revision, null\)/);
  assert.match(conflictDiagnosticsMigration, /'expectedRevision', p_expected_revision, 'currentRevision', current_revision, 'currentWriterId', current_writer_id/);
  assert.match(conflictDiagnosticsMigration, /pg_advisory_xact_lock/);
  assert.match(conflictDiagnosticsMigration, /raise sqlstate 'PT409'/);
  assert.match(conflictDiagnosticsMigration, /Account snapshot must contain exactly one settings row/);
  assert.match(conflictBaseMigration, /pg_advisory_xact_lock/);
});

void test('ACCOUNT-056/057/ACTIVITY-009: authenticated clients have privileges required by account sync', async () => {
  const grants = await readFile(new URL('../../supabase/migrations/20260927000000_account_sync_api_grants.sql', import.meta.url), 'utf8');
  const accountDataGrants = await readFile(new URL('../../supabase/migrations/20260927000001_paid_account_data_api_grants.sql', import.meta.url), 'utf8');
  const schema = await readFile(new URL('../../supabase/migrations/20260917000000_normalized_account_data.sql', import.meta.url), 'utf8');
  assert.match(grants, /grant select on public\.account_entitlements to authenticated/i, 'ACCOUNT-056: authenticated users can read their own entitlement');
  const normalizedGrant = accountDataGrants.match(/grant select, insert, update, delete on([\s\S]+?)to authenticated;/i);
  assert.ok(normalizedGrant, 'ACCOUNT-057: authenticated clients have the table privileges used by account sync');
  assert.deepEqual(normalizedGrant[1].split(',').map((table) => table.trim()).sort(), [
    'public.ai_memories', 'public.conversations', 'public.messages', 'public.pinned_chords',
    'public.practice_results', 'public.songs', 'public.song_group_members', 'public.song_groups', 'public.user_settings',
  ].sort(), 'ACCOUNT-057: grants cover every normalized account table and no unrelated table');
  assert.doesNotMatch(accountDataGrants, /grant [^;]*public\.spotify_connections/i, 'SPOTIFY-CONNECTION-003: Spotify tokens remain service-only');
  assert.match(grants, /grant select, insert on public\.practice_activity_events to authenticated/i, 'ACTIVITY-009: authenticated clients can read and append their own activity');
  for (const signature of ['has_paid_entitlement(uuid)', 'replace_account_snapshot(jsonb, boolean)', 'replace_account_chats(jsonb)']) {
    assert.match(schema, new RegExp(`grant execute on function public\\.${signature.replace(/[()]/g, '\\$&')} to authenticated`, 'i'), `authenticated sync needs ${signature}`);
  }
});

void test('ACCOUNT-035: songs persist the canonical score and Spotify track URL', () => {
  assert.match(migration, /score jsonb/);
  assert.match(migration, /spotify_track_url text/);
  assert.match(migration, /insert into public\.songs \(user_id, id, title, artist, transpose_offset, bpm, score, spotify_track_url\)/);
  assert.doesNotMatch(migration, /create table public\.(song_sections|section_chords|section_sequences)\b/);
});

void test('PIA-30-OVERVIEW-013: the song key persists as scalar song metadata through account snapshots', () => {
  assert.match(songKeyMigration, /alter table public\.songs\s+add column song_key text/);
  assert.match(songKeyMigration, /insert into public\.songs \([^)]*song_key[^)]*\)/);
  assert.match(songKeyMigration, /select [^;]*song_key[^;]*from jsonb_populate_recordset/);
});

void test('PINNED-VOICING-1: account snapshots preserve pinned chord voicings', () => {
  assert.match(pinnedVoicingMigration, /pinned_chord_voicings jsonb not null default '\{\}'::jsonb/);
  assert.match(pinnedVoicingMigration, /insert into public\.user_settings \([^)]*pinned_chord_voicings[^)]*\)/);
  assert.match(pinnedVoicingMigration, /coalesce\(pinned_chord_voicings, '\{\}'::jsonb\)/);
});

void test('NAV-11 / ADR-0008: device-local sidebar and undefined practice runs are not persisted', () => {
  assert.doesNotMatch(migration, /sidebar_collapsed/);
  assert.doesNotMatch(migration, /practice_runs|run_id/);
});

void test('ACCOUNT-037: MIDI device selections are absent from account schema', () => {
  assert.doesNotMatch(migration, /selected_midi_(input|output)_id/);
});
