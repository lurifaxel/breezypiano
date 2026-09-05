import test from 'node:test';
import assert from 'node:assert/strict';
import { assignChordHand, chordIndexesForHand, emptyChordHandGroups, groupChordPair, moveChordToHand, removeChordFromGroups, reorderChordInHand, reorderChordItems, swapChordGroups } from '../lib/song-groups.ts';

void test('assigns a chord to one hand and removes it from the other', () => {
  const groups = assignChordHand({ left: [0], right: [1] }, 1, 'left');
  assert.deepEqual(groups, { left: [0, 1], right: [] });
});

void test('clears a chord assignment', () => {
  assert.deepEqual(assignChordHand({ left: [2], right: [1] }, 2, null), { left: [], right: [1] });
});

void test('returns only valid indexes for a hand group', () => {
  assert.deepEqual(chordIndexesForHand({ ...emptyChordHandGroups(), left: [-1, 0, 4, 9] }, 'left', 5), [0, 4]);
});

void test('moves a chord between groups at the dropped position', () => {
  assert.deepEqual(moveChordToHand({ left: [0, 2], right: [1, 3] }, 2, 'right', 1), { left: [0], right: [1, 2, 3] });
});

void test('reorders a chord inside its group', () => {
  assert.deepEqual(reorderChordInHand({ left: [0, 1, 2], right: [] }, 'left', 0, 2), { left: [1, 2, 0], right: [] });
});

void test('creates an implicit group when one chord is dropped on another', () => {
  assert.deepEqual(groupChordPair(emptyChordHandGroups(), 3, 1), { left: [1, 3], right: [] });
});

void test('removes a grouped chord when it is dragged back to the single-chord lane', () => {
  assert.deepEqual(removeChordFromGroups({ left: [0, 1], right: [2] }, 1), { left: [0], right: [2] });
});

void test('swaps the contents when one group is dropped on the other', () => {
  assert.deepEqual(swapChordGroups({ left: [0, 1], right: [2, 3] }), { left: [2, 3], right: [0, 1] });
});

void test('reorders a grouped block around a single chord', () => {
  assert.deepEqual(reorderChordItems({ left: [0, 1], right: [] }, 3, 0, 2), { order: [2, 0, 1], groups: { left: [1, 2], right: [] } });
});
