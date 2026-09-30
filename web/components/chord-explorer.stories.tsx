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
