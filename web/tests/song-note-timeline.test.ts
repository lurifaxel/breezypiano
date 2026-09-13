import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSongNoteTimeline, type NoteTimelineSong } from '../lib/song-note-timeline.ts';

void test('SONG-NOTES-002/003/004: derives timed notes from a chord arrangement', () => {
  const song: NoteTimelineSong = {
    transposeOffset: 1,
    sections: [{ id: 'verse', progression: 'C G', repeats: 1 }],
  };
  assert.deepEqual(buildSongNoteTimeline(song).slice(0, 4), [
    { pitch: 61, start: 0, duration: 1200, sectionId: 'verse', chordIndex: 0 },
    { pitch: 65, start: 0, duration: 1200, sectionId: 'verse', chordIndex: 0 },
    { pitch: 68, start: 0, duration: 1200, sectionId: 'verse', chordIndex: 0 },
    { pitch: 68, start: 2200, duration: 1200, sectionId: 'verse', chordIndex: 1 },
  ]);
});

void test('SONG-NOTES-004: preserves sequence timing and section repeats', () => {
  const song: NoteTimelineSong = {
    sections: [{ id: 'verse', progression: 'C', repeats: 2, chordModes: ['sequence'], midiSequences: [[{ pitch: 60, start: 0, duration: 200 }, { pitch: 64, start: 300, duration: 400 }]] }],
  };
  assert.deepEqual(buildSongNoteTimeline(song), [
    { pitch: 60, start: 0, duration: 200, sectionId: 'verse', chordIndex: 0 },
    { pitch: 64, start: 300, duration: 400, sectionId: 'verse', chordIndex: 0 },
    { pitch: 60, start: 2200, duration: 200, sectionId: 'verse', chordIndex: 0 },
    { pitch: 64, start: 2500, duration: 400, sectionId: 'verse', chordIndex: 0 },
  ]);
});
