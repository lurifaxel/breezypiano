import assert from 'node:assert/strict';
import test from 'node:test';
import { adjustLyricChordPlacements, reorderChordRowBreaks } from '../lib/song-edit.ts';

void test('SONG-DND-025: only the dragged chord crosses the targeted row break', () => {
  assert.deepEqual(reorderChordRowBreaks([2], [0, 1, 2, 3], 1, 2), [1]);
  assert.deepEqual(reorderChordRowBreaks([3, 5], [1, 2, 0, 3, 4, 5], 0, 2), [3, 5]);
});

void test('SONG-DND-042: whole-group reorder keeps every moved chord in the target row', () => {
  assert.deepEqual(reorderChordRowBreaks([3], [0, 1, 4, 5, 2, 3], 4, 2, [4, 5]), [5]);
});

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
