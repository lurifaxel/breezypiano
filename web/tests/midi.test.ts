import test from 'node:test';
import assert from 'node:assert/strict';

import { parseMidiNoteMessage } from '../lib/midi.ts';

void test('parses note-on messages across MIDI channels', () => {
  assert.deepEqual(parseMidiNoteMessage([0x90, 60, 100]), {
    type: 'noteon',
    note: 60,
    velocity: 100,
  });
  assert.deepEqual(parseMidiNoteMessage([0x93, 64, 80]), {
    type: 'noteon',
    note: 64,
    velocity: 80,
  });
});

void test('treats zero-velocity note-on messages as note-off messages', () => {
  assert.deepEqual(parseMidiNoteMessage([0x90, 60, 0]), {
    type: 'noteoff',
    note: 60,
    velocity: 0,
  });
});

void test('ignores non-note and incomplete MIDI messages', () => {
  assert.equal(parseMidiNoteMessage([0xb0, 1, 127]), null);
  assert.equal(parseMidiNoteMessage([0x90, 60]), null);
});
