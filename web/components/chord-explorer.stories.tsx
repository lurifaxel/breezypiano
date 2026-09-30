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
  }>;
};

const song = (
  progression: string,
  options: SongFixture['sections'][number] = {
    id: 'verse',
    name: 'Verse',
    progression,
  },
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
    const items = lane?.querySelectorAll<HTMLElement>('[data-lane-item]');
    if (lane && items?.length) return { lane, items: [...items] };
    await new Promise((resolve) => window.setTimeout(resolve, 50));
  }
  throw new Error('Songs drag lane did not load.');
};

const replayDragPath = async (
  canvasElement: HTMLElement,
  sourceIndex: number,
  path: (items: HTMLElement[]) => Array<{ x: number; y: number }>,
) => {
  const { items } = await waitForLane(canvasElement);
  const source = items[sourceIndex];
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
  const firstGap = { x: (points[1]!.x + points[2]!.x) / 2, y: points[1]!.y };
  lane?.dispatchEvent(
    new DragEvent('dragover', {
      bubbles: true,
      cancelable: true,
      dataTransfer,
      clientX: firstGap.x,
      clientY: firstGap.y,
    }),
  );
  await new Promise((resolve) => window.setTimeout(resolve, 50));
  for (const point of path(items)) {
    const target =
      document
        .elementFromPoint(point.x, point.y)
        ?.closest<HTMLElement>('[data-lane-item]') ??
      canvasElement.querySelector<HTMLElement>('[data-chord-lane]');
    target?.dispatchEvent(
      new DragEvent('dragover', {
        bubbles: true,
        cancelable: true,
        dataTransfer,
        clientX: point.x,
        clientY: point.y,
      }),
    );
    await new Promise((resolve) => window.setTimeout(resolve, 35));
  }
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
    resetStoryData(
      song('C G Am F Dm Em F G', {
        id: 'verse',
        name: 'Verse',
        progression: 'C G Am F Dm Em F G',
        chordRowBreaks: [3, 6],
      }),
    ),
};

export const HandGroups: Story = {
  beforeEach: () =>
    resetStoryData(
      song('C G Am F Dm Em', {
        id: 'verse',
        name: 'Verse',
        progression: 'C G Am F Dm Em',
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
    resetStoryData(
      song('C G Am F Dm Em F G', {
        id: 'verse',
        name: 'Verse',
        progression: 'C G Am F Dm Em F G',
        chordRowBreaks: [3],
      }),
    ),
  play: async ({ canvasElement }) =>
    replayDragPath(canvasElement, 2, (items) => {
      const points = centers(items);
      return [points[3]!, points[4]!, points[5]!, points[5]!];
    }),
};
