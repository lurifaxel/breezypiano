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
    const source = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"] [data-chord-index="0"] button');
    if (!source) throw new Error('SONG-DND-037: grouped source shard is present before dragging.');
    const dataTransfer = new DataTransfer();
    const start = source.getBoundingClientRect();
    source.dispatchEvent(new DragEvent('dragstart', {
      bubbles: true,
      cancelable: true,
      dataTransfer,
      clientX: start.left + start.width / 2,
      clientY: start.top + start.height / 2,
    }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));

    const sourceGroup = canvasElement.querySelector<HTMLElement>('[data-testid="left-hand-group"]');
    const row = sourceGroup?.closest<HTMLElement>('[data-chord-row]');
    if (!row) throw new Error('SONG-DND-037: source row is present during the drag.');
    const rowBounds = row.getBoundingClientRect();
    const point = { x: rowBounds.right - 2, y: rowBounds.top + rowBounds.height / 2 };
    let survivorLeft: number | null = null;
    for (let index = 0; index < 12; index += 1) {
      const target = document.elementFromPoint(point.x, point.y)?.closest<HTMLElement>('[data-lane-item]') ?? lane;
      target.dispatchEvent(new DragEvent('dragover', {
        bubbles: true,
        cancelable: true,
        dataTransfer,
        clientX: point.x,
        clientY: point.y,
      }));
      await new Promise((resolve) => window.setTimeout(resolve, 35));
      const currentGroup = canvasElement.querySelector('[data-testid="left-hand-group"]');
      if (currentGroup) throw new Error('SONG-DND-037: source group reappears during a stationary ungroup preview.');
      const survivor = canvasElement.querySelector<HTMLElement>('[data-chord-index="1"]');
      if (!survivor || lane.dataset.dragPreview !== 'ungroup') {
        throw new Error('SONG-DND-037: the remaining shard stays visible in a stable ungroup preview.');
      }
      const left = survivor.getBoundingClientRect().left;
      if (survivorLeft !== null && Math.abs(left - survivorLeft) > 1) {
        throw new Error('SONG-DND-037: the remaining shard does not jitter under a stationary pointer.');
      }
      survivorLeft = left;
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
    const createdGroup = canvasElement.querySelector<HTMLElement>('[data-testid="right-hand-group"]');
    if (!createdGroup?.querySelector('[data-chord-index="0"]') || !createdGroup.querySelector('[data-chord-index="2"]')) {
      throw new Error('SONG-GROUP-002: a grouped shard and the single target form a new group.');
    }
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
