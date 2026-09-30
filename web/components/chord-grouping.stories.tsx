import type { Meta, StoryObj } from '@storybook/react-vite';
import { ChordExplorer } from './chord-explorer';

const fixture = {
  id: 'storybook-grouping-song',
  title: 'Autumn Leaves',
  artist: 'Joseph Kosma',
  bpm: 84,
  sections: [{
    id: 'verse',
    name: 'Verse',
    progression: 'C G Am F',
    chordGroups: { left: [0, 1], right: [] },
  }],
};

const meta = {
  title: 'Songs/Chord grouping',
  component: ChordExplorer,
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
} satisfies Meta<typeof ChordExplorer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const MoveGroupedShardOntoSingleChord: Story = {
  beforeEach: async () => {
    await new Promise<void>((resolve) => {
      const request = window.indexedDB.deleteDatabase('breezypiano-browser-data');
      request.onsuccess = request.onerror = request.onblocked = () => resolve();
    });
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.localStorage.setItem('breezypiano-songs', JSON.stringify([fixture]));
    window.sessionStorage.setItem('breezypiano-navigation', JSON.stringify({
      activeView: 'songs',
      selectedSongId: fixture.id,
      settingsReturnView: 'songs',
    }));
  },
  play: async () => {
    const storyRoot = document;
    let source: HTMLElement | null = null;
    let target: HTMLElement | null = null;
    for (let attempt = 0; attempt < 120 && (!source || !target); attempt += 1) {
      source = storyRoot.querySelector<HTMLElement>('[data-testid="left-hand-group"] [data-chord-index="0"]');
      target = storyRoot.querySelector<HTMLElement>('[data-chord-index="2"]');
      if (!source || !target) await new Promise((resolve) => window.setTimeout(resolve, 50));
    }
    if (!source || !target) throw new Error('SONG-GROUP-002: chord group story did not load.');

    const sourceBounds = source.getBoundingClientRect();
    const targetBounds = target.getBoundingClientRect();
    const clientX = (targetBounds.left + targetBounds.right) / 2;
    const clientY = (targetBounds.top + targetBounds.bottom) / 2;
    const dataTransfer = new DataTransfer();
    source.dispatchEvent(new DragEvent('dragstart', {
      bubbles: true,
      cancelable: true,
      dataTransfer,
      clientX: (sourceBounds.left + sourceBounds.right) / 2,
      clientY: (sourceBounds.top + sourceBounds.bottom) / 2,
    }));
    await new Promise((resolve) => window.setTimeout(resolve, 50));
    target = storyRoot.querySelector<HTMLElement>('[data-chord-index="2"]');
    target?.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer, clientX, clientY }));
    for (let attempt = 0; attempt < 20 && target?.dataset.dragPreview !== 'group'; attempt += 1) {
      target = storyRoot.querySelector<HTMLElement>('[data-chord-index="2"]');
      if (!target) break;
      await new Promise((resolve) => window.setTimeout(resolve, 50));
    }
    if (!target || target.dataset.dragPreview !== 'group') throw new Error('SONG-GROUP-002: dropping a grouped chord does not preview a new pair.');
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer, clientX, clientY }));

    let createdGroup: HTMLElement | null = null;
    for (let attempt = 0; attempt < 40; attempt += 1) {
      createdGroup = storyRoot.querySelector<HTMLElement>('[data-testid="right-hand-group"]');
      if (createdGroup?.querySelector('[data-chord-index="0"]') && createdGroup.querySelector('[data-chord-index="2"]')) break;
      await new Promise((resolve) => window.setTimeout(resolve, 50));
    }
    if (!createdGroup?.querySelector('[data-chord-index="0"]') || !createdGroup.querySelector('[data-chord-index="2"]')) throw new Error('SONG-GROUP-002: the dropped and target chords do not form a new group.');
  },
};
