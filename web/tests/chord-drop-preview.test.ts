import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chordDropPreview } from '../lib/song-groups.ts';

await test('SONG-GROUP-002: drop preview distinguishes grouping, moving, and reordering', () => {
  const groups = { left: [0, 1], right: [2, 3] };
  assert.equal(chordDropPreview(groups, 6, 4, null, 5, null), 'group');
  assert.equal(chordDropPreview(groups, 6, 4, null, 0, 'left'), 'move');
  assert.equal(chordDropPreview(groups, 6, 0, null, 2, 'right'), 'move');
  assert.equal(chordDropPreview(groups, 6, 0, null, 1, 'left'), 'reorder');
  assert.equal(chordDropPreview(groups, 6, 0, null, 4, null), 'group');
  assert.equal(chordDropPreview(groups, 6, null, 'left', 4, null), 'reorder');
});

await test('drop preview ignores absent drags, self drops, and out-of-range indexes', () => {
  const groups = { left: [0, 1], right: [] };
  assert.equal(chordDropPreview(groups, 4, null, null, 2, null), null);
  assert.equal(chordDropPreview(groups, 4, 2, null, 2, null), null);
  assert.equal(chordDropPreview(groups, 4, null, 'left', 0, 'left'), null);
  assert.equal(chordDropPreview(groups, 4, 9, null, 2, null), null);
  assert.equal(chordDropPreview(groups, 4, 2, null, 9, null), null);
  assert.equal(chordDropPreview(groups, 4, null, 'right', 2, null), null);
});
