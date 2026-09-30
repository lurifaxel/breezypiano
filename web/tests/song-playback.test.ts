import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_SONG_BPM,
  SONG_BPM_MAX,
  SONG_BPM_MIN,
  metronomeBeat,
  normalizeSongBpm,
  guideChordMode,
  songPlaybackFrameAt,
  songPlaybackIndexAt,
  songPlaybackContainingIndexAt,
  songPlaybackSectionFrameAt,
  scoreChordAnnotationAt,
  songPlaybackCursorAfterTarget,
} from '../lib/song-playback.ts';
import { songSectionStartMs } from '../lib/song-note-timeline.ts';

void test('SONG-PLAY-001: defaults and clamps each song BPM', () => {
  assert.equal(normalizeSongBpm(undefined), DEFAULT_SONG_BPM);
  assert.equal(normalizeSongBpm(39), SONG_BPM_MIN);
  assert.equal(normalizeSongBpm(241), SONG_BPM_MAX);
  assert.equal(normalizeSongBpm(120), 120);
});

void test('SONG-PLAY-006: accents beats one and three in a four-beat measure', () => {
  assert.deepEqual([0, 1, 2, 3].map(metronomeBeat), [
    { beat: 1, accented: true },
    { beat: 2, accented: false },
    { beat: 3, accented: true },
    { beat: 4, accented: false },
  ]);
});

void test('SONG-PLAY-025: persisted chord mode takes precedence over captured sequence data', () => {
  assert.equal(guideChordMode('chord', 3), 'chord');
  assert.equal(guideChordMode('sequence', 3), 'sequence');
  assert.equal(guideChordMode(undefined, 3), 'sequence');
});

void test('SONG-NOTES-004: shared playback frame identifies active and upcoming note occurrences', () => {
  const notes = [
    { id: 'c', pitch: 60, start: 0, duration: 500, sectionId: 'verse', chordIndex: 0 },
    { id: 'e', pitch: 64, start: 0, duration: 250, sectionId: 'verse', chordIndex: 0 },
    { id: 'g', pitch: 67, start: 500, duration: 250, sectionId: 'verse', chordIndex: 1 },
    { id: 'c', pitch: 60, start: 1000, duration: 250, sectionId: 'verse', chordIndex: 2 },
  ];

  const frame = songPlaybackFrameAt(notes, 500);
  assert.deepEqual(frame.active.map((event) => event.occurrenceId), ['g@500']);
  assert.deepEqual(frame.upcoming.map((event) => event.occurrenceId), ['c@1000']);
  assert.equal(frame.cursorMs, 500);
  assert.deepEqual(songPlaybackFrameAt(notes, 250).active.map((event) => event.occurrenceId), ['c@0']);
});

void test('SONG-NOTES-004: switching views derives each target from the retained cursor', () => {
  const cursorMs = 500;
  assert.equal(songPlaybackIndexAt([0, 500, 1000], cursorMs), 1);
  assert.equal(songPlaybackIndexAt([0, 1000], cursorMs), 1);
  assert.equal(songPlaybackIndexAt([0, 500, 1000], 1500), 3);
});

void test('SONG-NOTES-004: chord targets retain the containing sequence chord', () => {
  assert.equal(songPlaybackContainingIndexAt([0, 500, 1000], 750), 1);
  assert.equal(songPlaybackContainingIndexAt([500, 1000], 100), 0);
});

void test('SONG-NOTES-004: coincident chord targets preserve their ordinal and completion', () => {
  assert.equal(songPlaybackContainingIndexAt([0, 0, 500], 0), 0);
  assert.equal(songPlaybackContainingIndexAt([0, 0, 500], 0, 1), 1);
  assert.equal(songPlaybackContainingIndexAt([0, 500], 600, 2), 2);
});

void test('SONG-NOTES-004: advancing past the last guide target retains an end cursor', () => {
  assert.equal(songPlaybackCursorAfterTarget([0, 500], 2, 901), 901);
});

void test('SONG-NOTES-004: section frames stay inactive outside their global range', () => {
  const notes = [{ id: 'later', pitch: 60, start: 0, duration: 500, sectionId: 'later', chordIndex: 0 }];
  assert.equal(songPlaybackSectionFrameAt(notes, 250, 1000, 1500), undefined);
  assert.deepEqual(songPlaybackSectionFrameAt(notes, 1000, 1000, 1500)?.active.map((note) => note.id), ['later']);
});

void test('SONG-NOTES-004: section start preserves an authored leading rest', () => {
  const song = { bpm: 120, sections: [{ id: 'verse', progression: '', noteEvents: [{ id: 'late', pitch: 60, start: 2, duration: 1, hand: 'right' as const }] }] };
  const notes = [{ id: 'late', pitch: 60, start: 1000, duration: 500, sectionId: 'verse', chordIndex: -1 }];
  assert.equal(songSectionStartMs(song, 'verse', notes), 0);
});

void test('SONG-NOTES-004: score annotation order does not depend on persisted IDs', () => {
  const score = {
    notes: [{ id: 'source-note', sectionId: 'verse' }],
    chordAnnotations: [{ id: 'persisted-id', label: 'C', noteIds: ['source-note'], startTick: 0 }],
  };
  assert.equal(scoreChordAnnotationAt(score, 'verse', 0)?.id, 'persisted-id');
});
