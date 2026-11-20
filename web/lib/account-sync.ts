import type { AccountData } from './account-persistence';
import { normalizeSpotifyTrackUrl } from './spotify.ts';
import { parseSongKey } from './song-chord-overview.ts';
import { SCORE_SCHEMA_VERSION, SCORE_TICKS_PER_QUARTER, validateScoreGraph, type ScoreGraph } from './score-graph.ts';

type Row = Record<string, unknown>;

export type NormalizedAccountRows = {
  userSettings: Row[];
  songs: Row[];
  songGroups: Row[];
  songGroupMembers: Row[];
  pinnedChords: Row[];
  practiceResults: Row[];
  conversations: Row[];
  messages: Row[];
  memories: Row[];
};

const object = (value: unknown): Row => value && typeof value === 'object' && !Array.isArray(value) ? value as Row : {};
const array = (value: unknown) => Array.isArray(value) ? value : [];
const string = (value: unknown, fallback = '') => typeof value === 'string' ? value : fallback;
const number = (value: unknown, fallback = 0) => typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const id = (value: unknown, fallback: string) => string(object(value).id, fallback);
const uniqueId = (used: Set<string>, candidate: string, fallback: string) => {
  let value = candidate;
  if (used.has(value)) {
    value = fallback;
    for (let suffix = 2; used.has(value); suffix += 1) value = `${fallback}-${suffix}`;
  }
  used.add(value);
  return value;
};
export const normalizeAccountMemoryIds = (memories: unknown[]) => {
  const used = new Set<string>();
  return memories.map((memory, index) => {
    const fallback = `memory-${index}`;
    return uniqueId(used, id(memory, fallback), fallback);
  });
};
export const normalizeAccountChats = (chats: unknown[]): Array<Row & { id: string; messages: Array<Row & { id: string }> }> => {
  const conversationIds = new Set<string>();
  const messageIds = new Set<string>();
  return chats.map((chatValue, chatIndex) => {
    const chat = object(chatValue);
    const fallbackChatId = `chat-${chatIndex}`;
    const chatId = uniqueId(conversationIds, id(chat, fallbackChatId), fallbackChatId);
    const messages = array(chat.messages).map((messageValue, messageIndex) => {
      const message = object(messageValue);
      const fallbackMessageId = `${chatId}-message-${messageIndex}`;
      return {
        ...message,
        id: uniqueId(messageIds, id(message, fallbackMessageId), fallbackMessageId),
      };
    });
    return { ...chat, id: chatId, messages };
  });
};
const iso = (value: unknown, fallback = new Date(0).toISOString()) => new Date(number(value, Date.parse(string(value, fallback)))).toISOString();

export const requireValidScoreGraph = (value: unknown): ScoreGraph => {
  const score = object(value);
  const collections = ['sections', 'measures', 'staves', 'voices', 'notes', 'rests', 'chordAnnotations', 'relations', 'tempoMap', 'repeats', 'dynamics'];
  if (score.schemaVersion !== SCORE_SCHEMA_VERSION || score.ticksPerQuarter !== SCORE_TICKS_PER_QUARTER || collections.some((key) => !Array.isArray(score[key]))) {
    throw new Error('Song is missing a supported canonical score graph');
  }
  const graph = score as unknown as ScoreGraph;
  const errors = validateScoreGraph(graph);
  if (errors.length) throw new Error(`Invalid song score: ${errors.map((error) => `${error.path} ${error.message}`).join('; ')}`);
  return graph;
};

const safeSettings = (settings: Row) => {
  const values: Row = {};
  const mapping: Record<string, string> = {
    showNoteNames: 'show_note_names',
    playMidiSounds: 'play_midi_sounds',
    playSpeakerThroughMidi: 'play_speaker_through_midi',
    lenientMidiMatching: 'lenient_midi_matching',
    verboseGuideLogging: 'verbose_guide_logging',
    aiVoiceEnabled: 'ai_voice_enabled',
    aiTranscriptionEnabled: 'ai_transcription_enabled',
    aiRealtimeEnabled: 'ai_realtime_enabled',
    aiAutoSendEnabled: 'ai_auto_send_enabled',
    pinnedChordVoicings: 'pinned_chord_voicings',
  };
  for (const [source, target] of Object.entries(mapping)) if (source in settings) values[target] = settings[source];
  return values;
};

export const normalizeAccountData = (userId: string, data: AccountData): NormalizedAccountRows => {
  const rows: NormalizedAccountRows = {
    userSettings: [{ user_id: userId, ...safeSettings(data.settings) }],
    songs: [], songGroups: [], songGroupMembers: [], pinnedChords: [], practiceResults: [],
    conversations: [], messages: [], memories: [],
  };

  array(data.songs).forEach((songValue, songIndex) => {
    const song = object(songValue);
    const songId = id(song, `song-${songIndex}`);
    const score = requireValidScoreGraph(song.score);
    const rawSpotifyUrl = song.spotifyTrackUrl;
    const spotifyTrackUrl = rawSpotifyUrl === undefined || rawSpotifyUrl === null || rawSpotifyUrl === '' ? null : normalizeSpotifyTrackUrl(rawSpotifyUrl);
    if (rawSpotifyUrl && !spotifyTrackUrl) throw new Error(`Song ${songId} has an invalid Spotify track URL`);
    const rawSongKey = song.songKey;
    const songKey = rawSongKey === undefined || rawSongKey === null || rawSongKey === '' ? null : parseSongKey(string(rawSongKey))?.label;
    if (rawSongKey && !songKey) throw new Error(`Song ${songId} has an invalid song key`);
    rows.songs.push({ user_id: userId, id: songId, position: songIndex, title: string(song.title), artist: string(song.artist), transpose_offset: number(song.transposeOffset), bpm: number(song.bpm, 100), song_key: songKey, score, spotify_track_url: spotifyTrackUrl });
  });

  array(data.songGroups).forEach((groupValue, groupIndex) => {
    const group = object(groupValue);
    const groupId = id(group, `group-${groupIndex}`);
    rows.songGroups.push({ user_id: userId, id: groupId, name: string(group.name, `Group ${groupIndex + 1}`) });
    array(group.songIds).forEach((songId, position) => rows.songGroupMembers.push({ user_id: userId, group_id: groupId, song_id: string(songId), position }));
  });
  array(data.pinnedChords).forEach((chord) => rows.pinnedChords.push({ user_id: userId, chord_name: string(chord) }));
  array(data.guidedResults).forEach((resultValue, index) => {
    const result = object(resultValue);
    const resultId = id(result, `practice-result-${index}`);
    rows.practiceResults.push({ user_id: userId, id: resultId, song_id: string(result.songId) || null, section_id: string(result.sectionId) || null, target_chord: string(result.targetChord), played_notes: array(result.playedNotes).map((note) => number(note)), matched: result.matched === true, recorded_at: iso(result.timestamp), timing_offset_ms: result.timingOffsetMs === undefined ? null : number(result.timingOffsetMs), timing_source: result.timingSource === 'midi' || result.timingSource === 'microphone' ? result.timingSource : null });
  });
  const normalizedMemoryIds = normalizeAccountMemoryIds(array(data.memories));
  normalizeAccountChats(array(data.chats)).forEach((chat) => {
    const chatId = id(chat, 'chat');
    rows.conversations.push({ user_id: userId, id: chatId, name: string(chat.name, 'New AI chat'), created_at: iso(chat.createdAt), updated_at: iso(chat.updatedAt) });
    array(chat.messages).forEach((messageValue, messageIndex) => {
      const message = object(messageValue);
      const messageId = id(message, `${chatId}-message-${messageIndex}`);
      rows.messages.push({ user_id: userId, id: messageId, conversation_id: chatId, sequence_number: messageIndex, role: ['user', 'assistant', 'tool', 'system'].includes(string(message.role)) ? string(message.role) : 'user', payload: { ...message, id: messageId }, created_at: iso(message.createdAt), updated_at: iso(message.updatedAt ?? message.createdAt) });
    });
  });
  array(data.memories).forEach((memoryValue, index) => {
    const memory = object(memoryValue);
    rows.memories.push({ user_id: userId, id: normalizedMemoryIds[index], category: ['preference', 'ability', 'goal'].includes(string(memory.category)) ? string(memory.category) : 'preference', content: string(memory.content), created_at: iso(memory.createdAt), updated_at: iso(memory.updatedAt ?? memory.createdAt) });
  });
  return rows;
};
