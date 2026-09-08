export type ChordHand = 'left' | 'right';
export type ChordDropPreview = 'group' | 'reorder' | 'move' | 'ungroup' | null;
export type ChordDropPosition = 'before' | 'after' | 'over';

export const chordDropIntent = (
  left: number,
  width: number,
  clientX: number,
  baseKind: ChordDropPreview,
  sourceBeforeTarget: boolean | null = null,
) => {
  const safeWidth = Math.max(width, 1);
  const relativeX = Math.max(0, Math.min(safeWidth, clientX - left));
  const nearCenter = sourceBeforeTarget === true
    ? relativeX >= safeWidth * 0.425 && relativeX <= safeWidth * 0.5
    : relativeX >= safeWidth * 0.425 && relativeX <= safeWidth * 0.575;
  const kind = baseKind === 'group' && !nearCenter ? 'reorder' : baseKind;
  const position: ChordDropPosition = kind === 'group' || kind === 'move' || kind === 'ungroup'
    ? 'over'
    : relativeX < safeWidth / 2
      ? 'before'
      : 'after';
  return { kind, position };
};

export const chordLaneDropIntent = (
  items: Array<{ index: number; left: number; right: number }>,
  clientX: number,
) => {
  const orderedItems = items
    .filter((item) => Number.isFinite(item.index) && item.right >= item.left)
    .sort((a, b) => a.left - b.left);
  if (!orderedItems.length) return null;
  const target = orderedItems.find((item) => clientX < (item.left + item.right) / 2) ?? orderedItems.at(-1)!;
  return {
    targetIndex: target.index,
    position: clientX < (target.left + target.right) / 2 ? 'before' as const : 'after' as const,
  };
};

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

export const reorderChordItems = (
  groups: ChordHandGroups,
  chordCount: number,
  sourceIndex: number,
  targetIndex: number,
  position: 'before' | 'after' | 'auto' = 'auto',
) => {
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
  const targetPosition = items.findIndex((item) => item.includes(targetIndex));
  const insertionPosition = position === 'auto'
    ? targetItem
    : targetPosition + (position === 'after' ? 1 : 0);
  items.splice(Math.max(0, insertionPosition), 0, moved!);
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

/** Describe the same operation that the song view performs on drop. */
export const chordDropPreview = (
  groups: ChordHandGroups,
  chordCount: number,
  sourceIndex: number | null,
  sourceHand: ChordHand | null,
  targetIndex: number,
  targetHand: ChordHand | null = null,
): ChordDropPreview => {
  const valid = (index: number) => Number.isInteger(index) && index >= 0 && index < chordCount;
  if (!valid(targetIndex)) return null;
  if (sourceHand) {
    const members = chordIndexesForHand(groups, sourceHand, chordCount);
    return members.length >= 2 && !members.includes(targetIndex) ? 'reorder' : null;
  }
  if (sourceIndex === null || !valid(sourceIndex) || sourceIndex === targetIndex) return null;
  const sourceGroup = (['left', 'right'] as const).find((hand) => {
    const members = chordIndexesForHand(groups, hand, chordCount);
    return members.length >= 2 && members.includes(sourceIndex);
  });
  if (targetHand) return sourceGroup === targetHand ? 'reorder' : 'move';
  return sourceGroup ? 'ungroup' : 'group';
};
