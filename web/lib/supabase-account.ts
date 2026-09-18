import type { SupabaseClient } from '@supabase/supabase-js';
import type { AccountData } from './account-persistence';
import { normalizeAccountData, type NormalizedAccountRows } from './account-sync.ts';

type Row = Record<string, unknown>;
type Table = keyof NormalizedAccountRows;

const tables: Record<Table, string> = {
  userSettings: 'user_settings', songs: 'songs', songGroups: 'song_groups', songGroupMembers: 'song_group_members',
  songSections: 'song_sections', sectionChords: 'section_chords', sectionLyricChords: 'section_lyric_chords',
  sectionChordGroups: 'section_chord_groups', sectionChordGroupMembers: 'section_chord_group_members',
  sectionSequences: 'section_sequences', sectionSequenceNotes: 'section_sequence_notes', pinnedChords: 'pinned_chords',
  practiceRuns: 'practice_runs', practiceResults: 'practice_results', conversations: 'conversations', messages: 'messages', memories: 'ai_memories',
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
  const result = await client.from(table).select('*').eq('user_id', userId).range(from, to);
  if (result.error) throw result.error;
  return (result.data ?? []) as Row[];
});

const writeRows = async (client: SupabaseClient, table: string, rows: Row[]) => {
  if (!rows.length) return;
  const result = await client.from(table).upsert(rows);
  if (result.error) throw result.error;
};

const replace = async (client: SupabaseClient, userId: string, normalized: NormalizedAccountRows) => {
  const deleteOrder: Table[] = ['messages', 'sectionSequenceNotes', 'sectionSequences', 'sectionChordGroupMembers', 'sectionChordGroups', 'sectionLyricChords', 'sectionChords', 'songSections', 'songGroupMembers', 'songGroups', 'practiceResults', 'practiceRuns', 'pinnedChords', 'memories', 'conversations', 'songs', 'userSettings'];
  for (const key of deleteOrder) {
    const result = await client.from(tables[key]).delete().eq('user_id', userId);
    if (result.error) throw result.error;
  }
  const insertOrder: Table[] = ['userSettings', 'songs', 'songGroups', 'songGroupMembers', 'songSections', 'sectionChords', 'sectionLyricChords', 'sectionChordGroups', 'sectionChordGroupMembers', 'sectionSequences', 'sectionSequenceNotes', 'pinnedChords', 'practiceRuns', 'practiceResults', 'conversations', 'messages', 'memories'];
  for (const key of insertOrder) await writeRows(client, tables[key], normalized[key]);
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
  const sectionsBySong = groupBy(rows.songSections, 'song_id');
  const chordsBySection = groupBy(rows.sectionChords, 'section_id');
  const lyricsBySection = groupBy(rows.sectionLyricChords, 'section_id');
  const groupsBySection = groupBy(rows.sectionChordGroups, 'section_id');
  const membersByGroup = groupBy(rows.sectionChordGroupMembers, 'group_id');
  const sequencesByChord = groupBy(rows.sectionSequences, 'chord_id');
  const notesBySequence = groupBy(rows.sectionSequenceNotes, 'sequence_id');
  const songs = rows.songs.map((song) => ({
    id: song.id, title: song.title, artist: song.artist, bpm: song.bpm, transposeOffset: song.transpose_offset,
    sections: (sectionsBySong[String(song.id)] ?? []).sort((a, b) => Number(a.position) - Number(b.position)).map((section) => {
      const chords = (chordsBySection[String(section.id)] ?? []).sort((a, b) => Number(a.position) - Number(b.position));
      const sectionGroups = groupsBySection[String(section.id)] ?? [];
      const chordIndex = new Map(chords.map((chord, index) => [String(chord.id), index]));
      const chordGroups: { left: number[]; right: number[] } = { left: [], right: [] };
      for (const group of sectionGroups) {
        const hand = group.hand === 'right' ? 'right' : 'left';
        chordGroups[hand] = (membersByGroup[String(group.id)] ?? []).sort((a, b) => Number(a.position) - Number(b.position)).map((member) => chordIndex.get(String(member.chord_id))).filter((index): index is number => index !== undefined);
      }
      const chordVoicings = chords.map((chord) => Array.isArray(chord.voicing) ? chord.voicing : []);
      const midiSequences = chords.map((chord) => {
        const sequence = sequencesByChord[String(chord.id)]?.[0];
        return sequence ? (notesBySequence[String(sequence.id)] ?? []).sort((a, b) => Number(a.position) - Number(b.position)).map((note) => ({ pitch: note.midi_note, start: note.relative_start_ms, duration: note.duration_ms })) : [];
      });
      return {
        id: section.id, name: section.name, progression: chords.map((chord) => Number(chord.repeats) > 1 ? `${String(chord.name)} x ${String(chord.repeats)}` : String(chord.name)).join(' '), lyrics: section.lyrics,
        repeats: section.repeats, chordVoicings, midiSequences, chordModes: chords.map((chord) => chord.mode),
        lyricChords: (lyricsBySection[String(section.id)] ?? []).map((placement) => ({ index: placement.text_index, chord: placement.chord })),
        ...(chordGroups.left.length || chordGroups.right.length ? { chordGroups } : {}),
      };
    }),
  }));
  const membersBySongGroup = groupBy(rows.songGroupMembers, 'group_id');
  const songGroups = rows.songGroups.map((group) => ({ id: group.id, name: group.name, songIds: (membersBySongGroup[String(group.id)] ?? []).sort((a, b) => Number(a.position) - Number(b.position)).map((member) => member.song_id) }));
  const conversations = groupBy(rows.messages, 'conversation_id');
  const chats = rows.conversations.map((conversation) => ({ id: conversation.id, name: conversation.name, createdAt: timestamp(conversation.created_at), updatedAt: timestamp(conversation.updated_at), messages: (conversations[String(conversation.id)] ?? []).sort((a, b) => Number(a.sequence_number) - Number(b.sequence_number)).map((message) => message.payload) }));
  const settings = rows.userSettings[0] ?? {};
  const settingNames: Record<string, string> = { show_note_names: 'showNoteNames', play_midi_sounds: 'playMidiSounds', play_speaker_through_midi: 'playSpeakerThroughMidi', lenient_midi_matching: 'lenientMidiMatching', verbose_guide_logging: 'verboseGuideLogging', ai_voice_enabled: 'aiVoiceEnabled', ai_transcription_enabled: 'aiTranscriptionEnabled', ai_realtime_enabled: 'aiRealtimeEnabled', ai_auto_send_enabled: 'aiAutoSendEnabled', selected_midi_input_id: 'selectedMidiInputId', selected_midi_output_id: 'selectedMidiOutputId' };
  const cleanSettings: Record<string, unknown> = {};
  for (const [source, target] of Object.entries(settingNames)) if (source in settings) cleanSettings[target] = settings[source];
  return {
    songs, songGroups, pinnedChords: rows.pinnedChords.map((row) => row.chord_name), guidedResults: rows.practiceResults.map((row) => ({ id: row.id, songId: row.song_id, sectionId: row.section_id, targetChord: row.target_chord, playedNotes: row.played_notes, matched: row.matched, timestamp: timestamp(row.recorded_at), timingOffsetMs: row.timing_offset_ms ?? undefined, timingSource: row.timing_source ?? undefined })), chats, memories: rows.memories.map((row) => ({ id: row.id, category: row.category, content: row.content, createdAt: timestamp(row.created_at), updatedAt: timestamp(row.updated_at) })), settings: cleanSettings,
  };
};

export const loadAccountData = async (client: SupabaseClient, userId: string): Promise<AccountData | null> => {
  const result = await client.from('user_settings').select('*').eq('user_id', userId).maybeSingle();
  if (result.error) throw result.error;
  if (!result.data) return null;
  const rows = {} as NormalizedAccountRows;
  for (const [key, table] of Object.entries(tables) as Array<[Table, string]>) rows[key] = key === 'userSettings' ? [result.data as Row] : await read(client, table, userId);
  return denormalizeAccountRows(rows);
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
  const chats = preserveExistingChats && data.chats.length === 0 ? await loadAccountChats(client, userId) : data.chats;
  return replace(client, userId, normalizeAccountData(userId, { ...data, chats }));
};

export const saveAccountChats = async (client: SupabaseClient, userId: string, chats: unknown[]) => {
  const normalized = normalizeAccountData(userId, { pinnedChords: [], songs: [], songGroups: [], guidedResults: [], chats, memories: [], settings: {} });
  for (const table of ['messages', 'conversations']) {
    const result = await client.from(table).delete().eq('user_id', userId);
    if (result.error) throw result.error;
  }
  await writeRows(client, 'conversations', normalized.conversations);
  await writeRows(client, 'messages', normalized.messages);
};
