export type ChordHand = 'left' | 'right';

export type ChordHandGroups = {
  left: number[];
  right: number[];
};

export const emptyChordHandGroups = (): ChordHandGroups => ({ left: [], right: [] });

export const assignChordHand = (
  groups: ChordHandGroups,
  chordIndex: number,
  hand: ChordHand | null,
): ChordHandGroups => ({
  left: hand === 'left'
    ? [...groups.left.filter((index) => index !== chordIndex), chordIndex]
    : groups.left.filter((index) => index !== chordIndex),
  right: hand === 'right'
    ? [...groups.right.filter((index) => index !== chordIndex), chordIndex]
    : groups.right.filter((index) => index !== chordIndex),
});

export const chordIndexesForHand = (
  groups: ChordHandGroups,
  hand: ChordHand,
  chordCount: number,
) => (groups[hand] ?? []).filter((index) => index >= 0 && index < chordCount);

export const moveChordToHand = (
  groups: ChordHandGroups,
  chordIndex: number,
  targetHand: ChordHand,
  targetPosition = (groups[targetHand] ?? []).length,
): ChordHandGroups => {
  const withoutChord = {
    left: groups.left.filter((index) => index !== chordIndex),
    right: groups.right.filter((index) => index !== chordIndex),
  };
  const target = [...withoutChord[targetHand]];
  target.splice(Math.max(0, Math.min(targetPosition, target.length)), 0, chordIndex);
  return { ...withoutChord, [targetHand]: target };
};

export const reorderChordInHand = (
  groups: ChordHandGroups,
  hand: ChordHand,
  fromPosition: number,
  toPosition: number,
): ChordHandGroups => {
  const next = [...groups[hand]];
  const [moved] = next.splice(fromPosition, 1);
  if (moved === undefined) return groups;
  next.splice(Math.max(0, Math.min(toPosition, next.length)), 0, moved);
  return { ...groups, [hand]: next };
};

export const groupChordPair = (
  groups: ChordHandGroups,
  firstIndex: number,
  secondIndex: number,
): ChordHandGroups => {
  const hand: ChordHand = groups.left.length === 0 ? 'left' : groups.right.length === 0 ? 'right' : 'left';
  const pair = [firstIndex, secondIndex].sort((a, b) => a - b);
  return {
    ...groups,
    [hand]: [...groups[hand].filter((index) => index !== firstIndex && index !== secondIndex), ...pair],
  };
};

export const removeChordFromGroups = (groups: ChordHandGroups, chordIndex: number): ChordHandGroups => ({
  left: groups.left.filter((index) => index !== chordIndex),
  right: groups.right.filter((index) => index !== chordIndex),
});

export const swapChordGroups = (groups: ChordHandGroups): ChordHandGroups => ({
  left: [...groups.right],
  right: [...groups.left],
});

export const reorderChordItems = (groups: ChordHandGroups, chordCount: number, sourceIndex: number, targetIndex: number) => {
  const left = groups.left.filter((index) => index >= 0 && index < chordCount);
  const right = groups.right.filter((index) => index >= 0 && index < chordCount);
  const grouped = new Map<number, number[]>();
  for (const indexes of [left, right]) if (indexes.length >= 2) for (const index of indexes) grouped.set(index, indexes);
  const items: number[][] = [];
  const seen = new Set<number>();
  for (let index = 0; index < chordCount; index += 1) {
    if (seen.has(index)) continue;
    const item = grouped.get(index) ?? [index];
    items.push([...item].sort((a, b) => a - b));
    item.forEach((member) => seen.add(member));
  }
  const sourceItem = items.findIndex((item) => item.includes(sourceIndex));
  const targetItem = items.findIndex((item) => item.includes(targetIndex));
  if (sourceItem < 0 || targetItem < 0 || sourceItem === targetItem) return { order: items.flat(), groups };
  const [moved] = items.splice(sourceItem, 1);
  // Insert after the dropped item when dragging a block from before it;
  // otherwise insert before it. This keeps a drop on an item intuitive.
  items.splice(targetItem, 0, moved!);
  const order = items.flat();
  const remap = new Map(order.map((oldIndex, newIndex) => [oldIndex, newIndex]));
  return {
    order,
    groups: {
      left: left.length >= 2 ? left.map((index) => remap.get(index)!) : [],
      right: right.length >= 2 ? right.map((index) => remap.get(index)!) : [],
    },
  };
};
