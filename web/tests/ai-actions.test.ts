import test from 'node:test';
import assert from 'node:assert/strict';
import { describeAiAction, describeAiActionResult, isDestructiveAiAction, validateAiAction } from '../lib/ai-actions.ts';

void test('AI-SAFETY-001/003/004: classifies and describes actions', () => {
  const edit = { type: 'edit_song_chord', songId: 'song-1', sectionId: 'verse', chordIndex: 0, chord: 'Am' } as const;
  const deletion = { type: 'delete_song', songId: 'song-1' } as const;
  assert.equal(isDestructiveAiAction(edit), false);
  assert.equal(isDestructiveAiAction(deletion), true);
  assert.match(describeAiAction(deletion), /Delete song song-1/);
  assert.deepEqual(validateAiAction(edit), edit);
});

void test('AI-SAFETY-005: rejects incomplete or unknown actions', () => {
  assert.equal(validateAiAction({ type: 'delete_song' }), null);
  assert.equal(validateAiAction({ type: 'launch_rocket' }), null);
  assert.equal(validateAiAction({ type: 'edit_song_chord', songId: 's', sectionId: 'x', chordIndex: '0', chord: 'C' }), null);
});

void test('AI-CHAT-076: successful action messages are friendly and hide internal IDs', () => {
  assert.equal(describeAiActionResult({ type: 'transpose_song', songId: 'song-1789844858695', semitones: 7 }, { ok: true, summary: 'unused' }), 'I\u2019ve transposed the song by 7 semitones.');
  assert.equal(describeAiActionResult({ type: 'set_song_bpm', songId: 'song-1', bpm: 96 }, { ok: true, summary: 'unused' }), 'I\u2019ve set the song to 96 BPM.');
  assert.equal(describeAiActionResult({ type: 'set_song_spotify', songId: 'song-1', spotifyTrackUrl: 'https://open.spotify.com/track/abc' }, { ok: true, summary: 'unused' }), 'I\u2019ve linked the song to Spotify.');
});

void test('AI-CHAT-077: action confirmations match the latest prompt language and use friendly preference labels', () => {
  assert.equal(describeAiActionResult({ type: 'create_song', title: 'Låt', artist: 'Artist' }, { ok: true, summary: 'unused' }, 'Kan du skapa låten?'), 'Jag skapade “Låt” av Artist.');
  assert.equal(describeAiActionResult({ type: 'set_preference', name: 'showNoteNames', value: true }, { ok: true, summary: 'unused' }, '¿Puedes mostrar los nombres de las notas?'), 'Activé mostrar los nombres de las notas.');
  assert.equal(describeAiActionResult({ type: 'set_preference', name: 'playSpeakerThroughMidi', value: false }, { ok: true, summary: 'unused' }), 'I turned Prefer connected MIDI piano for playback off.');
  assert.equal(describeAiActionResult({ type: 'set_preference', name: 'playMidiSounds', value: true }, { ok: true, summary: 'unused' }, '¿Puedes activar el sonido MIDI?'), 'Activé reproducir sonido de la app para MIDI.');
  assert.equal(describeAiActionResult({ type: 'transpose_song', songId: 'song-1', semitones: 2 }, { ok: true, summary: 'unused' }, 'Kan du transponera låten?'), 'Jag transponerade låten med 2 halvtoner.');
  assert.equal(describeAiActionResult({ type: 'set_song_spotify', songId: 'song-1', spotifyTrackUrl: 'https://open.spotify.com/track/abc' }, { ok: true, summary: 'unused' }, '¿Puedes buscarla en Spotify?'), 'Vinculé la canción con Spotify.');
  assert.equal(describeAiActionResult({ type: 'refresh_midi' }, { ok: true, summary: 'unused' }, 'Kan du uppdatera MIDI?'), 'Jag gjorde ändringen.');
  assert.equal(describeAiActionResult({ type: 'create_song', title: 'Chanson', artist: 'Artiste' }, { ok: true, summary: 'unused' }, 'Peux-tu créer cette chanson ?'), 'J’ai créé « Chanson » d’Artiste.');
});

void test('AI-COACH-006: validates complete AI-created song sections and sequences', () => {
  const action = {
    type: 'create_song',
    title: 'Practice Song',
    artist: 'BreezyPiano Coach',
    sections: [{
      name: 'Verse',
      progression: 'C Am F G',
      repeats: 2,
      chordModes: ['chord', 'sequence', 'chord', 'chord'],
      midiSequences: [[{ pitch: 60, start: 0, duration: 400 }]],
      lyrics: 'Hello from the verse',
      chordGroups: { left: [0, 1], right: [2, 3] },
    }],
  };
  assert.deepEqual(validateAiAction(action), action);
});

void test('SONG-GROUP-001: rejects AI chord groups larger than two chords', () => {
  const action = {
    type: 'create_song',
    title: 'Grouped Song',
    artist: 'Coach',
    sections: [{ name: 'Verse', progression: 'C Am F G', chordGroups: { left: [0, 1, 2], right: [] } }],
  };

  assert.equal(validateAiAction(action), null);
});

void test('AI-COACH-025: validates optional chord row breaks for AI-created sections', () => {
  const action = {
    type: 'create_song',
    title: 'Readable Song',
    artist: 'Coach',
    sections: [{ name: 'Verse', progression: 'C Am F G', chordRowBreaks: [2] }],
  };
  assert.deepEqual(validateAiAction(action), action);
  assert.equal(validateAiAction({ ...action, sections: [{ ...action.sections[0], chordRowBreaks: ['2'] }] }), null);
});

void test('AI-COACH-014/015/018: validates note-event song sections without chord indexes', () => {
  const action = {
    type: 'create_song',
    title: 'Melody',
    artist: 'BreezyPiano Coach',
    sections: [{
      name: 'Verse',
      noteEvents: [{ id: 'n1', pitch: 60, start: 0, duration: 1, hand: 'right', velocity: 0.8 }],
    }],
  };
  assert.deepEqual(validateAiAction(action), action);
  const invalid = { ...action, sections: [{ ...action.sections[0], noteEvents: [{ ...action.sections[0].noteEvents[0], hand: 'middle' }] }] };
  assert.equal(validateAiAction(invalid), null);
});

void test('AI-COACH-011/012: validates lyric actions and lyrics on created sections', () => {
  const lyrics = { type: 'set_section_lyrics', songId: 'song-1', sectionId: 'verse', lyrics: 'New words' } as const;
  assert.deepEqual(validateAiAction(lyrics), lyrics);
  assert.equal(validateAiAction({ ...lyrics, lyrics: 42 }), null);
});

void test('AI-COACH-014/015: validates explicit left and right chord groups', () => {
  const groups = { type: 'set_chord_groups', songId: 'song-1', sectionId: 'verse', left: [0, 2], right: [1, 3] } as const;
  assert.deepEqual(validateAiAction(groups), groups);
  assert.equal(validateAiAction({ ...groups, left: ['0'] }), null);
});

void test('AI-COACH-REPEAT-001: validates a semantic non-destructive repeat action', () => {
  const action = { type: 'set_repeat_region', songId: 'song-1', repeatId: 'repeat-1', startMeasureId: 'verse-measure-1', endMeasureId: 'verse-measure-2', times: 4 } as const;
  assert.deepEqual(validateAiAction(action), action);
});

void test('AI-COACH-010: validates safe device and diagnostics actions', () => {
  const midi = { type: 'set_midi_device', kind: 'input', deviceId: 'piano-in' } as const;
  assert.deepEqual(validateAiAction(midi), midi);
  assert.deepEqual(validateAiAction({ type: 'refresh_midi' }), { type: 'refresh_midi' });
  assert.deepEqual(validateAiAction({ type: 'export_diagnostics' }), { type: 'export_diagnostics' });
});
