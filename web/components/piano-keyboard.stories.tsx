import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { PianoKeyboard } from './piano-keyboard';

const meta = {
  title: 'Piano/PianoKeyboard',
  component: PianoKeyboard,
  parameters: { a11y: { test: 'error' } },
  args: { activeNotes: [60, 64, 67], fitToWidth: true },
} satisfies Meta<typeof PianoKeyboard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ActiveChord: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText('Piano keyboard')).toBeInTheDocument();
    await expect(canvas.getByText('C4')).toBeInTheDocument();
  },
};

export const Inactive: Story = {
  args: { activeNotes: [] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText('Piano keyboard')).toBeInTheDocument();
  },
};

export const Interactive: Story = {
  args: { activeNotes: [], interactive: true, onToggleNote: fn() },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'C4' }));
    await expect(args.onToggleNote).toHaveBeenCalledWith(60);
  },
};

export const Hints: Story = {
  args: {
    activeNotes: [60],
    hintNotes: [64, 67],
    upcomingHintNotes: [72],
    playedNotes: [55],
    playedNotesStrong: true,
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText('Piano keyboard')).toBeInTheDocument();
  },
};

export const PreviewNotes: Story = {
  args: { activeNotes: [60], previewNotes: [60, 64, 67], fitToWidth: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByLabelText('Piano keyboard')).toBeInTheDocument();
    await expect(canvas.getByLabelText('Piano keyboard').querySelectorAll('[data-midi="60"][data-active="true"]').length).toBe(1);
  },
};
