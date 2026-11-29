import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountData } from './account-persistence';
import { normalizeAccountData, requireValidScoreGraph, type NormalizedAccountRows } from './account-sync.ts';
import { createCoalescingSaveQueue } from './chat-persistence.ts';
import { projectScoreToSongSections } from './score-song-storage.ts';
import { logAppEvent } from './app-logger.ts';
import { reportAppWarning } from './app-diagnostics.ts';

type Row = Record<string, unknown>;
type Table = keyof NormalizedAccountRows;
const accountRevisions = new Map<string, { current: string | null }>();
const accountWriterId = crypto.randomUUID();
export const accountRevisionFor = (userId: string) => {
  let revision = accountRevisions.get(userId);
  if (!revision) { revision = { current: null }; accountRevisions.set(userId, revision); }
  return revision;
};

const tables: Record<Table, string> = {
  userSettings: 'user_settings', songs: 'songs', songGroups: 'song_groups', songGroupMembers: 'song_group_members',
  pinnedChords: 'pinned_chords',
  practiceResults: 'practice_results', conversations: 'conversations', messages: 'messages', memories: 'ai_memories',
};

const readOrders: Record<string, string[]> = {
  songs: ['position', 'id'], song_groups: ['id'], song_group_members: ['group_id', 'position', 'song_id'],
  pinned_chords: ['chord_name'], practice_results: ['id'], conversations: ['id'],
  messages: ['conversation_id', 'sequence_number', 'id'], ai_memories: ['id'],
};

export const accountReadOrder = (table: string) => readOrders[table] ?? ['id'];

type AccountReadResult<T> = { data: T | null; error: { message: string } | null; status: number };
const accountReadMaxAttempts = 3;
const isRetryableAccountReadStatus = (statusCode: number) =>
  statusCode === 0 || statusCode === 429 || statusCode >= 500;
const canRetryAccountRead = (attempt: number, error: unknown, statusCode: number | null) =>
  attempt < accountReadMaxAttempts - 1 && (error instanceof TypeError || (statusCode !== null && isRetryableAccountReadStatus(statusCode)));
const waitBeforeAccountReadRetry = (attempt: number) =>
  new Promise((resolve) => setTimeout(resolve, 100 * 2 ** attempt));
const logAccountReadFailure = (resource: string, attempt: number, statusCode: number, errorName?: string) =>
  logAppEvent('account.sync.read_failed', {
    feature: 'account', operation: 'sync', stage: `read-${resource}`, count: attempt, statusCode,
    ...(errorName ? { errorName } : {}),
  }, 'warn');
const logAccountReadRecovery = (resource: string, attempt: number, statusCode: number) =>
  logAppEvent('account.sync.read_recovered', {
    feature: 'account', operation: 'sync', stage: `read-${resource}`, count: attempt, statusCode,
  });
const logAccountReadRecoveryIfNeeded = (resource: string, attempt: number, statusCode: number) => {
  if (attempt === 0) return;
  logAccountReadRecovery(resource, attempt, statusCode);
};

export const retryAccountRead = async <T>(request: () => PromiseLike<AccountReadResult<T>>, resource: string): Promise<T | null> => {
  for (let attempt = 0; attempt < accountReadMaxAttempts; attempt += 1) {
    let result: AccountReadResult<T>;
    try {
      result = await request();
    } catch (error) {
      if (canRetryAccountRead(attempt, error, null)) {
        await waitBeforeAccountReadRetry(attempt);
        continue;
      }
      logAccountReadFailure(resource, attempt + 1, 0, error instanceof Error ? error.name : 'Error');
      throw error;
    }
    if (!result.error) {
      logAccountReadRecoveryIfNeeded(resource, attempt, result.status);
      return result.data;
    }
    if (!canRetryAccountRead(attempt, result.error, result.status)) {
      logAccountReadFailure(resource, attempt + 1, result.status);
      throw result.error;
    }
    await waitBeforeAccountReadRetry(attempt);
  }
  throw new Error('Account read retry limit exceeded.');
};

export const readAllRows = async <T>(fetchPage: (from: number, to: number) => Promise<T[]> | T[], pageSize = 1000) => {
  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const page = await fetchPage(from, from + pageSize - 1);
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
};

const read = async (client: SupabaseClient, table: string, userId: string) => readAllRows(async (from, to) => {
  let query = client.from(table).select('*').eq('user_id', userId);
  for (const column of accountReadOrder(table)) query = query.order(column, { ascending: true });
  const rows = await retryAccountRead(() => query.range(from, to), table);
  return (rows ?? []) as Row[];
});

export class AccountSnapshotConflictError extends Error {
  constructor(cause?: unknown) {
    super('Account data changed since this device last synced.', cause === undefined ? undefined : { cause });
    this.name = 'AccountSnapshotConflictError';
  }
}

type ConflictDetails = { expectedRevision?: string | null; currentRevision?: string | null; currentWriterId?: string | null };

const parseRevision = (value: unknown) => {
  if (typeof value !== 'string') return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : null;
};

const parseConflictDetails = (details: unknown): ConflictDetails => {
  if (typeof details !== 'string') return {};
  try {
    const parsed = JSON.parse(details) as Record<string, unknown>;
    return {
      expectedRevision: parseRevision(parsed.expectedRevision),
      currentRevision: parseRevision(parsed.currentRevision),
      currentWriterId: typeof parsed.currentWriterId === 'string' && /^[0-9a-f-]{36}$/i.test(parsed.currentWriterId) ? parsed.currentWriterId : null,
    };
  } catch { return {}; }
};

const ageMs = (revision: string | null) => {
  if (!revision) return undefined;
  const age = Date.now() - Date.parse(revision);
  return Number.isFinite(age) ? Math.max(0, age) : undefined;
};

const optionalContext = (key: string, value: unknown) => value === undefined || value === null ? {} : { [key]: value };
const revisionAgeContext = (key: string, revision: string | null) => optionalContext(key, ageMs(revision));

const recordRevisionConflict = (error: { code?: string; details?: unknown }, saveType: 'snapshot' | 'chats', writeId: string, startedAt: number) => {
  const details = parseConflictDetails(error.details);
  const context = {
    feature: 'account', operation: 'sync', stage: 'revision-conflict', saveType, errorCode: error.code ?? '40001',
    writeId, writerId: accountWriterId, ...details,
    ...revisionAgeContext('expectedRevisionAgeMs', details.expectedRevision ?? null),
    ...revisionAgeContext('currentRevisionAgeMs', details.currentRevision ?? null),
    writeDurationMs: Math.max(0, Date.now() - startedAt),
    ...optionalContext('sameWriter', details.currentWriterId ? details.currentWriterId === accountWriterId : undefined),
  };
  logAppEvent('account.sync.conflict_detected', context, 'warn');
  reportAppWarning(context);
};

const isAccountSnapshotConflict = (error: { code?: string; message?: string } | null, message: string) =>
  (error?.code === '40001' || error?.code === 'PT409') && error.message === message;

const replace = async (client: SupabaseClient, normalized: NormalizedAccountRows, expectedRevision: string | null, preserveChats = false) => {
  const writeId = crypto.randomUUID();
  const startedAt = Date.now();
  const result = await client.rpc('replace_account_snapshot', { p_snapshot: normalized, p_preserve_chats: preserveChats, p_expected_revision: expectedRevision, p_writer_id: accountWriterId });
  if (isAccountSnapshotConflict(result.error, 'Account snapshot changed on another device')) {
    recordRevisionConflict(result.error!, 'snapshot', writeId, startedAt);
    throw new AccountSnapshotConflictError(result.error);
  }
  if (result.error) throw result.error;
  if (typeof result.data !== 'string') throw new Error('Account save did not return its new revision.');
  return result.data;
};

const groupBy = (rows: Row[], key: string) => rows.reduce<Record<string, Row[]>>((groups, row) => {
  const value = String(row[key]);
  (groups[value] ??= []).push(row);
  return groups;
}, {});

const timestamp = (value: unknown) => {
  const parsed = Date.parse(String(value));
  return Number.isFinite(parsed) ? parsed : 0;
};

export const denormalizeAccountRows = (rows: NormalizedAccountRows): AccountData => {
  const songs = rows.songs.map((song) => {
    const score = requireValidScoreGraph(song.score);
    return {
      id: song.id, title: song.title, artist: song.artist, bpm: song.bpm, transposeOffset: song.transpose_offset,
      ...(typeof song.song_key === 'string' ? { songKey: song.song_key } : {}),
      score, sections: projectScoreToSongSections(score),
      ...(typeof song.spotify_track_url === 'string' ? { spotifyTrackUrl: song.spotify_track_url } : {}),
    };
  });
  const membersBySongGroup = groupBy(rows.songGroupMembers, 'group_id');
  const songGroups = rows.songGroups.map((group) => ({ id: group.id, name: group.name, songIds: (membersBySongGroup[String(group.id)] ?? []).sort((a, b) => Number(a.position) - Number(b.position)).map((member) => member.song_id) }));
  const conversations = groupBy(rows.messages, 'conversation_id');
  const chats = rows.conversations.map((conversation) => ({ id: conversation.id, name: conversation.name, createdAt: timestamp(conversation.created_at), updatedAt: timestamp(conversation.updated_at), messages: (conversations[String(conversation.id)] ?? []).sort((a, b) => Number(a.sequence_number) - Number(b.sequence_number)).map((message) => message.payload) }));
  const settings = rows.userSettings[0] ?? {};
  const settingNames: Record<string, string> = { show_note_names: 'showNoteNames', play_midi_sounds: 'playMidiSounds', play_speaker_through_midi: 'playSpeakerThroughMidi', lenient_midi_matching: 'lenientMidiMatching', verbose_guide_logging: 'verboseGuideLogging', ai_voice_enabled: 'aiVoiceEnabled', ai_transcription_enabled: 'aiTranscriptionEnabled', ai_realtime_enabled: 'aiRealtimeEnabled', ai_auto_send_enabled: 'aiAutoSendEnabled', pinned_chord_voicings: 'pinnedChordVoicings' };
  const cleanSettings: Record<string, unknown> = {};
  for (const [source, target] of Object.entries(settingNames)) if (source in settings) cleanSettings[target] = settings[source];
  return {
    songs, songGroups, pinnedChords: rows.pinnedChords.map((row) => row.chord_name), guidedResults: rows.practiceResults.map((row) => ({ id: row.id, songId: row.song_id, sectionId: row.section_id, targetChord: row.target_chord, playedNotes: row.played_notes, matched: row.matched, timestamp: timestamp(row.recorded_at), timingOffsetMs: row.timing_offset_ms ?? undefined, timingSource: row.timing_source ?? undefined })), chats, memories: rows.memories.map((row) => ({ id: row.id, category: row.category, content: row.content, createdAt: timestamp(row.created_at), updatedAt: timestamp(row.updated_at) })), settings: cleanSettings,
  };
};

export const loadAccountData = async (client: SupabaseClient, userId: string): Promise<AccountData | null> => {
  const settings = await retryAccountRead(() => client.from('user_settings').select('*').eq('user_id', userId).maybeSingle(), 'user-settings') as Row | null;
  if (!settings) {
    accountRevisionFor(userId).current = null;
    return null;
  }
  const rows = {} as NormalizedAccountRows;
  for (const [key, table] of Object.entries(tables) as Array<[Table, string]>) rows[key] = key === 'userSettings' ? [settings as Row] : await read(client, table, userId);
  const account = { ...denormalizeAccountRows(rows), accountRevision: String(settings.updated_at) };
  accountRevisionFor(userId).current = account.accountRevision;
  return account;
};

export const loadAccountEntitlement = async (client: SupabaseClient, userId: string) => {
  return await retryAccountRead(() => client.from('account_entitlements').select('tier').eq('user_id', userId).maybeSingle(), 'account-entitlements') as { tier?: unknown } | null;
};

export type AccountCarryoverDecision = { decision: 'carry' | 'skip'; completed: boolean };

export const loadAccountCarryoverDecision = async (client: SupabaseClient, userId: string): Promise<AccountCarryoverDecision | null> => {
  const result = await retryAccountRead(() => client.from('account_data_carryover').select('decision,completed_at').eq('user_id', userId).maybeSingle(), 'account-carryover') as Row | null;
  return result ? { decision: result.decision as 'carry' | 'skip', completed: Boolean(result.completed_at) } : null;
};

export const chooseAccountCarryover = async (client: SupabaseClient, userId: string, decision: 'carry' | 'skip') => {
  const result = await client.from('account_data_carryover').upsert({
    user_id: userId, decision, completed_at: decision === 'skip' ? new Date().toISOString() : null,
  }, { onConflict: 'user_id', ignoreDuplicates: true });
  if (result.error) throw result.error;
  const saved = await loadAccountCarryoverDecision(client, userId);
  if (!saved) throw new Error('Could not record the account data carryover choice.');
  return saved;
};

export const completeAccountCarryover = async (client: SupabaseClient, userId: string) => {
  const result = await client.from('account_data_carryover').update({ completed_at: new Date().toISOString() })
    .eq('user_id', userId).eq('decision', 'carry').is('completed_at', null).select('user_id').maybeSingle();
  if (result.error) throw result.error;
  if (!result.data) {
    const current = await loadAccountCarryoverDecision(client, userId);
    if (!current?.completed) throw new Error('Could not finish the account data carryover.');
  }
};

export const loadAccountChats = async (client: SupabaseClient, userId: string) => {
  const conversations = await read(client, 'conversations', userId);
  const messages = await read(client, 'messages', userId);
  const messagesByConversation = groupBy(messages, 'conversation_id');
  return conversations.map((conversation) => ({
    id: conversation.id,
    name: conversation.name,
    createdAt: timestamp(conversation.created_at),
    updatedAt: timestamp(conversation.updated_at),
    messages: (messagesByConversation[String(conversation.id)] ?? [])
      .sort((a, b) => Number(a.sequence_number) - Number(b.sequence_number))
      .map((message) => message.payload),
  }));
};

export const saveAccountData = async (client: SupabaseClient, userId: string, data: AccountData, preserveExistingChats = false) => {
  const normalized = normalizeAccountData(userId, data);
  const expectedRevision = Object.hasOwn(data, 'accountRevision') ? data.accountRevision ?? null : accountRevisionFor(userId).current;
  const accountRevision = await replace(client, normalized, expectedRevision, preserveExistingChats);
  accountRevisionFor(userId).current = accountRevision;
  return { ...normalized, accountRevision };
};

export const saveAccountChats = async (client: SupabaseClient, userId: string, chats: unknown[]) => {
  const normalized = normalizeAccountData(userId, { pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats, memories: [], settings: {} });
  const writeId = crypto.randomUUID();
  const startedAt = Date.now();
  const result = await client.rpc('replace_account_chats', {
    p_snapshot: { conversations: normalized.conversations, messages: normalized.messages },
    p_expected_revision: accountRevisionFor(userId).current,
    p_writer_id: accountWriterId,
  });
  if (isAccountSnapshotConflict(result.error, 'Account data changed on another device')) {
    recordRevisionConflict(result.error!, 'chats', writeId, startedAt);
    throw new AccountSnapshotConflictError(result.error);
  }
  if (result.error) throw result.error;
  if (typeof result.data !== 'string') throw new Error('Chat save did not return the account revision.');
  accountRevisionFor(userId).current = result.data;
};

const accountSaveQueues = new Map<string, ReturnType<typeof createCoalescingSaveQueue>>();
const accountSaveQueue = (userId: string) => {
  let queue = accountSaveQueues.get(userId);
  if (!queue) {
    queue = createCoalescingSaveQueue();
    accountSaveQueues.set(userId, queue);
  }
  return queue;
};

export const enqueueAccountDataSave = (client: SupabaseClient, userId: string, data: AccountData, preserveExistingChats = false) => {
  return accountSaveQueue(userId)('data', async () => {
    await saveAccountData(client, userId, { ...data, accountRevision: accountRevisionFor(userId).current }, preserveExistingChats);
  });
};

export const discardPendingAccountDataSave = (userId: string) => accountSaveQueues.get(userId)?.discard('data');

export const enqueueAccountChatSave = (client: SupabaseClient, userId: string, chats: unknown[]) =>
  accountSaveQueue(userId)('chats', () => saveAccountChats(client, userId, chats));
