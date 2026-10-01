import assert from 'node:assert/strict';
import test from 'node:test';

import { CHORD_SHARD_DURATION_MS, chordShardScoreNotes, chordShardSequence, defaultChordShardMode } from '../lib/song-shards.ts';

void test('CHORD-EXPLORER-SHARD-12: infers speaker mode from legacy shard timing when mode metadata is absent', () => {
  assert.equal(defaultChordShardMode(undefined, []), 'chord');
  assert.equal(defaultChordShardMode(undefined, [{ pitch: 60, start: 0, duration: 100 }] ), 'sequence');
  assert.equal(defaultChordShardMode('chord', [{ pitch: 60, start: 0, duration: 100 }]), 'chord');
});

void test('SONG-SHARD-006/SONG-VIEW-023: creates simultaneous default-length notes for chord mode', () => {
  assert.deepEqual(chordShardSequence([60, 64, 67]), [
    { pitch: 60, start: 0, duration: CHORD_SHARD_DURATION_MS },
    { pitch: 64, start: 0, duration: CHORD_SHARD_DURATION_MS },
    { pitch: 67, start: 0, duration: CHORD_SHARD_DURATION_MS },
  ]);
});

void test('SONG-MODE-003: keeps sequence timing available when chord mode is selected', () => {
  const sequence = [
    { pitch: 60, start: 0, duration: 180 },
    { pitch: 64, start: 300, duration: 240 },
  ];
  assert.deepEqual(chordShardSequence([60, 64], 'sequence', sequence), sequence);
  assert.deepEqual(chordShardSequence([60, 64], 'chord', sequence), [
    { pitch: 60, start: 0, duration: CHORD_SHARD_DURATION_MS },
    { pitch: 64, start: 0, duration: CHORD_SHARD_DURATION_MS },
  ]);
});

void test('SONG-ADD-012: maps captured chord tones to one score onset while sequence mode keeps its timing', () => {
  const captured = [
    { pitch: 60, start: 0, duration: 180 },
    { pitch: 64, start: 210, duration: 150 },
    { pitch: 67, start: 380, duration: 220 },
  ];
  assert.deepEqual(chordShardScoreNotes([60, 64, 67], 'chord', captured), [
    { pitch: 60, startBeat: 0, durationBeats: 4 },
    { pitch: 64, startBeat: 0, durationBeats: 4 },
    { pitch: 67, startBeat: 0, durationBeats: 4 },
  ]);
  assert.deepEqual(chordShardScoreNotes([60, 64, 67], 'sequence', captured), [
    { pitch: 60, startBeat: 0, durationBeats: 0.3 },
    { pitch: 64, startBeat: 0.35, durationBeats: 0.25 },
    { pitch: 67, startBeat: 380 / 600, durationBeats: 220 / 600 },
  ]);
});
