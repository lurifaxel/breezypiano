import assert from 'node:assert/strict';
import test from 'node:test';

import {
  DEFAULT_SONG_BPM,
  SONG_BPM_MAX,
  SONG_BPM_MIN,
  metronomeBeat,
  normalizeSongBpm,
  guideChordMode,
} from '../lib/song-playback.ts';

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

void test('SONG-PLAY-025: persisted chord mode takes precedence over captured sequence data', () => {
  assert.equal(guideChordMode('chord', 3), 'chord');
  assert.equal(guideChordMode('sequence', 3), 'sequence');
  assert.equal(guideChordMode(undefined, 3), 'sequence');
});
