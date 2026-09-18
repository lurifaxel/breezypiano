import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { SongStaffNotation } from './song-note-timeline';

const song = {
  bpm: 84,
  sections: [{
    id: 'storybook-section',
    name: 'Verse',
    progression: '',
    noteEvents: [
      { id: 'right-1', pitch: 72, start: 0, duration: 1, hand: 'right' as const, velocity: 0.35 },
      { id: 'left-1', pitch: 48, start: 0, duration: 2, hand: 'left' as const },
      { id: 'right-2', pitch: 76, start: 1, duration: 0.5, hand: 'right' as const },
      { id: 'right-3', pitch: 79, start: 1.5, duration: 0.5, hand: 'right' as const },
      { id: 'left-2', pitch: 52, start: 2, duration: 1, hand: 'left' as const },
      { id: 'right-4', pitch: 74, start: 2, duration: 2, hand: 'right' as const },
      { id: 'left-3', pitch: 55, start: 3, duration: 1, hand: 'left' as const },
      { id: 'right-5', pitch: 72, start: 4, duration: 0.5, hand: 'right' as const },
      { id: 'right-6', pitch: 74, start: 4.5, duration: 0.5, hand: 'right' as const },
      { id: 'right-7', pitch: 76, start: 5, duration: 1, hand: 'right' as const },
      { id: 'left-4', pitch: 48, start: 4, duration: 2, hand: 'left' as const },
      { id: 'right-dotted', pitch: 81, start: 6, duration: 1.5, hand: 'right' as const },
      { id: 'right-triplet-1', pitch: 76, start: 7.5, duration: 0.25, hand: 'right' as const },
      { id: 'right-triplet-2', pitch: 77, start: 7.75, duration: 0.25, hand: 'right' as const },
      { id: 'right-triplet-3', pitch: 79, start: 8, duration: 0.25, hand: 'right' as const },
      { id: 'left-5', pitch: 52, start: 8, duration: 2, hand: 'left' as const },
      { id: 'right-whole', pitch: 69, start: 8, duration: 4, hand: 'right' as const },
      { id: 'right-ledger', pitch: 84, start: 9, duration: 1, hand: 'right' as const },
    ],
  }],
};

const meta = {
  title: 'Songs/SongStaffNotation',
  component: SongStaffNotation,
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
  args: { song, section: song.sections[0] },
} satisfies Meta<typeof SongStaffNotation>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ClassicalDark: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('song-staff-notation')).toBeInTheDocument();
    await expect(canvas.getByTestId('staff-notation-system')).toBeInTheDocument();
    await expect(canvasElement.querySelector('[data-notation-renderer="vexflow"]')).toBeInTheDocument();
    await expect(canvasElement.querySelector('[data-testid="grand-staff-brace"]')).toBeInTheDocument();
    await expect(canvasElement.querySelector('[data-grand-staff-barline="true"]')).toBeInTheDocument();
    await expect(canvasElement.querySelector('[data-note-pitch="C5"]')).toBeInTheDocument();
    await expect(canvasElement.querySelector('[data-note-pitch="C3"]')).toHaveAttribute('data-note-hand', 'left');
    await expect(canvasElement.querySelector('[data-notation-beam="true"]')).toHaveAttribute('data-beam-attached', 'true');
    await expect(canvasElement.querySelector('[data-note-pitch="D5"] [data-note-stem="true"]')).toBeInTheDocument();
    await expect(canvasElement.querySelector('[data-note-pitch="A4"] [data-note-stem="true"]')).toBeNull();
    await expect(canvasElement.querySelector('[data-notation-rest="true"]')).toBeInTheDocument();
    await expect(canvasElement.querySelector('[data-note-dotted="true"]')).toBeInTheDocument();
    await expect(canvasElement.querySelector('[data-notation-tuplet="3"]')).toBeInTheDocument();
    await expect(canvasElement.querySelector('[data-notation-slur="true"]')).toBeInTheDocument();
    await expect(canvasElement.querySelector('[data-notation-ledger="true"]')).toBeInTheDocument();
    await expect(canvasElement.querySelector('[data-notation-dynamic="true"]')).toHaveTextContent('p');
  },
};

export const Highlighted: Story = {
  args: { playedNotes: [72, 48] },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-note-pitch="C5"]')).toHaveAttribute('data-note-active', 'true');
    await expect(canvasElement.querySelector('[data-note-pitch="C3"]')).toHaveAttribute('data-note-active', 'true');
    await expect(canvasElement.querySelector('[data-testid="notation-playhead"]')).toBeInTheDocument();
  },
};

export const RepeatBarlines: Story = {
  args: {
    song: { ...song, sections: [{ ...song.sections[0], repeatRegions: [{ id: 'repeat-verse', startMeasureIndex: 0, endMeasureIndex: 1, times: 4 }] }] },
    section: { ...song.sections[0], repeatRegions: [{ id: 'repeat-verse', startMeasureIndex: 0, endMeasureIndex: 1, times: 4 }] },
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-notation-repeat="true"]')).toHaveAttribute('data-repeat-count', '4');
  },
};
