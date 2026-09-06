import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MidiChordLatch,
  parseMidiNoteMessage,
} from '../lib/midi.ts';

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

void test('adds slowly played notes while a physical key remains held', () => {
  const latch = new MidiChordLatch();
  assert.deepEqual(
    latch.handle({ type: 'noteon', note: 60, velocity: 100 }),
    [60],
  );
  assert.deepEqual(
    latch.handle({ type: 'noteon', note: 64, velocity: 100 }),
    [60, 64],
  );
  assert.equal(latch.handle({ type: 'noteoff', note: 60, velocity: 0 }), null);
  assert.deepEqual(latch.handle({ type: 'noteon', note: 67, velocity: 100 }), [
    60,
    64,
    67,
  ]);
});

void test('keeps the latched chord after release until the next note', () => {
  const latch = new MidiChordLatch();
  latch.handle({ type: 'noteon', note: 60, velocity: 100 });
  latch.handle({ type: 'noteon', note: 64, velocity: 100 });
  assert.equal(latch.handle({ type: 'noteoff', note: 60, velocity: 0 }), null);
  assert.equal(latch.handle({ type: 'noteoff', note: 64, velocity: 0 }), null);
  assert.deepEqual(
    latch.handle({ type: 'noteon', note: 67, velocity: 100 }),
    [67],
  );
});

void test('resets held and latched notes when a new capture starts', () => {
  const latch = new MidiChordLatch();
  latch.handle({ type: 'noteon', note: 60, velocity: 100 });
  latch.handle({ type: 'noteon', note: 64, velocity: 100 });
  latch.reset();
  assert.deepEqual(latch.handle({ type: 'noteon', note: 67, velocity: 100 }), [67]);
});
