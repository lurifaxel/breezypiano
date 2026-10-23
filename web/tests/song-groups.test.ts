import test from 'node:test';
import assert from 'node:assert/strict';
import { assignChordHand, chordDropIntent, chordDropPreview, chordIndexesForHand, emptyChordHandGroups, groupChordPair, moveChordToHand, normalizeChordHandGroups, removeChordFromGroups, reorderChordInHand, reorderChordItems, reorderChordTimings, swapChordGroups, chordLaneDropIntent, settledDragBounds } from '../lib/song-groups.ts';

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

void test('SONG-GROUP-001: normalizes legacy groups to two distinct chords', () => {
  assert.deepEqual(normalizeChordHandGroups({ left: [0, 1, 2], right: [2, 3, 4] }, 5), { left: [0, 1], right: [3, 4] });
});

void test('moves a chord between groups at the dropped position', () => {
  assert.deepEqual(moveChordToHand({ left: [0, 2], right: [1, 3] }, 2, 'right', 1), { left: [0], right: [1, 2] });
});

void test('reorders a chord inside its group', () => {
  assert.deepEqual(reorderChordInHand({ left: [0, 1, 2], right: [] }, 'left', 0, 2), { left: [1, 0], right: [] });
});

void test('SONG-DND-046: group reorder respects both sides of the sibling', () => {
  const groups = { left: [0, 1], right: [] };
  assert.deepEqual(reorderChordInHand(groups, 'left', 0, 1, 'before'), groups);
  assert.deepEqual(reorderChordInHand(groups, 'left', 0, 1, 'after').left, [1, 0]);
  assert.deepEqual(reorderChordInHand(groups, 'left', 1, 0, 'before').left, [1, 0]);
  assert.deepEqual(reorderChordInHand(groups, 'left', 1, 0, 'after'), groups);
});

void test('creates an implicit group when one chord is dropped on another', () => {
  assert.deepEqual(groupChordPair(emptyChordHandGroups(), 3, 1), { left: [1, 3], right: [] });
});

void test('SONG-GROUP-003: regrouping reuses the source hand and preserves the other group', () => {
  assert.deepEqual(groupChordPair({ left: [0, 1], right: [2, 3] }, 2, 4, 'right'), {
    left: [0, 1],
    right: [2, 4],
  });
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

void test('reorders a single chord without breaking existing group membership', () => {
  assert.deepEqual(reorderChordItems({ left: [1, 2], right: [] }, 4, 0, 3), {
    order: [1, 2, 3, 0],
    groups: { left: [0, 1], right: [] },
  });
});

void test('supports explicit after insertion while preserving group membership', () => {
  assert.deepEqual(reorderChordItems({ left: [1, 2], right: [] }, 4, 0, 3, 'after'), {
    order: [1, 2, 3, 0],
    groups: { left: [0, 1], right: [] },
  });
  assert.deepEqual(reorderChordItems({ left: [1, 2], right: [] }, 4, 3, 0, 'after'), {
    order: [0, 3, 1, 2],
    groups: { left: [2, 3], right: [] },
  });
});

void test('PIA-28-011: chord timing spans follow their chords when reordered', () => {
  assert.deepEqual(reorderChordTimings([1, 0], [
    { startTick: 0, durationTicks: 5, noteIds: ['c-tone'] },
    { startTick: 5, durationTicks: 2, noteIds: ['g-tone'] },
  ], 4), [
    { startTick: 0, durationTicks: 2, noteIds: ['g-tone'] },
    { startTick: 2, durationTicks: 5, noteIds: ['c-tone'] },
  ]);
});

void test('describes the visible preview for each chord drop outcome', () => {
  const groups = { left: [0, 1], right: [] };
  assert.equal(chordDropPreview(groups, 4, 2, null, 3), 'group');
  assert.equal(chordDropPreview(groups, 4, 0, null, 1, 'left'), 'reorder');
  assert.equal(chordDropPreview(groups, 4, 2, null, 0, 'left'), 'move');
  assert.equal(chordDropPreview(groups, 4, 0, null, 2), 'group', 'SONG-GROUP-002: a grouped shard can create a new pair');
  assert.equal(chordDropPreview(groups, 4, 0, 'left', 2), 'reorder');
});

void test('SONG-DND-009: keeps rightward midpoint crossings as reorder intents', () => {
  assert.equal(chordDropIntent(100, 100, 150.1, 'group', true).kind, 'reorder');
  assert.equal(chordDropIntent(100, 100, 149.9, 'group', true).kind, 'group');
  assert.equal(chordDropIntent(100, 100, 150.1, 'group', true, true).kind, 'group', 'SONG-DND-029: an active group preview survives midpoint jitter');
});

void test('keeps the center grouping zone narrow and stable for other directions', () => {
  assert.equal(chordDropIntent(100, 100, 142.4, 'group').kind, 'reorder');
  assert.equal(chordDropIntent(100, 100, 142.5, 'group').kind, 'group');
  assert.equal(chordDropIntent(100, 100, 157.4, 'group').kind, 'group');
  assert.equal(chordDropIntent(100, 100, 157.6, 'group').kind, 'reorder');
  assert.equal(chordDropIntent(100, 100, 149.9, 'group').kind, 'group');
  assert.equal(chordDropIntent(100, 100, 150.1, 'group').kind, 'group', 'SONG-DND-029: midpoint jitter keeps group intent stable');
  assert.equal(chordDropIntent(100, 100, 101, 'group').position, 'before');
  assert.equal(chordDropIntent(100, 100, 199, 'group').position, 'after');
});

void test('keeps lane insertion stable while the pointer crosses a gap', () => {
  const items = [
    { index: 0, left: 100, right: 150 },
    { index: 1, left: 170, right: 220 },
    { index: 2, left: 240, right: 290 },
  ];
  assert.deepEqual(chordLaneDropIntent(items, 158), { targetIndex: 1, position: 'before' });
  assert.deepEqual(chordLaneDropIntent(items, 165), { targetIndex: 1, position: 'before' });
  assert.deepEqual(chordLaneDropIntent(items, 225), { targetIndex: 2, position: 'before' });
});

void test('SONG-DND-028: uses settled shard bounds during sibling slide animations', () => {
  const items = [
    { index: 1, ...settledDragBounds({ left: 358, right: 400, top: 20, bottom: 52 }, 'matrix(1, 0, 0, 1, 46, 0)') },
    { index: 2, left: 413, right: 455 },
  ];
  assert.deepEqual(chordLaneDropIntent(items, 380), { targetIndex: 2, position: 'before' });
});

void test('SONG-DND-044: self and invalid drops preserve noncontiguous order and group indexes', () => {
  const groups = { left: [0, 2], right: [] };
  for (const [source, target] of [[0, 0], [0, 2], [9, 1], [1, 9]]) {
    assert.deepEqual(reorderChordItems(groups, 4, source!, target!), {
      order: [0, 1, 2, 3], groups,
    });
  }
});
