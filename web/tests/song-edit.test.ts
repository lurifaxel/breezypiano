import assert from 'node:assert/strict';
import test from 'node:test';
import { adjustLyricChordPlacements } from '../lib/song-edit.ts';

void test('PIA-9-LYRICS-004: editing lyrics keeps chord placements anchored to their text', () => {
  assert.deepEqual(
    adjustLyricChordPlacements('Hello world', 'Hello brave world', [{ index: 6, chord: 'C' }]),
    [{ index: 12, chord: 'C' }],
  );
  assert.deepEqual(
    adjustLyricChordPlacements('Hello brave world', 'Hello world', [{ index: 12, chord: 'C' }]),
    [{ index: 6, chord: 'C' }],
  );
});
