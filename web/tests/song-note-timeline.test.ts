import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSongNoteTimeline, projectNoteEventsToChordLabels, type NoteTimelineSong } from '../lib/song-note-timeline.ts';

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

void test('SONG-MUSIC-001/002/003/004: uses canonical beat-timed note events', () => {
  const song: NoteTimelineSong = {
    bpm: 60,
    sections: [{
      id: 'verse',
      progression: '',
      noteEvents: [
        { id: 'left-c', pitch: 48, start: 0, duration: 2, hand: 'left', velocity: 0.6 },
        { id: 'right-e', pitch: 64, start: 1, duration: 1, hand: 'right' },
      ],
    }],
  };
  assert.deepEqual(buildSongNoteTimeline(song), [
    { id: 'left-c', pitch: 48, start: 0, duration: 2000, sectionId: 'verse', chordIndex: -1, hand: 'left', velocity: 0.6 },
    { id: 'right-e', pitch: 64, start: 1000, duration: 1000, sectionId: 'verse', chordIndex: -1, hand: 'right', velocity: undefined },
  ]);
});

void test('SONG-PROJECTION-001/006: projects note clusters without discarding note data', () => {
  const song: NoteTimelineSong = {
    bpm: 60,
    sections: [{ id: 'verse', progression: '', noteEvents: [
      { id: 'c', pitch: 60, start: 0, duration: 1, hand: 'left' },
      { id: 'e', pitch: 64, start: 0, duration: 1, hand: 'right' },
      { id: 'g', pitch: 67, start: 0, duration: 1, hand: 'right' },
      { id: 'a', pitch: 69, start: 2, duration: 1, hand: 'right' },
    ] }],
  };
  assert.deepEqual(projectNoteEventsToChordLabels(buildSongNoteTimeline(song)), ['C', 'A*']);
  assert.equal(song.sections[0]!.noteEvents?.length, 4);
});
