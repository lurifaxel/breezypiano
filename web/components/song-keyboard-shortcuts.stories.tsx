import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor } from 'storybook/test';
import { ChordExplorer } from './chord-explorer';

const meta = {
  title: 'Songs/Keyboard shortcuts',
  component: ChordExplorer,
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
} satisfies Meta<typeof ChordExplorer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const SplitChordLine: Story = {
  beforeEach: async () => {
    await new Promise<void>((resolve) => {
      const request = window.indexedDB.deleteDatabase('breezypiano-browser-data');
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    });
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.localStorage.setItem('breezypiano-songs', JSON.stringify([{
      id: 'storybook-song', title: 'Autumn Leaves', artist: 'Joseph Kosma', bpm: 84,
      sections: [{ id: 'verse', name: 'Verse', progression: 'C G Am F' }],
    }]));
    window.sessionStorage.setItem('breezypiano-navigation', JSON.stringify({
      activeView: 'songs', selectedSongId: 'storybook-song', settingsReturnView: 'songs',
    }));
  },
  play: async ({ canvasElement }) => {
    const selected = await waitFor(() => {
      const shard = canvasElement.querySelector<HTMLButtonElement>('[data-section-id="verse"] [data-chord-index="1"] [data-chord-shard]');
      if (!shard) throw new Error('SONG-CHORD-ROW-013: chord shard did not load.');
      return shard;
    });
    const previous = canvasElement.querySelector<HTMLButtonElement>('[data-section-id="verse"] [data-chord-index="0"] [data-chord-shard]');
    if (!previous) throw new Error('SONG-CHORD-ROW-013: previous chord shard did not load.');
    await userEvent.click(previous);
    selected.focus();
    await userEvent.keyboard('{Meta>}{Enter}{/Meta}');
    const next = canvasElement.querySelector('[data-section-id="verse"] [data-chord-index="2"]');
    await expect(selected.closest('[data-chord-row]'), 'SONG-CHORD-ROW-013: Command-Enter starts a new line after the selected shard').not.toBe(next?.closest('[data-chord-row]'));
  },
};
