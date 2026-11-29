import test from 'node:test';
import assert from 'node:assert/strict';
import { describeAiAction, isDestructiveAiAction, requiresAiConfirmation, validateAiAction } from '../lib/ai-actions.ts';
import { appendSequenceShardData } from '../lib/ai-song-sequence.ts';

void test('AI-COACH-033: grouped song creation requires a valid group identifier', () => {
  const action = { type: 'create_song', title: 'Sand', artist: 'Molly Sandén', groupId: 'group-1' };
  assert.deepEqual(validateAiAction(action), action);
  assert.equal(validateAiAction({ ...action, groupId: 42 }), null);
  assert.equal(validateAiAction({ ...action, groupId: '' }), null);
});

void test('AI-COACH-036: compact creation removes repeated chord loops and numbered sections', () => {
  const action = {
    type: 'create_song', title: 'Sand', artist: 'Molly Sandén', groupId: 'group-1',
    sections: [
      { name: 'Vers 1', progression: 'Gm F Bb Bb F Eb Gm F Bb Bb F Eb' },
      { name: 'Vers 2', progression: 'Gm F Bb Bb F Eb' },
      { name: 'Refräng', progression: 'Gm F Bb Bb F Eb' },
      { name: 'Vers 3', progression: 'Gm F Eb' },
    ],
  };
  const result = validateAiAction(action);
  assert.ok(result && result.type === 'create_song');
  assert.deepEqual(result.sections, [
    { name: 'Vers 1', progression: 'Gm F Bb Bb F Eb' },
    { name: 'Refräng', progression: 'Gm F Bb Bb F Eb' },
    { name: 'Vers 3', progression: 'Gm F Eb' },
  ]);
  assert.deepEqual(validateAiAction({ ...action, arrangement: 'full' }), { ...action, arrangement: 'full' });
});

void test('AI-COACH-036: compact creation preserves score metadata and remaps row breaks', () => {
  const sections = [
    { name: 'Verse', progression: 'C G Am F C G Am F', chordRowBreaks: [2, 4, 6] },
    { name: 'Bridge', progression: 'C G C G', lyrics: 'Different words' },
    { name: 'Outro', progression: 'C G C G', noteEvents: [{ id: 'n1', pitch: 60, start: 0, duration: 1, hand: 'right' }] },
  ];
  const result = validateAiAction({ type: 'create_song', title: 'Song', artist: 'Artist', sections });
  assert.ok(result && result.type === 'create_song');
  assert.deepEqual(result.sections, [{ ...sections[0], progression: 'C G Am F', chordRowBreaks: [2] }, sections[1], sections[2]]);
  assert.equal(validateAiAction({ type: 'create_song', title: 'Song', artist: 'Artist', arrangement: 'unknown' }), null);
});

void test('AI-COACH-036: compact creation preserves case-sensitive chord qualities', () => {
  const sections = [
    { name: 'Verse 1', progression: 'CM7 G Cm7 G' },
    { name: 'Verse 2', progression: 'Cm7 G Cm7 G' },
  ];
  const result = validateAiAction({ type: 'create_song', title: 'Song', artist: 'Artist', sections });
  assert.ok(result && result.type === 'create_song');
  assert.deepEqual(result.sections, [sections[0], { ...sections[1], progression: 'Cm7 G' }]);
  const variants = [{ name: 'Verse 1', progression: 'CM7 G' }, { name: 'Verse 2', progression: 'Cm7 G' }];
  const variantResult = validateAiAction({ type: 'create_song', title: 'Song', artist: 'Artist', sections: variants });
  assert.ok(variantResult && variantResult.type === 'create_song');
  assert.deepEqual(variantResult.sections, variants);
});

void test('AI-COACH-036: compact creation handles supported bar and comma separators', () => {
  for (const progression of ['C G Am F | C G Am F', 'C, G, Am, F, C, G, Am, F']) {
    const result = validateAiAction({ type: 'create_song', title: 'Song', artist: 'Artist', sections: [{ name: 'Verse', progression, repeats: 2 }] });
    assert.ok(result && result.type === 'create_song');
    assert.deepEqual(result.sections, [{ name: 'Verse', progression: 'C G Am F', repeats: 1 }]);
  }
});

void test('AI-SAFETY-001/003/004: classifies and describes actions', () => {
  const edit = { type: 'edit_song_chord', songId: 'song-1', sectionId: 'verse', chordIndex: 0, chord: 'Am' } as const;
  const deletion = { type: 'delete_song', songId: 'song-1' } as const;
  assert.equal(isDestructiveAiAction(edit), false);
  assert.equal(requiresAiConfirmation(edit), true);
  assert.equal(requiresAiConfirmation({ type: 'play_chord', chord: 'C' }), false);
  assert.equal(isDestructiveAiAction(deletion), true);
  assert.equal(describeAiAction(deletion), 'Delete song');
  assert.equal(describeAiAction(deletion, () => 'Autumn Leaves'), 'Delete song “Autumn Leaves”');
  assert.deepEqual(validateAiAction(edit), edit);
});

void test('SONG-DELETE-002: confirmation copy uses names and summarizes sequences by count', () => {
  const sequence = { type: 'add_sequence', songId: 'song-1', sectionId: 'section-1', notes: Array.from({ length: 10 }, (_, index) => ({ pitch: 60 + index, start: index, duration: 1 })) } as const;
  const name = (id: string) => ({ 'song-1': 'Autumn Leaves', 'section-1': 'Verse' })[id];
  assert.equal(describeAiAction(sequence, name), 'Add a 10-note sequence to section “Verse”');
  assert.equal(describeAiAction({ type: 'delete_section', songId: 'song-1', sectionId: 'section-1' }, name), 'Delete section “Verse” from song “Autumn Leaves”');
  assert.equal(describeAiAction({ type: 'add_section', songId: 'song-1', name: 'Bridge', progression: 'C G Am F Dm Em F G' }, name), 'Add section “Bridge” with 8 chords to song “Autumn Leaves”');
  assert.equal(describeAiAction({ type: 'add_section', songId: 'song-1', name: 'Bridge', progression: 'C ×4' }, name), 'Add section “Bridge” with 1 chord to song “Autumn Leaves”');
  assert.equal(describeAiAction({ type: 'add_section', songId: 'song-1', name: 'Bridge', progression: 'C nonsense' }, name), 'Add section “Bridge” with 1 chord to song “Autumn Leaves”');
  assert.equal(describeAiAction({ type: 'rename_song', songId: 'song-1', artist: 'Billie Holiday' }, name), 'Update song “Autumn Leaves”: set artist to “Billie Holiday”');
  assert.equal(describeAiAction({ type: 'rename_song', songId: 'song-1', title: 'Autumn Leaves' }, name), 'Update song “Autumn Leaves”: set title to “Autumn Leaves”');
  assert.equal(describeAiAction({ type: 'rename_song', songId: 'song-1', title: 'Autumn Leaves', artist: 'Billie Holiday' }, name), 'Update song “Autumn Leaves”: set title to “Autumn Leaves” and set artist to “Billie Holiday”');
  assert.equal(describeAiAction({ type: 'rename_song', songId: 'song-1', title: '' }, name), 'Update song “Autumn Leaves”: clear the title');
  assert.equal(describeAiAction({ type: 'rename_song', songId: 'song-1', title: '', artist: 'New Artist' }, name), 'Update song “Autumn Leaves”: clear the title and set artist to “New Artist”');
  const scopedName = (id: string, songId?: string) => id === 'song-2' ? 'Second Song' : id === 'section-1' && songId === 'song-2' ? 'Second Verse' : name(id);
  assert.equal(describeAiAction({ type: 'delete_section', songId: 'song-2', sectionId: 'section-1' }, scopedName), 'Delete section “Second Verse” from song “Second Song”');
  assert.equal(describeAiAction({ type: 'add_chord', songId: 'song-2', sectionId: 'section-1', chord: 'Am' }, scopedName), 'Add Am to section “Second Verse”');
  assert.equal(describeAiAction({ type: 'set_repeat_region', songId: 'song-2', repeatId: 'repeat-1', startMeasureId: 'start-id', endMeasureId: 'end-id', times: 4 }, (id) => ({ 'song-2': 'Second Song', 'start-id': 'Verse, measure 2', 'end-id': 'Chorus, measure 4' })[id]), 'Repeat Verse, measure 2 through Chorus, measure 4 in song “Second Song” 4 times');
  assert.equal(describeAiAction({ type: 'delete_guided_result', resultId: 'result-1' }, (id) => id === 'result-1' ? 'Autumn Leaves, Verse, Am, Oct 14 at 8 PM' : undefined), 'Delete practice result “Autumn Leaves, Verse, Am, Oct 14 at 8 PM”');
  assert.equal(describeAiAction({ type: 'set_song_bpm', songId: 'song-2', bpm: 100 }, scopedName), 'Set song “Second Song” tempo to 100 BPM');
  assert.equal(describeAiAction({ type: 'set_song_visual_mode', songId: 'song-2', mode: 'notes' }, scopedName), 'Show song “Second Song” in notes mode');
  assert.equal(describeAiAction({ type: 'set_midi_device', kind: 'input', deviceId: 'piano-in' }, (id) => id === 'piano-in' ? 'Studio Piano' : undefined), 'Select MIDI input device “Studio Piano”');
  assert.equal(describeAiAction({ type: 'rename_song_group', groupId: 'group-2', name: 'Practice' }, (id) => id === 'group-2' ? 'Warmups' : undefined), 'Rename song group “Warmups” to “Practice”');
  assert.equal(describeAiAction({ type: 'group_chords', songId: 'song-2', sectionId: 'section-1', firstIndex: 0, secondIndex: 3 }, scopedName), 'Group chords 1 and 4 in section “Second Verse”');
});

void test('SONG-VIEW-022: voice can start or stop song playback without confirmation', () => {
  const action = { type: 'set_song_playback', songId: 'song-1', playing: true } as const;
  assert.equal(requiresAiConfirmation(action), false);
  assert.equal(describeAiAction(action), 'Start song playback');
  assert.deepEqual(validateAiAction(action), action);
});

void test('AI-SAFETY-005: rejects incomplete or unknown actions', () => {
  assert.equal(validateAiAction({ type: 'delete_song' }), null);
  assert.equal(validateAiAction({ type: 'launch_rocket' }), null);
  assert.equal(validateAiAction({ type: 'edit_song_chord', songId: 's', sectionId: 'x', chordIndex: '0', chord: 'C' }), null);
});

void test('SONG-PLAY-026: voice actions explicitly control playback and wait mode', () => {
  for (const action of [
    { type: 'set_song_playing', songId: 'song-1', playing: true },
    { type: 'set_song_wait_for_notes', songId: 'song-1', waitForNotes: false },
  ] as const) {
    assert.deepEqual(validateAiAction(action), action);
    assert.equal(requiresAiConfirmation(action), false);
  }
  assert.equal(validateAiAction({ type: 'set_song_wait_for_notes', songId: 'song-1', waitForNotes: 'no' }), null);
});

void test('SONG-PLAY-033: voice can set the audible metronome without confirmation', () => {
  for (const enabled of [true, false]) {
    const action = { type: 'set_song_metronome', songId: 'song-1', enabled } as const;
    assert.deepEqual(validateAiAction(action), action);
    assert.equal(requiresAiConfirmation(action), false);
    assert.match(describeAiAction(action), enabled ? /Turn metronome on/ : /Turn metronome off/);
  }
  assert.equal(validateAiAction({ type: 'set_song_metronome', songId: 'song-1', enabled: 'yes' }), null);
});

void test('GLOBAL-KEYBOARD-021: voice can zoom the global piano without confirmation', () => {
  for (const operation of ['in', 'out', 'reset'] as const) {
    const action = { type: 'zoom_global_piano', operation } as const;
    assert.deepEqual(validateAiAction(action), action);
    assert.equal(requiresAiConfirmation(action), false);
  }
  assert.equal(validateAiAction({ type: 'zoom_global_piano', operation: 'invalid' }), null);
});

void test('SONG-CHORD-OVERVIEW-027: voice can zoom the chord overview without confirmation', () => {
  for (const operation of ['in', 'out', 'reset'] as const) {
    const action = { type: 'zoom_song_chord_overview', songId: 'song-1', operation } as const;
    assert.deepEqual(validateAiAction(action), action);
    assert.equal(requiresAiConfirmation(action), false);
  }
  assert.equal(validateAiAction({ type: 'zoom_song_chord_overview', songId: 'song-1', operation: 'invalid' }), null);
});

void test('SONG-LAYOUT-026/PIA-30-OVERVIEW-011: voice can expand or collapse a song chord overview without confirmation', () => {
  for (const expanded of [true, false]) {
    const action = { type: 'set_song_chord_overview', songId: 'song-1', expanded } as const;
    assert.deepEqual(validateAiAction(action), action);
    assert.equal(requiresAiConfirmation(action), false);
    assert.match(describeAiAction(action), expanded ? /Expand chord overview/ : /Collapse chord overview/);
  }
  assert.equal(validateAiAction({ type: 'set_song_chord_overview', songId: 'song-1', expanded: 'yes' }), null);
});

void test('SONG-LAYOUT-029: voice can resize song panes within supported bounds', () => {
  const action = { type: 'set_song_chord_pane_split', songId: 'song-1', overviewPercent: 65 } as const;
  assert.deepEqual(validateAiAction(action), action);
  assert.equal(requiresAiConfirmation(action), false);
  assert.match(describeAiAction(action), /Set song overview width to 65%/);
  assert.equal(validateAiAction({ ...action, overviewPercent: 29 }), null);
  assert.equal(validateAiAction({ ...action, overviewPercent: 71 }), null);
});

void test('PIA-30-OVERVIEW-011: voice can operate the song key editor', () => {
  for (const operation of ['open', 'fill', 'save', 'cancel'] as const) {
    const action = { type: 'set_song_key_editor', songId: 'song-1', operation, songKey: operation === 'fill' ? 'D' : null } as const;
    assert.deepEqual(validateAiAction(action), action);
    assert.equal(requiresAiConfirmation(action), false);
  }
  const setKey = { type: 'set_song_key_editor', songId: 'song-1', operation: 'save', songKey: 'F#m' } as const;
  assert.deepEqual(validateAiAction(setKey), setKey);
  assert.equal(validateAiAction({ type: 'set_song_key_editor', songId: 'song-1', operation: 'save', songKey: 'H' }), null);
  assert.equal(validateAiAction({ type: 'set_song_key_editor', songId: 'song-1', operation: 'fill', songKey: 12 }), null);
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

void test('SONG-AI-SEQ-001: appends an ordered AI sequence as one timed shard', () => {
  const sequence = [
    { pitch: 69, start: 0, duration: 500 },
    { pitch: 70, start: 500, duration: 500 },
    { pitch: 71, start: 1000, duration: 500 },
    { pitch: 72, start: 1500, duration: 1000 },
  ];
  const action = { type: 'add_sequence', songId: 'imagine', sectionId: 'intro', notes: sequence } as const;
  assert.deepEqual(validateAiAction(action), action);
  assert.equal(requiresAiConfirmation(action), true);
  assert.match(describeAiAction(action), /4-note sequence/);
  assert.doesNotMatch(describeAiAction(action), /intro|song-1/i);
  assert.equal(validateAiAction({ ...action, notes: [{ ...sequence[0], pitch: 10 }] }), null);
  assert.equal(validateAiAction({ ...action, notes: [{ ...sequence[0], duration: 0 }] }), null);
  assert.equal(validateAiAction({ ...action, notes: [sequence[1], sequence[0]] }), null);
  const data = appendSequenceShardData({
    chordVoicings: [[60, 64, 67]],
    midiSequences: [[{ pitch: 60, start: 0, duration: 400 }]],
    chordModes: ['chord'],
  }, 1, 'C', 'A*', sequence);
  assert.equal(data.progression, 'C A*');
  assert.deepEqual(data.midiSequences, [[{ pitch: 60, start: 0, duration: 400 }], sequence]);
  assert.deepEqual(data.chordModes, ['chord', 'sequence']);
  assert.deepEqual(data.chordVoicings, [[60, 64, 67], []]);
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

void test('AI-COACH-010: validates safe device actions', () => {
  const midi = { type: 'set_midi_device', kind: 'input', deviceId: 'piano-in' } as const;
  assert.deepEqual(validateAiAction(midi), midi);
  assert.deepEqual(validateAiAction({ type: 'refresh_midi' }), { type: 'refresh_midi' });
  assert.equal(validateAiAction({ type: 'export_diagnostics' }), null);
});

void test('AI-TRANSCRIBE-011/AI-CHAT-139: validates voice chat and dialog commands', () => {
  const closeChat = { type: 'manage_chat', command: 'close' } as const;
  const firstExample = { type: 'manage_chat', command: 'first-example' } as const;
  const namedExample = { type: 'manage_chat', command: 'example', exampleIndex: 2 } as const;
  const dialogAction = { type: 'interact_with_dialog', operation: 'activate', label: 'Continue' } as const;
  assert.deepEqual(validateAiAction(closeChat), closeChat);
  assert.deepEqual(validateAiAction(firstExample), firstExample);
  assert.deepEqual(validateAiAction(namedExample), namedExample);
  for (const command of ['top', 'up', 'down'] as const) {
    const scrollAction = { type: 'manage_chat', command } as const;
    assert.deepEqual(validateAiAction(scrollAction), scrollAction);
  }
  assert.equal(validateAiAction({ ...namedExample, exampleIndex: -1 }), null);
  assert.deepEqual(validateAiAction(dialogAction), dialogAction);
  assert.deepEqual(validateAiAction({ ...dialogAction, value: null }), { ...dialogAction, value: undefined });
  assert.equal(validateAiAction({ ...dialogAction, label: '' }), null);
});

void test('NAV-SONG-GROUP-003: AI can remove a song from its group', () => {
  const action = { type: 'remove_song_from_group', songId: 'song-1' } as const;
  assert.deepEqual(validateAiAction(action), action);
  assert.equal(validateAiAction({ type: 'remove_song_from_group' }), null);
  assert.equal(describeAiAction(action), 'Remove song from its group');
});

void test('NAV-SONG-GROUP-006: AI can reorder a song relative to another group member', () => {
  const action = { type: 'reorder_song_in_group', songId: 'a', targetSongId: 'b', position: 'after' } as const;
  assert.deepEqual(validateAiAction(action), action);
  assert.equal(validateAiAction({ ...action, position: 'inside' }), null);
  assert.equal(describeAiAction(action), 'Move song after song');
});
