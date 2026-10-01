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
  songPlaybackCursorAt,
  songPlaybackEndMs,
  songLeadInDurationMs,
  songCountInCursorX,
  songPlaybackIndexAfterNoteCluster,
  songNoteStartAtSectionRepeat,
  songFallingCountInMs,
  songFallingCursorAt,
  rescaleSongPlaybackCursor,
  songGuideHasReleasedNotes,
} from '../lib/song-playback.ts';
import { buildSongNoteTimeline, songSectionStartMs } from '../lib/song-note-timeline.ts';
import { normalizeScoreDraft } from '../lib/score-graph.ts';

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

void test('SONG-VIEW-020: Falling playback has one 4/4 count-in bar and advances through misses', () => {
  const countIn = songFallingCountInMs(120);
  assert.equal(countIn, 2000);
  assert.equal(songFallingCursorAt(0, 120), -countIn);
  assert.equal(songFallingCursorAt(1500, 120), -500);
  assert.equal(songFallingCursorAt(2500, 120), 500);
});

void test('SONG-PLAY-025: persisted chord mode takes precedence over captured sequence data', () => {
  assert.equal(guideChordMode('chord', 3), 'chord');
  assert.equal(guideChordMode('sequence', 3), 'sequence');
  assert.equal(guideChordMode(undefined, 3), 'sequence');
});

void test('SONG-PLAY-024: playback cursor advances continuously only when wait mode is off', () => {
  assert.equal(songPlaybackCursorAt(500, 125, false), 625);
  assert.equal(songPlaybackCursorAt(500, 125, true), 500);
  assert.equal(songPlaybackCursorAt(0, -20, false), 0);
});

void test('SONG-NOTES-023: playback ends at the end of the final 4/4 bar', () => {
  const notes = [{ id: 'last', pitch: 60, start: 0, duration: 1500, sectionId: 'verse', chordIndex: 0 }];
  assert.equal(songPlaybackEndMs(notes, 120), 2000);
  assert.equal(songPlaybackEndMs([{ ...notes[0]!, start: 0, duration: 2000 }], 120), 2000);
});

void test('SONG-PLAY-027: lead-in lasts two 4/4 bars at the song tempo', () => {
  assert.equal(songLeadInDurationMs(120), 4000);
  assert.equal(songLeadInDurationMs(100), 4800);
});

void test('SONG-PLAY-028: count-in playhead keeps playback speed and starts offscreen when needed', () => {
  assert.equal(songCountInCursorX(20, 0.02, 1000, 4000, 1000), -60);
  assert.equal(songCountInCursorX(20, 0.02, 1000, 4000, 3000), -20);
  assert.equal(songCountInCursorX(20, 0.02, 1000, 4000, 5000), 20);
});

void test('SONG-PLAY-029: repeated chord targets wait until all notes from the matched press are released', () => {
  const matchedNotes = [60, 64, 67];
  assert.equal(songGuideHasReleasedNotes(matchedNotes, [60, 64, 67]), false);
  assert.equal(songGuideHasReleasedNotes(matchedNotes, [60, 64]), false);
  assert.equal(songGuideHasReleasedNotes(matchedNotes, [72]), true);
  assert.equal(songGuideHasReleasedNotes(matchedNotes, []), true);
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

void test('SONG-VIEW-020: shared playback frame retains the negative count-in cursor', () => {
  assert.equal(songPlaybackFrameAt([], -2000).cursorMs, -2000);
});

void test('SONG-VIEW-035: canonical Falling notes follow the selected song BPM', () => {
  const result = normalizeScoreDraft({
    title: 'Tempo override',
    sections: [{ id: 'verse', name: 'Verse', notes: [
      { id: 'late', pitch: 60, startTick: 3840, durationTicks: 960, hand: 'right' },
    ] }],
    tempoMap: [{ startTick: 0, bpm: 100 }],
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const song = { sections: [{ id: 'verse', progression: '' }], score: result.value, bpm: 200 };
  const notes = buildSongNoteTimeline(song);
  assert.equal(notes[0]?.start, 1200);
  assert.equal(notes[0]?.duration, 300);
  assert.equal(songSectionStartMs(song, 'verse', notes), 0, 'SONG-VIEW-035: section offsets use the selected song BPM');
});

void test('SONG-VIEW-036: BPM edits preserve the cursor position in beats', () => {
  assert.equal(rescaleSongPlaybackCursor(3000, 40, 240), 500);
  assert.equal(rescaleSongPlaybackCursor(-3000, 40, 240), -500);
});

void test('SONG-VIEW-038: Falling hints stay on the currently sounding cluster', () => {
  const starts = [0, 500, 1000];
  assert.equal(songPlaybackContainingIndexAt(starts, 100), 0);
  assert.equal(songPlaybackContainingIndexAt(starts, 500), 1);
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

void test('SONG-NOTES-020: completing note guidance preserves terminal chord progress after switching views', () => {
  const targetStarts = [0, 500];
  const nextIndex = songPlaybackIndexAfterNoteCluster(targetStarts, undefined);
  assert.equal(nextIndex, targetStarts.length);
  assert.equal(songPlaybackContainingIndexAt(targetStarts, 901, nextIndex), targetStarts.length);
});

void test('SONG-REPEAT-007: keeps inner-repeat and section-repeat occurrence indexes distinct', () => {
  const result = normalizeScoreDraft({
    title: 'Nested repeats',
    sections: [{ id: 'verse', name: 'Verse', repeatCount: 2, notes: [
      { id: 'target-note', pitch: 60, startTick: 0, durationTicks: 960, hand: 'right' },
    ] }],
    chordAnnotations: [{ id: 'target-chord', label: 'C*', noteIds: ['target-note'], startTick: 0, durationTicks: 960, provenance: 'authored' }],
    repeats: [{ id: 'inner-repeat', startMeasureId: 'verse-measure-1', endMeasureId: 'verse-measure-1', times: 2 }],
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  const notes = buildSongNoteTimeline({ sections: [], score: result.value });
  assert.deepEqual(notes.map((note) => [note.start, note.sectionRepeatIndex]), [
    [0, 0], [2400, 0], [4800, 1], [7200, 1],
  ]);
  assert.equal(songNoteStartAtSectionRepeat(notes, 'verse', 'target-note', 1), 4800);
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
