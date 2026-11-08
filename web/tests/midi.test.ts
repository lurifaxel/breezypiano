import test from 'node:test';
import assert from 'node:assert/strict';

import {
  MidiNoteHoldShortcut,
  MidiChordLatch,
  heldKeyboardNotes,
  parseMidiNoteMessage,
  shouldUseMidiPlayback,
  sendMidiChord,
  sendMidiNote,
} from '../lib/midi.ts';

void test('falls back to app audio when preferred MIDI playback has no output', () => {
  assert.equal(shouldUseMidiPlayback(true, null), false, 'CHORD-EXPLORER-MIDI-2: missing MIDI output must use app audio');
  assert.equal(shouldUseMidiPlayback(false, { send: () => {} }), false, 'SETTINGS-9: disabled MIDI preference must use app audio');
  assert.equal(shouldUseMidiPlayback(true, { send: () => {} }), true, 'SETTINGS-8: enabled MIDI preference uses an available output');
  const disconnectedOutput = { send: () => {}, state: 'disconnected' as const };
  const closedOutput = { send: () => {}, connection: 'closed' as const };
  assert.equal(shouldUseMidiPlayback(true, disconnectedOutput), false, 'SETTINGS-12: disconnected MIDI output must use app audio');
  assert.equal(shouldUseMidiPlayback(true, closedOutput), false, 'SETTINGS-12: closed MIDI output must use app audio');
});

void test('sends note-on and note-off messages to a MIDI output', () => {
  const messages: number[][] = [];
  const output = { send: (message: number[]) => messages.push(message) };
  sendMidiNote(output, 60, 96, 'noteon', 2);
  sendMidiNote(output, 60, 0, 'noteoff', 2);
  assert.deepEqual(messages, [
    [0x92, 60, 96],
    [0x82, 60, 0],
  ]);
});

void test('PIA-28-026: releases speaker-played chord notes after their requested duration', () => {
  const messages: number[][] = [];
  const output = { send: (message: number[]) => messages.push(message) };
  let release: (() => void) | undefined;
  let releaseAfterMs = 0;
  sendMidiChord(output, [60, 64, 67], 1750, (callback, delayMs) => {
    release = callback;
    releaseAfterMs = delayMs;
  });
  assert.equal(releaseAfterMs, 1750, 'PIA-28-026: MIDI note-off uses the configured chord duration');
  assert.deepEqual(messages, [[0x90, 60, 100], [0x90, 64, 100], [0x90, 67, 100]]);
  release?.();
  assert.deepEqual(messages.slice(3), [[0x80, 60, 0], [0x80, 64, 0], [0x80, 67, 0]]);
});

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

void test('SONG-KEYBOARD-004: global piano activity comes only from currently held MIDI keys', () => {
  assert.deepEqual(heldKeyboardNotes([60, 67]), [60, 67]);
  assert.deepEqual(heldKeyboardNotes([]), []);
});

void test('AI-VOICE-MIDI-001: holding MIDI 49 and 71 together for one second triggers once', () => {
  let activations = 0;
  const pending = new Map<number, () => void>();
  let nextId = 0;
  const shortcut = new MidiNoteHoldShortcut(
    () => { activations += 1; },
    1000,
    (callback, delayMs) => {
      assert.equal(delayMs, 1000);
      const id = ++nextId;
      pending.set(id, callback);
      return id;
    },
    (id) => { pending.delete(id); },
  );
  const press = (note: number) => shortcut.handle({ type: 'noteon', note, velocity: 100 });
  const release = (note: number) => shortcut.handle({ type: 'noteoff', note, velocity: 0 });
  const fireTimers = () => {
    const callbacks = [...pending.values()];
    pending.clear();
    callbacks.forEach((callback) => callback());
  };

  press(49);
  assert.equal(pending.size, 0, 'one note must not start the hold timer');
  press(60);
  press(71);
  assert.equal(pending.size, 1, 'the timer starts when both target notes are held');
  fireTimers();
  assert.equal(activations, 1);
  press(71);
  fireTimers();
  assert.equal(activations, 1, 'repeated note-on must not retrigger');

  release(71);
  press(71);
  fireTimers();
  assert.equal(activations, 2, 'breaking and repeating the hold re-arms the shortcut');
});

void test('AI-VOICE-MIDI-001: releasing early or resetting cancels a pending shortcut', () => {
  let activations = 0;
  const pending = new Map<number, () => void>();
  let nextId = 0;
  const shortcut = new MidiNoteHoldShortcut(
    () => { activations += 1; },
    1000,
    (callback) => { const id = ++nextId; pending.set(id, callback); return id; },
    (id) => { pending.delete(id); },
  );
  const press = (note: number) => shortcut.handle({ type: 'noteon', note, velocity: 100 });
  const release = (note: number) => shortcut.handle({ type: 'noteoff', note, velocity: 0 });
  press(49);
  press(71);
  assert.equal(pending.size, 1);
  release(49);
  assert.equal(pending.size, 0, 'release before threshold cancels activation');
  press(49);
  assert.equal(pending.size, 1);
  shortcut.reset();
  assert.equal(pending.size, 0, 'disconnect and cleanup cancel activation');
  assert.equal(activations, 0);
});
