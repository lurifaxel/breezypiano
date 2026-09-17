import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';

import { SongDisplayModes } from './song-display-modes';

const meta = {
  title: 'Songs/SongDisplayModes',
  component: SongDisplayModes,
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
  decorators: [(Story) => <div className="min-h-screen w-full bg-[#09090b] p-5 sm:p-10"><Story /></div>],
  args: { onModeChange: fn(), playedNotes: [64] },
} satisfies Meta<typeof SongDisplayModes>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ChordsDefault: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('button', { name: 'Chords' })).toHaveAttribute('aria-pressed', 'true');
    await expect(canvas.getByLabelText('Global piano keyboard preview')).toBeInTheDocument();
  },
};

export const ThreeViewToggle: Story = {
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Falling notes' }));
    await expect(canvas.getByRole('button', { name: 'Falling notes' })).toHaveAttribute('aria-pressed', 'true');
    await expect(canvas.getByLabelText('Left hand lane')).toBeInTheDocument();
    await expect(canvas.getByLabelText('Right hand lane')).toBeInTheDocument();
    await expect(canvas.getByLabelText('E4 falling note')).toHaveClass('bg-white');
    await expect(canvas.getByLabelText('E4 falling note')).toHaveClass('rounded-xl');
    await expect(canvas.getByLabelText('E4 falling note')).toHaveAttribute('style', expect.stringContaining('width: 1.28846%'));
    await expect(canvas.getByLabelText('C#4 falling note')).toHaveAttribute('style', expect.stringContaining('width: 1.26923%'));
    await expect(args.onModeChange).toHaveBeenCalledWith('falling-notes');
  },
};

export const ClassicNotes: Story = {
  args: { activeMode: 'notes' },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText('Classic notes preview')).toBeInTheDocument();
    await expect(canvas.getByText('Right hand')).toBeInTheDocument();
    await expect(canvas.getByText('Left hand')).toBeInTheDocument();
  },
};

export const FallingNotesIdle: Story = {
  args: { activeMode: 'falling-notes', playedNotes: [] },
};

export const FallingNotesApproaching: Story = {
  args: { activeMode: 'falling-notes', fallingNotesState: 'approaching', playedNotes: [] },
};

export const FallingNotesHitting: Story = {
  args: { activeMode: 'falling-notes', fallingNotesState: 'hitting', playedNotes: [60, 67] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText('C4 falling note')).toHaveClass('bg-white');
    await expect(canvas.getByLabelText('G4 falling note')).toHaveClass('bg-white');
    await expect(canvas.getByLabelText('C4 falling note')).toHaveAttribute('style', expect.stringContaining('height: 28%'));
    await expect(canvas.getByLabelText('G4 falling note')).toHaveAttribute('style', expect.stringContaining('height: 26%'));
  },
};
