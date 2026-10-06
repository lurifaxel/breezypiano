import type { Meta, StoryObj } from '@storybook/react-vite';
import { ChordExplorer } from './chord-explorer';

type SongFixture = {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  sections: Array<{
    id: string;
    name: string;
    progression: string;
    chordRowBreaks?: number[];
    chordGroups?: { left: number[]; right: number[] };
    repeatRegions?: Array<{ id: string; startMeasureIndex: number; endMeasureIndex: number; times: number }>;
  }>;
};

type SongSectionOptions = Pick<
  SongFixture['sections'][number],
  'chordRowBreaks' | 'chordGroups' | 'repeatRegions'
>;

const song = (
  progression: string,
  options: SongSectionOptions = {},
): SongFixture => ({
  id: 'storybook-song',
  title: 'Autumn Leaves',
  artist: 'Joseph Kosma',
  bpm: 84,
  sections: [{ id: 'verse', name: 'Verse', progression, ...options }],
});

const resetStoryData = async (fixture: SongFixture) => {
  await new Promise<void>((resolve) => {
    const request = window.indexedDB.deleteDatabase('breezypiano-browser-data');
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.localStorage.setItem('breezypiano-songs', JSON.stringify([fixture]));
  window.sessionStorage.setItem(
    'breezypiano-navigation',
    JSON.stringify({
      activeView: 'songs',
      selectedSongId: fixture.id,
      settingsReturnView: 'songs',
    }),
  );
};

const waitForLane = async (canvasElement: HTMLElement) => {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const lane = canvasElement.querySelector<HTMLElement>('[data-chord-lane]');
    const items = lane?.querySelectorAll<HTMLElement>('[data-lane-item]:not([data-lane-item] [data-lane-item])');
    if (lane && items?.length) return { lane, items: [...items] };
    await new Promise((resolve) => window.setTimeout(resolve, 50));
  }
  throw new Error('Songs drag lane did not load.');
};

const replayDragPath = async (
  canvasElement: HTMLElement,
  sourceIndex: number | string,
  path: (items: HTMLElement[]) => Array<{ x: number; y: number }>,
  directTargetSelector?: string,
  dropAtEnd = false,
) => {
  const { items } = await waitForLane(canvasElement);
  const source = typeof sourceIndex === 'number'
    ? items[sourceIndex]
    : canvasElement.querySelector<HTMLElement>(sourceIndex);
  if (!source) throw new Error(`Missing drag source ${sourceIndex}.`);
  const dataTransfer = new DataTransfer();
  const start = source.getBoundingClientRect();
  source.dispatchEvent(
    new DragEvent('dragstart', {
      bubbles: true,
      cancelable: true,
      dataTransfer,
      clientX: start.left + start.width / 2,
      clientY: start.top + start.height / 2,
    }),
  );
  await new Promise((resolve) => window.setTimeout(resolve, 50));
  const points = centers(items);
  const lane = canvasElement.querySelector<HTMLElement>('[data-chord-lane]');
  if (typeof sourceIndex === 'number') {
    const firstGap = { x: (points[1]!.x + points[2]!.x) / 2, y: points[1]!.y };
    lane?.dispatchEvent(new DragEvent('dragover', {
      bubbles: true, cancelable: true, dataTransfer,
      clientX: firstGap.x, clientY: firstGap.y,
    }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
  }
  let finalTarget: HTMLElement | null = null;
  let finalPoint: { x: number; y: number } | null = null;
  for (const point of path(items)) {
    const target = directTargetSelector
      ? canvasElement.querySelector<HTMLElement>(directTargetSelector)
      : document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>('[data-lane-item]')
        ?? canvasElement.querySelector<HTMLElement>('[data-chord-lane]');
    target?.dispatchEvent(
      new DragEvent('dragover', {
        bubbles: true,
        cancelable: true,
        dataTransfer,
        clientX: point.x,
        clientY: point.y,
      }),
    );
    finalTarget = target ?? null;
    finalPoint = point;
    await new Promise((resolve) => window.setTimeout(resolve, 35));
  }
  if (dropAtEnd && finalTarget && finalPoint) finalTarget.dispatchEvent(new DragEvent('drop', {
    bubbles: true, cancelable: true, dataTransfer,
    clientX: finalPoint.x, clientY: finalPoint.y,
  }));
};

const centers = (items: HTMLElement[]) =>
  items.map((item) => {
    const { left, right, top, bottom } = item.getBoundingClientRect();
    return { x: (left + right) / 2, y: (top + bottom) / 2 };
  });

const meta = {
  title: 'Songs/Chord shard drag and drop',
  component: ChordExplorer,
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
} satisfies Meta<typeof ChordExplorer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const DenseSingleRow: Story = {
  beforeEach: () => resetStoryData(song('C G Am F Dm Em F G')),
};

export const ExplicitRows: Story = {
  beforeEach: () =>
    resetStoryData(song('C G Am F Dm Em F G', { chordRowBreaks: [3, 6] })),
};

export const HandGroups: Story = {
  beforeEach: () =>
    resetStoryData(
      song('C G Am F Dm Em', {
        chordGroups: { left: [0, 1], right: [4, 5] },
      }),
    ),
};

export const LongLaneReversal: Story = {
  beforeEach: () => resetStoryData(song('C Dm Em F G Am Bdim C Dm Em F G')),
};

export const MidpointOscillation: Story = {
  beforeEach: () => resetStoryData(song('C G Am F Dm Em F G')),
  play: async ({ canvasElement }) =>
    replayDragPath(canvasElement, 0, (items) => {
      const points = centers(items);
      const target = items[3]!.getBoundingClientRect();
      const midpoint = target.left + target.width / 2;
      return [
        points[1]!,
        points[2]!,
        ...Array.from({ length: 24 }, (_, index) => ({
          x: midpoint + (index % 2 ? 1 : -1),
          y: points[3]!.y,
        })),
      ];
    }),
};

export const RapidCrossAndReverse: Story = {
  beforeEach: () => resetStoryData(song('C Dm Em F G Am Bdim C Dm Em F G')),
  play: async ({ canvasElement }) =>
    replayDragPath(canvasElement, 0, (items) => {
      const points = centers(items);
      return [...points.slice(1), ...points.slice(1, -1).reverse()];
    }),
};

export const PauseAcrossRowBreak: Story = {
  beforeEach: () =>
    resetStoryData(song('C G Am F Dm Em F G', { chordRowBreaks: [3] })),
  play: async ({ canvasElement }) =>
    replayDragPath(canvasElement, 2, (items) => {
      const points = centers(items);
      return [points[3]!, points[4]!, points[5]!, points[5]!];
    }),
};

export const MidDragCreateGroup: Story = {
  beforeEach: () => resetStoryData(song('C G Am F Dm Em')),
  play: async ({ canvasElement }) => {
    await replayDragPath(canvasElement, '[data-chord-index="0"]', (items) => {
      const target = items[1]!.getBoundingClientRect();
      const x = target.left + target.width / 2;
      const y = target.top + target.height / 2;
      return Array.from({ length: 20 }, (_, index) => ({ x: x + (index % 2 ? 1 : -1), y }));
    });
    const source = canvasElement.querySelector<HTMLElement>('[data-chord-index="0"]');
    const target = canvasElement.querySelector<HTMLElement>('[data-chord-index="1"]');
    if (source && getComputedStyle(source).display !== 'none') throw new Error('SONG-DND-030: the dragged shard remains visible at its source.');
    if (target?.dataset.dragPreview !== 'group') throw new Error('SONG-DND-029: midpoint jitter cancelled the group preview.');
    if (!canvasElement.querySelector('[data-testid="group-target-preview"] [data-drag-group-placeholder]')) throw new Error('SONG-DND-032: the target does not show a two-shard group preview.');
  },
};

export const MidDragCreateGroupInCompactRepeat: Story = {
  beforeEach: () => resetStoryData(song('C G Am F Dm Em', {
    repeatRegions: [{ id: 'verse-repeat', startMeasureIndex: 1, endMeasureIndex: 2, times: 2 }],
  })),
  play: async ({ canvasElement }) => {
    await replayDragPath(canvasElement, '[data-chord-index="0"]', (items) => {
      const target = items[1]!.getBoundingClientRect();
      const x = target.left + target.width / 2;
      const y = target.top + target.height / 2;
      return Array.from({ length: 20 }, (_, index) => ({ x: x + (index % 2 ? 1 : -1), y }));
    });
    const target = canvasElement.querySelector('[data-chord-index="1"]');
    if (!canvasElement.querySelector('[data-repeat-region="verse-repeat"] [data-testid="group-target-preview"] [data-drag-group-placeholder]')) {
      throw new Error('SONG-DND-034: a repeated chord target shows the finished group preview.');
    }
    if (!target?.closest('[data-repeat-region="verse-repeat"]')) throw new Error('SONG-DND-034: target remains in compact repeat.');
  },
};

export const MidDragReorderInsideGroup: Story = {
  beforeEach: () =>
    resetStoryData(song('C G Am F Dm Em', { chordGroups: { left: [1, 2], right: [] } })),
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    const source = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"] [data-chord-index="1"]');
    if (!source) throw new Error('SONG-DND-031: the dragged shard is present before reordering.');
    const sourceWidth = source.getBoundingClientRect().width;
    await replayDragPath(canvasElement, '[data-testid="left-hand-group"] [data-chord-index="1"] button', () => {
      const target = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"] [data-chord-index="2"]')!;
      const bounds = target.getBoundingClientRect();
      return Array.from({ length: 20 }, () => ({ x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 }));
    }, '[data-testid="left-hand-group"] [data-chord-index="2"]');
    const group = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"]');
    if (group?.dataset.dragPreview !== 'reorder') throw new Error('SONG-DND-031: the within-group reorder target is unstable.');
    const placeholder = group.querySelector<HTMLElement>('[data-drag-source-placeholder]');
    const sibling = group.querySelector<HTMLElement>('[data-chord-index="2"]');
    if (!placeholder || !sibling) throw new Error('SONG-DND-031: the source slot and sibling remain inside the group.');
    if (Math.abs(placeholder.getBoundingClientRect().width - sourceWidth) > 1) {
      throw new Error('SONG-DND-031: the group source slot matches the dragged shard width.');
    }
    const gap = sibling.getBoundingClientRect().left - placeholder.getBoundingClientRect().right;
    if (gap < 0 || gap > 16) throw new Error('SONG-DND-031: the source slot stays adjacent to the sibling.');
  },
};

export const MidDragMoveShardOutOfGroup: Story = {
  beforeEach: () =>
    resetStoryData(song('C G Am F Dm Em', { chordGroups: { left: [0, 1], right: [4, 5] } })),
  play: async ({ canvasElement }) => {
    const { lane } = await waitForLane(canvasElement);
    const sourceGroup = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"]');
    const initialBounds = sourceGroup?.getBoundingClientRect();
    if (!sourceGroup || !initialBounds) throw new Error('SONG-DND-038: source group is present before dragging.');
    const source = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"] [data-chord-index="0"] button');
    if (!source) throw new Error('SONG-DND-037: grouped source shard can start a drag.');
    const start = source.getBoundingClientRect();
    const dataTransfer = new DataTransfer();
    source.dispatchEvent(new DragEvent('dragstart', {
      bubbles: true,
      cancelable: true,
      dataTransfer,
      clientX: start.left + start.width / 2,
      clientY: start.top + start.height / 2,
    }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));

    const point = { x: initialBounds.right, y: initialBounds.top + initialBounds.height / 2 };
    const dragOverAtStationaryPoint = () => {
      const target = document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>('[data-lane-item]') ?? lane;
      target.dispatchEvent(new DragEvent('dragover', {
        bubbles: true,
        cancelable: true,
        dataTransfer,
        clientX: point.x,
        clientY: point.y,
      }));
    };

    dragOverAtStationaryPoint();
    await new Promise((resolve) => window.setTimeout(resolve, 35));
    if (canvasElement.querySelector('[data-testid="left-hand-group"]')) {
      throw new Error('SONG-DND-037: crossing the source-group edge starts an ungroup preview.');
    }
    for (let index = 0; index < 8; index += 1) {
      dragOverAtStationaryPoint();
      await new Promise((resolve) => window.setTimeout(resolve, 35));
      if (canvasElement.querySelector('[data-testid="left-hand-group"]')) {
        throw new Error('SONG-DND-037: stationary pointer reflow restores the source group mid-drag.');
      }
    }
    lane.dispatchEvent(new DragEvent('drop', {
      bubbles: true,
      cancelable: true,
      dataTransfer,
      clientX: point.x,
      clientY: point.y,
    }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    if (canvasElement.querySelector('[data-testid="left-hand-group"]')) {
      throw new Error('SONG-DND-041: dropping in the lane commits the ungroup operation.');
    }
    if (!canvasElement.querySelector('[data-testid="right-hand-group"]')) {
      throw new Error('SONG-GROUP-004: ungrouping preserves the other hand group.');
    }
  },
};

export const MidDragGroupedShardOntoSingleChord: Story = {
  beforeEach: () => resetStoryData(song('C G Am F', { chordGroups: { left: [0, 1], right: [] } })),
  play: async ({ canvasElement }) => {
    const target = '[data-chord-index="2"]';
    await replayDragPath(canvasElement, '[data-testid="left-hand-group"] [data-chord-index="0"] button', () => {
      const bounds = canvasElement.querySelector<HTMLElement>(target)!.getBoundingClientRect();
      const point = { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 };
      return Array.from({ length: 20 }, () => point);
    }, target, true);
    const createdGroup = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"]');
    if (!createdGroup?.querySelector('[data-chord-index="0"]') || !createdGroup.querySelector('[data-chord-index="2"]')) {
      throw new Error('SONG-GROUP-002: a grouped shard and the single target form a new group.');
    }
  },
};

export const MidDragGroupedShardDroppedBeforeGroupPreview: Story = {
  beforeEach: () => resetStoryData(song('C G Am F', { chordGroups: { left: [0, 1], right: [] } })),
  play: async ({ canvasElement }) => {
    const target = '[data-chord-index="2"]';
    await replayDragPath(canvasElement, '[data-testid="left-hand-group"] [data-chord-index="0"] button', () => {
      const bounds = canvasElement.querySelector<HTMLElement>(target)!.getBoundingClientRect();
      return [{ x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 }];
    }, target, true);
    const createdGroup = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"]');
    if (!createdGroup?.querySelector('[data-chord-index="0"]') || !createdGroup.querySelector('[data-chord-index="2"]')) {
      throw new Error('SONG-GROUP-005: dropping before the preview delay still forms the group.');
    }
  },
};

export const MidDragGroupedShardGroupPreviewCollapsesSource: Story = {
  beforeEach: () => resetStoryData(song('C G Am F', { chordGroups: { left: [0, 1], right: [] } })),
  play: async ({ canvasElement }) => {
    const target = '[data-chord-index="2"]';
    await replayDragPath(canvasElement, '[data-testid="left-hand-group"] [data-chord-index="0"] button', () => {
      const bounds = canvasElement.querySelector<HTMLElement>(target)!.getBoundingClientRect();
      const point = { x: (bounds.left + bounds.right) / 2, y: (bounds.top + bounds.bottom) / 2 };
      return Array.from({ length: 20 }, () => point);
    }, target);
    if (!canvasElement.querySelector('[data-testid="group-target-preview"]')) {
      throw new Error('SONG-DND-038: a grouped shard rests over a single-chord group preview.');
    }
    if (canvasElement.querySelector('[data-testid="left-hand-group"]')) {
      throw new Error('SONG-DND-038: the source group collapses during the group preview.');
    }
  },
};

export const MidDragUngroupShardInsideCompactRepeat: Story = {
  beforeEach: () => resetStoryData(song('C G Am F', {
    chordGroups: { left: [1, 2], right: [] },
    repeatRegions: [{ id: 'group-repeat', startMeasureIndex: 1, endMeasureIndex: 2, times: 2 }],
  })),
  play: async ({ canvasElement }) => {
    await replayDragPath(canvasElement, '[data-testid="left-hand-group"] [data-chord-index="1"] button', () => {
      const bounds = canvasElement.querySelector<HTMLElement>('[data-chord-lane]')!.getBoundingClientRect();
      return Array.from({ length: 8 }, () => ({ x: bounds.right - 2, y: bounds.top + bounds.height / 2 }));
    }, '[data-chord-lane]');
    const repeat = canvasElement.querySelector<HTMLElement>('[data-repeat-region="group-repeat"]');
    if (!repeat?.querySelector('[data-chord-index="2"]')) {
      throw new Error('SONG-DND-039: the compact repeat still contains its ungrouped surviving shard.');
    }
  },
};

export const MidDragGroupPreviewDoesNotLeakToNextChord: Story = {
  beforeEach: () => resetStoryData(song('C G Am F')),
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    const firstTarget = '[data-chord-index="1"]';
    const secondTarget = canvasElement.querySelector<HTMLElement>('[data-chord-index="2"]');
    if (!secondTarget) throw new Error('SONG-DND-040: the next chord exists before dragging.');
    const bounds = secondTarget.getBoundingClientRect();
    await replayDragPath(canvasElement, '[data-chord-index="0"]', (items) => {
      const target = items[1]!.getBoundingClientRect();
      const point = { x: (target.left + target.right) / 2, y: (target.top + target.bottom) / 2 };
      return Array.from({ length: 20 }, () => point);
    }, firstTarget);
    if (!canvasElement.querySelector('[data-testid="group-target-preview"]')) {
      throw new Error('SONG-DND-040: the first target shows its completed group preview.');
    }
    secondTarget.dispatchEvent(new DragEvent('dragover', {
      bubbles: true,
      cancelable: true,
      clientX: bounds.left + bounds.width * 0.53,
      clientY: bounds.top + bounds.height / 2,
    }));
    await new Promise((resolve) => window.setTimeout(resolve, 35));
    if (canvasElement.querySelector('[data-chord-index="2"][data-drag-preview="group"]')) {
      throw new Error('SONG-DND-040: a prior target group hover does not extend to the next chord.');
    }
    if (canvasElement.querySelector('[data-chord-index="2"][data-drag-preview="reorder"]')) return;
    throw new Error('SONG-DND-040: crossing the next chord midpoint previews reorder immediately.');
  },
};

export const MidDragUngroupNoncontiguousShard: Story = {
  beforeEach: () => resetStoryData(song('C G Am F Dm', { chordGroups: { left: [0, 3], right: [] } })),
  play: async ({ canvasElement }) => {
    await replayDragPath(canvasElement, '[data-testid="left-hand-group"] [data-chord-index="0"] button', () => {
      const target = canvasElement.querySelector<HTMLElement>('[data-chord-lane]')!.getBoundingClientRect();
      return Array.from({ length: 8 }, () => ({ x: (target.left + target.right) / 2, y: (target.top + target.bottom) / 2 }));
    }, '[data-chord-lane]');
    const lane = canvasElement.querySelector<HTMLElement>('[data-chord-lane]')!;
    const visibleIndexes = [...lane.querySelectorAll<HTMLElement>('[data-lane-item]:not([data-lane-item] [data-lane-item])')]
      .map((item) => Number(item.dataset.chordIndex));
    if (visibleIndexes.indexOf(3) < visibleIndexes.indexOf(1) || visibleIndexes.indexOf(3) < visibleIndexes.indexOf(2)) {
      throw new Error('SONG-DND-036: the remaining chord keeps its original lane position.');
    }
  },
};

export const MidDragReorderWholeGroup: Story = {
  beforeEach: () =>
    resetStoryData(song('C G Am F Dm Em', { chordGroups: { left: [0, 1], right: [] } })),
  play: async ({ canvasElement }) => {
    await replayDragPath(canvasElement, '[data-testid="left-hand-group"]', (items) => {
      const target = centers(items);
      return [...target.slice(2, 5), ...target.slice(2, 5).reverse()];
    });
    const source = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"]');
    if (source && getComputedStyle(source).display !== 'none') throw new Error('SONG-DND-033: the dragged group remains visible at its source.');
    if (!canvasElement.querySelector('[data-drag-preview="reorder"]')) throw new Error('SONG-DND-033: the destination reorder preview disappeared.');
  },
};

export const ChordDurationResize: Story = {
  beforeEach: () => resetStoryData(song('C G')),
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    const duration = canvasElement.querySelector('button[aria-label^="Duration for C,"]') as HTMLElement | null;
    if (!duration) throw new Error('PIA-28-009: the visible duration marker is an accessible resize handle.');
    if (canvasElement.querySelector('select[aria-label^="Duration for"], input[type="range"], select[aria-label^="Start position for"]')) {
      throw new Error('PIA-28-009: duration and start-position editor controls are hidden.');
    }
    const durationDragEvent = new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: new DataTransfer() });
    duration.dispatchEvent(durationDragEvent);
    if (!durationDragEvent.defaultPrevented) throw new Error('PIA-28-010: dragging the duration marker does not start chord reordering.');
    const bounds = duration.getBoundingClientRect();
    duration.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, buttons: 0, clientX: bounds.right + 22 }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    if (Number(duration.dataset.durationUnits) !== 4 || canvasElement.querySelector('output[aria-live="polite"]')) {
      throw new Error('PIA-28-010: hovering without a pressed pointer does not edit duration.');
    }
    duration.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, buttons: 1, clientX: bounds.right - 2 }));
    if (canvasElement.querySelector('output[aria-live="polite"]')) {
      throw new Error('PIA-28-010: no bar-and-beat feedback appears before the duration moves.');
    }
    duration.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, buttons: 1, clientX: bounds.right + 22 }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    if (canvasElement.querySelector('output[aria-live="polite"]')?.textContent !== '2:2') {
      throw new Error('PIA-28-005: drag feedback shows the exact bar and beat position.');
    }
    duration.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 100));
    if (Number(duration.dataset.durationUnits) !== 6) {
      throw new Error('PIA-28-002/006: dragging right commits a longer duration.');
    }
    const chordOrderAfterResize = [...canvasElement.querySelectorAll('[data-chord-lane] button:not([aria-label])')]
      .map((button) => button.textContent)
      .join(',');
    if (chordOrderAfterResize !== 'C,G') throw new Error('PIA-28-010: resizing duration leaves chord order unchanged.');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 100));
    if (Number(duration.dataset.durationUnits) !== 4) {
      throw new Error('PIA-28-006: one undo restores the duration from before the drag.');
    }
    duration.focus();
    duration.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 100));
    if (Number(duration.dataset.durationUnits) !== 5) throw new Error('PIA-28-009: keyboard arrows adjust duration by one unit.');
    const chordButton = canvasElement.querySelector('[data-chord-index="1"] button:not([aria-label])');
    chordButton?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    const nameInput = canvasElement.querySelector('[aria-label="Edit chord G"]') as HTMLInputElement | null;
    if (!nameInput) throw new Error('SONG-CHORD-EDIT-001: double-click opens inline chord-name editing.');
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set?.call(nameInput, 'am');
    nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    nameInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await new Promise((resolve) => window.setTimeout(resolve, 100));
    if (canvasElement.querySelector('[data-chord-index="1"] button:not([aria-label])')?.textContent !== 'Am') {
      throw new Error('SONG-CHORD-EDIT-001: edited chord names are saved and normalized.');
    }
  },
};

export const MidEditChordDuration: Story = {
  beforeEach: () => resetStoryData(song('C G')),
  play: async ({ canvasElement }) => {
    await waitForLane(canvasElement);
    const drag = canvasElement.querySelector('button[aria-label^="Duration for C,"]') as HTMLElement | null;
    if (!drag) throw new Error('PIA-28-001: the duration marker provides the resize handle.');
    const bounds = drag.getBoundingClientRect();
    drag.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, buttons: 1, clientX: bounds.right - 2 }));
    drag.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, buttons: 1, clientX: bounds.right + 22 }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    if (canvasElement.querySelector('output[aria-live="polite"]')?.textContent !== '2:2') {
      throw new Error('PIA-28-005: mid-edit state displays the current bar and beat.');
    }
  },
};
