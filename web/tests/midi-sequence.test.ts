import test from 'node:test';
import assert from 'node:assert/strict';

import { captureMidiSequence, playMidiSequence, sequenceName, type TimedMidiEvent } from '../lib/midi-sequence.ts';

void test('captures relative timing, durations, simultaneous notes, and order', () => {
  const events: TimedMidiEvent[] = [
    { type: 'noteon', note: 64, time: 100 },
    { type: 'noteon', note: 60, time: 100 },
    { type: 'noteoff', note: 64, time: 250 },
    { type: 'noteoff', note: 60, time: 400 },
    { type: 'noteon', note: 67, time: 500 },
    { type: 'noteoff', note: 67, time: 650 },
  ];
  assert.deepEqual(captureMidiSequence(events), [
    { pitch: 64, start: 0, duration: 150 },
    { pitch: 60, start: 0, duration: 300 },
    { pitch: 67, start: 400, duration: 150 },
  ]);
});

void test('names a sequence from its first played note with one asterisk', () => {
  assert.equal(sequenceName([{ pitch: 61, start: 0, duration: 100 }]), 'C#*');
});

void test('plays simultaneous notes together and keeps the full recorded duration', async () => {
  const played: number[] = [];
  const waits: number[] = [];
  const started = Date.now();
  await playMidiSequence(
    [
      { pitch: 60, start: 0, duration: 300 },
      { pitch: 64, start: 0, duration: 100 },
      { pitch: 67, start: 150, duration: 50 },
    ],
    (pitch) => { played.push(pitch); },
    async (milliseconds) => { waits.push(milliseconds); await new Promise((resolve) => setTimeout(resolve, milliseconds)); },
  );
  assert.deepEqual(played, [60, 64, 67]);
  assert.ok(Date.now() - started >= 280);
  assert.ok(waits.length >= 3);
});

void test('reports each sequence note offset to playback callbacks', async () => {
  const starts: number[] = [];
  await playMidiSequence(
    [{ pitch: 60, start: 0, duration: 100 }, { pitch: 64, start: 150, duration: 100 }],
    (_pitch, _duration, start) => { starts.push(start); },
    async () => {},
  );
  assert.deepEqual(starts, [0, 150]);
});

void test('PIA-28-031: sustains sequence notes through the configured chord span', async () => {
  const played: Array<{ pitch: number; duration: number; start: number }> = [];
  const waits: number[] = [];
  await playMidiSequence(
    [{ pitch: 60, start: 0, duration: 150 }, { pitch: 64, start: 400, duration: 150 }],
    (pitch, duration, start) => { played.push({ pitch, duration, start }); },
    async (milliseconds) => { waits.push(milliseconds); },
    undefined,
    1000,
  );
  assert.deepEqual(played, [
    { pitch: 60, duration: 1000, start: 0 },
    { pitch: 64, duration: 600, start: 400 },
  ], 'PIA-28-031: each note-off reaches the chord span end');
  assert.ok(waits.at(-1)! >= 900, 'PIA-28-031: playback waits through the remaining configured span');
});
