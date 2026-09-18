import type { AccountData } from './account-persistence';

type Row = Record<string, unknown>;

export type NormalizedAccountRows = {
  userSettings: Row[];
  songs: Row[];
  songGroups: Row[];
  songGroupMembers: Row[];
  songSections: Row[];
  sectionChords: Row[];
  sectionLyricChords: Row[];
  sectionChordGroups: Row[];
  sectionChordGroupMembers: Row[];
  sectionSequences: Row[];
  sectionSequenceNotes: Row[];
  pinnedChords: Row[];
  practiceRuns: Row[];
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
const iso = (value: unknown, fallback = new Date(0).toISOString()) => new Date(number(value, Date.parse(string(value, fallback)))).toISOString();

const progressionTokens = (progression: string) => {
  const tokens = progression.replace(/[×✕]/g, 'x').split(/[\s,|]+/).filter(Boolean);
  const result: Array<{ name: string; repeats: number }> = [];
  for (let index = 0; index < tokens.length; index += 1) {
    if (tokens[index]?.toLowerCase() === 'x') continue;
    const next = tokens[index + 1]?.toLowerCase() === 'x' ? Number(tokens[index + 2]) : 1;
    result.push({ name: tokens[index]!, repeats: Number.isInteger(next) && next > 0 ? next : 1 });
    if (next !== 1) index += 2;
  }
  return result;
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
    selectedMidiInputId: 'selected_midi_input_id',
    selectedMidiOutputId: 'selected_midi_output_id',
  };
  for (const [source, target] of Object.entries(mapping)) if (source in settings) values[target] = settings[source];
  return values;
};

export const normalizeAccountData = (userId: string, data: AccountData): NormalizedAccountRows => {
  const rows: NormalizedAccountRows = {
    userSettings: [{ user_id: userId, ...safeSettings(data.settings) }],
    songs: [], songGroups: [], songGroupMembers: [], songSections: [], sectionChords: [],
    sectionLyricChords: [], sectionChordGroups: [], sectionChordGroupMembers: [], sectionSequences: [],
    sectionSequenceNotes: [], pinnedChords: [], practiceRuns: [], practiceResults: [],
    conversations: [], messages: [], memories: [],
  };

  array(data.songs).forEach((songValue, songIndex) => {
    const song = object(songValue);
    const songId = id(song, `song-${songIndex}`);
    rows.songs.push({ user_id: userId, id: songId, title: string(song.title), artist: string(song.artist), bpm: number(song.bpm, 100), transpose_offset: number(song.transposeOffset) });
    array(song.sections).forEach((sectionValue, sectionIndex) => {
      const section = object(sectionValue);
      const sectionId = id(section, `${songId}-section-${sectionIndex}`);
      rows.songSections.push({ user_id: userId, id: sectionId, song_id: songId, position: sectionIndex, name: string(section.name, `Section ${sectionIndex + 1}`), lyrics: string(section.lyrics), repeats: number(section.repeats, 1) });
      const names = progressionTokens(string(section.progression));
      names.forEach(({ name, repeats }, chordIndex) => {
        const chordId = `${sectionId}-chord-${chordIndex}`;
        const voicing = array(array(section.chordVoicings)[chordIndex]);
        const sequence = array(array(section.midiSequences)[chordIndex]);
        rows.sectionChords.push({ user_id: userId, id: chordId, section_id: sectionId, position: chordIndex, name, repeats, mode: array(section.chordModes)[chordIndex] === 'sequence' ? 'sequence' : 'chord', voicing });
        if (sequence.length) {
          const sequenceId = `${chordId}-sequence`;
          rows.sectionSequences.push({ user_id: userId, id: sequenceId, chord_id: chordId, position: 0 });
          sequence.forEach((noteValue, noteIndex) => {
            const note = object(noteValue);
            rows.sectionSequenceNotes.push({ user_id: userId, sequence_id: sequenceId, position: noteIndex, midi_note: number(note.pitch), relative_start_ms: number(note.start), duration_ms: number(note.duration, 1) });
          });
        }
      });
      array(section.lyricChords).forEach((placementValue) => {
        const placement = object(placementValue);
        rows.sectionLyricChords.push({ user_id: userId, section_id: sectionId, text_index: number(placement.index), chord: string(placement.chord) });
      });
      const groups = object(section.chordGroups);
      for (const hand of ['left', 'right'] as const) {
        const memberIndexes = array(groups[hand]);
        if (!memberIndexes.length) continue;
        const groupId = `${sectionId}-${hand}`;
        rows.sectionChordGroups.push({ user_id: userId, id: groupId, section_id: sectionId, hand });
        memberIndexes.forEach((chordIndex, position) => rows.sectionChordGroupMembers.push({ user_id: userId, group_id: groupId, chord_id: `${sectionId}-chord-${number(chordIndex)}`, position }));
      }
    });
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
  array(data.chats).forEach((chatValue, chatIndex) => {
    const chat = object(chatValue);
    const chatId = id(chat, `chat-${chatIndex}`);
    rows.conversations.push({ user_id: userId, id: chatId, name: string(chat.name, 'New AI chat'), created_at: iso(chat.createdAt), updated_at: iso(chat.updatedAt) });
    array(chat.messages).forEach((messageValue, messageIndex) => {
      const message = object(messageValue);
      const messageId = id(message, `${chatId}-message-${messageIndex}`);
      rows.messages.push({ user_id: userId, id: messageId, conversation_id: chatId, sequence_number: messageIndex, role: ['user', 'assistant', 'tool', 'system'].includes(string(message.role)) ? string(message.role) : 'user', payload: message, created_at: iso(message.createdAt), updated_at: iso(message.updatedAt ?? message.createdAt) });
    });
  });
  array(data.memories).forEach((memoryValue, index) => {
    const memory = object(memoryValue);
    rows.memories.push({ user_id: userId, id: id(memory, `memory-${index}`), category: ['preference', 'ability', 'goal'].includes(string(memory.category)) ? string(memory.category) : 'preference', content: string(memory.content), created_at: iso(memory.createdAt), updated_at: iso(memory.updatedAt ?? memory.createdAt) });
  });
  return rows;
};
