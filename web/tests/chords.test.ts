import assert from 'node:assert/strict';
import test from 'node:test';

import { identifyChord, noteNames, parseChord } from '../lib/chords.ts';

void test('parses major and minor chord names', () => {
  assert.deepEqual(parseChord('C')?.midiNotes, [60, 64, 67]);
  assert.deepEqual(parseChord('Am')?.notes, ['A', 'C', 'E']);
  assert.equal(parseChord('not a chord'), null);
});

void test('identifies detected triads across inversions', () => {
  assert.equal(identifyChord([64, 67, 72])?.name, 'C');
  assert.equal(identifyChord([57, 60, 64])?.name, 'Am');
  assert.equal(identifyChord([60, 61, 67]), null);
});

void test('collapses octave duplicates into note names', () => {
  assert.deepEqual(noteNames([48, 60, 64, 67, 72]), ['C', 'E', 'G']);
});
