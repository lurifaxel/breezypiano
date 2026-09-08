import assert from 'node:assert/strict';
import test from 'node:test';

import {
  transposeChordName,
  transposeMidiSequence,
  transposeOffsetDisplay,
} from '../lib/song-transpose.ts';

void test('transposes chord roots and slash bass notes without changing quality', () => {
  assert.equal(transposeChordName('Cmaj7', 2), 'Dmaj7');
  assert.equal(transposeChordName('C/E', 2), 'D/F#');
  assert.equal(transposeChordName('Bb7', -1), 'A7');
});

void test('transposes sequence pitches while preserving timing', () => {
  const sequence = [
    { pitch: 60, start: 0, duration: 240 },
    { pitch: 64, start: 0, duration: 120 },
    { pitch: 67, start: 300, duration: 90 },
  ];
  assert.deepEqual(transposeMidiSequence(sequence, 13), [
    { pitch: 73, start: 0, duration: 240 },
    { pitch: 77, start: 0, duration: 120 },
    { pitch: 80, start: 300, duration: 90 },
  ]);
});

void test('wraps the displayed pitch class while retaining octave displacement', () => {
  assert.deepEqual(transposeOffsetDisplay(13), { pitchClass: 1, octaves: 1 });
  assert.deepEqual(transposeOffsetDisplay(-13), { pitchClass: 11, octaves: -1 });
});
