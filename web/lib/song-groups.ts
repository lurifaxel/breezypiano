export type ChordHand = 'left' | 'right';
export type ChordDropPreview = 'group' | 'reorder' | 'move' | 'ungroup' | null;
export type ChordDropPosition = 'before' | 'after' | 'over';

export const chordDropIntent = (
  left: number,
  width: number,
  clientX: number,
  baseKind: ChordDropPreview,
  sourceBeforeTarget: boolean | null = null,
  groupHoverActive = false,
) => {
  const safeWidth = Math.max(width, 1);
  const relativeX = Math.max(0, Math.min(safeWidth, clientX - left));
  const nearCenter = relativeX >= safeWidth * 0.425
    && relativeX <= safeWidth * (sourceBeforeTarget && !groupHoverActive ? 0.5 : 0.575);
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

export const settledDragBounds = (
  bounds: { left: number; right: number; top: number; bottom: number },
  transform: string,
) => {
  const match = transform.match(/^matrix(3d)?\((.+)\)$/);
  if (!match) return bounds;
  const values = match[2]!.split(',').map(Number);
  const x = match[1] ? values[12] : values[4];
  const y = match[1] ? values[13] : values[5];
  if (!Number.isFinite(x) || !Number.isFinite(y)) return bounds;
  return { ...bounds, left: bounds.left - x!, right: bounds.right - x!, top: bounds.top - y!, bottom: bounds.bottom - y! };
};

export type ChordHandGroups = {
  left: number[];
  right: number[];
};

export const emptyChordHandGroups = (): ChordHandGroups => ({ left: [], right: [] });

export const normalizeChordHandGroups = (
  groups: ChordHandGroups,
  chordCount = Number.POSITIVE_INFINITY,
): ChordHandGroups => {
  const used = new Set<number>();
  const normalizeHand = (hand: ChordHand) => (groups[hand] ?? [])
    .filter((index) => Number.isInteger(index) && index >= 0 && index < chordCount && !used.has(index))
    .filter((index) => {
      if (used.has(index)) return false;
      used.add(index);
      return true;
    })
    .slice(0, 2);
  return { left: normalizeHand('left'), right: normalizeHand('right') };
};

export const assignChordHand = (
  groups: ChordHandGroups,
  chordIndex: number,
  hand: ChordHand | null,
): ChordHandGroups => {
  const normalized = normalizeChordHandGroups(groups);
  return {
    left: hand === 'left' ? [...normalized.left.filter((index) => index !== chordIndex), chordIndex].slice(-2) : normalized.left.filter((index) => index !== chordIndex),
    right: hand === 'right' ? [...normalized.right.filter((index) => index !== chordIndex), chordIndex].slice(-2) : normalized.right.filter((index) => index !== chordIndex),
  };
};

export const chordIndexesForHand = (
  groups: ChordHandGroups,
  hand: ChordHand,
  chordCount: number,
) => normalizeChordHandGroups(groups, chordCount)[hand];

export const moveChordToHand = (
  groups: ChordHandGroups,
  chordIndex: number,
  targetHand: ChordHand,
  targetPosition = (groups[targetHand] ?? []).length,
): ChordHandGroups => {
  const normalized = normalizeChordHandGroups(groups);
  const withoutChord = {
    left: normalized.left.filter((index) => index !== chordIndex),
    right: normalized.right.filter((index) => index !== chordIndex),
  };
  const target = [...withoutChord[targetHand]];
  target.splice(Math.max(0, Math.min(targetPosition, target.length)), 0, chordIndex);
  target.splice(2);
  return { ...withoutChord, [targetHand]: target };
};

export const reorderChordInHand = (
  groups: ChordHandGroups,
  hand: ChordHand,
  fromPosition: number,
  toPosition: number,
  position: 'before' | 'after' | 'auto' = 'auto',
): ChordHandGroups => {
  const next = [...normalizeChordHandGroups(groups)[hand]];
  const [moved] = next.splice(fromPosition, 1);
  if (moved === undefined) return groups;
  const insertionPosition = position === 'auto' ? toPosition
    : toPosition - (fromPosition < toPosition ? 1 : 0) + (position === 'after' ? 1 : 0);
  next.splice(Math.max(0, Math.min(insertionPosition, next.length)), 0, moved);
  return { ...groups, [hand]: next };
};

export const groupChordPair = (
  groups: ChordHandGroups,
  firstIndex: number,
  secondIndex: number,
  preferredHand?: ChordHand,
): ChordHandGroups => {
  const normalized = normalizeChordHandGroups(groups);
  const pair = [firstIndex, secondIndex].sort((a, b) => a - b);
  if (preferredHand) {
    return {
      left: preferredHand === 'left' ? pair : normalized.left.filter((index) => !pair.includes(index)),
      right: preferredHand === 'right' ? pair : normalized.right.filter((index) => !pair.includes(index)),
    };
  }
  const hand: ChordHand = normalized.left.length === 0 ? 'left' : normalized.right.length === 0 ? 'right' : 'left';
  return {
    left: normalized.left.filter((index) => !pair.includes(index) && index !== (hand === 'left' ? normalized.left[0] : -1)),
    right: normalized.right.filter((index) => !pair.includes(index) && index !== (hand === 'right' ? normalized.right[0] : -1)),
    [hand]: pair,
  };
};

export const removeChordFromGroups = (groups: ChordHandGroups, chordIndex: number): ChordHandGroups => ({
  left: groups.left.filter((index) => index !== chordIndex),
  right: groups.right.filter((index) => index !== chordIndex),
});

export const swapChordGroups = (groups: ChordHandGroups): ChordHandGroups => ({
  left: [...normalizeChordHandGroups(groups).right],
  right: [...normalizeChordHandGroups(groups).left],
});

export const reorderChordItems = (
  groups: ChordHandGroups,
  chordCount: number,
  sourceIndex: number,
  targetIndex: number,
  position: 'before' | 'after' | 'auto' = 'auto',
) => {
  const normalized = normalizeChordHandGroups(groups, chordCount);
  const left = normalized.left;
  const right = normalized.right;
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
  if (sourceItem < 0 || targetItem < 0 || sourceItem === targetItem) return { order: Array.from({ length: chordCount }, (_, index) => index), groups };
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

export type ChordTimingSpan = { startTick: number; durationTicks: number; noteIds?: string[] };

export const reorderChordTimings = (
  order: number[],
  timings: Array<ChordTimingSpan | undefined>,
  defaultDurationTicks: number,
): ChordTimingSpan[] => {
  let cursor = 0;
  return order.map((index) => {
    const timing = timings[index] ?? { startTick: index * defaultDurationTicks, durationTicks: defaultDurationTicks };
    const reordered = { ...timing, startTick: cursor };
    cursor += timing.durationTicks;
    return reordered;
  });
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
  return 'group';
};
