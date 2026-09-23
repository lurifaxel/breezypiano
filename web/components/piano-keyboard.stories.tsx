import type { Meta, StoryObj } from '@storybook/react-vite';
import { PianoKeyboard } from './piano-keyboard';

const meta = {
  title: 'Piano/PianoKeyboard',
  component: PianoKeyboard,
  parameters: { a11y: { test: 'error' } },
  args: { activeNotes: [60, 64, 67], fitToWidth: true },
} satisfies Meta<typeof PianoKeyboard>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ActiveChord: Story = {};

export const Inactive: Story = {
  args: { activeNotes: [] },
};

export const Interactive: Story = {
  args: { activeNotes: [], interactive: true },
};

export const Hints: Story = {
  args: {
    activeNotes: [60],
    hintNotes: [64, 67],
    upcomingHintNotes: [72],
    playedNotes: [55],
    playedNotesStrong: true,
  },
};

export const PreviewNotes: Story = {
  args: { activeNotes: [60], previewNotes: [60, 64, 67], fitToWidth: true },
};
