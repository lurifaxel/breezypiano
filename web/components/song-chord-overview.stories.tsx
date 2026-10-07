import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import { buildSongChordOverview } from '@/lib/song-chord-overview';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { SongChordOverview } from './song-chord-overview';

const overview = buildSongChordOverview(['Am', 'C', 'G', 'D/F#'], 'C');

function SongOverviewStory({ showNoteNames = false }: { showNoteNames?: boolean }) {
  const [songKey, setSongKey] = useState('C');
  return <main className="min-h-96 w-full max-w-4xl rounded-2xl bg-background p-5 text-foreground sm:p-8">
    <Card className="border-white/8 bg-card/80 shadow-xl backdrop-blur">
      <CardHeader className="pb-3"><CardTitle>Autumn Leaves</CardTitle><p className="text-xs text-muted-foreground">By Cannonball Adderley</p></CardHeader>
      <CardContent className="space-y-3 pt-0">
        <SongChordOverview songKey={songKey} chords={overview.chords} range={overview} showNoteNames={showNoteNames} onSongKeyChange={setSongKey} />
        <div className="rounded-lg border border-white/8 bg-black/10 p-4 text-sm text-muted-foreground">Verse · Am · D7 · G · C</div>
      </CardContent>
    </Card>
  </main>;
}

const meta = {
  title: 'Songs/Chord Overview',
  component: SongOverviewStory,
  parameters: { a11y: { test: 'error' } },
} satisfies Meta<typeof SongOverviewStory>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Expanded: Story = {
  args: {},
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByRole('heading', { name: 'Chords in this song' })).toBeVisible();
    await expect(canvas.getAllByTestId('song-chord-overview-row')).toHaveLength(4);
    await expect(canvas.getAllByTestId('song-key-marker')).toHaveLength(1);
    const miniKeyboards = canvas.getAllByTestId('song-chord-mini-keyboard');
    await expect(miniKeyboards.every((keyboard) => Number.parseFloat((keyboard as HTMLElement).style.width) < 100)).toBe(true);
    await expect(new Set(miniKeyboards.map((keyboard) => (keyboard as HTMLElement).style.left)).size).toBeGreaterThan(1);
    await expect(new Set(miniKeyboards.map((keyboard) => (keyboard as HTMLElement).dataset.songKeyAnchor)).size).toBe(1);
    await expect(Number.parseFloat((canvas.getByTestId('song-key-marker') as HTMLElement).style.left)).toBeCloseTo(Number((miniKeyboards[0] as HTMLElement).dataset.songKeyAnchor) * 100);
    await userEvent.hover(canvas.getByRole('button', { name: 'Am chord keyboard' }));
    await expect(canvas.getByRole('tooltip')).toHaveTextContent('vi');
    await userEvent.unhover(canvas.getByRole('button', { name: 'Am chord keyboard' }));
    await expect(canvas.queryByRole('tooltip')).toBeNull();
  },
};

export const WithNoteNames: Story = { args: { showNoteNames: true } };

export const EditSongKey: Story = {
  args: {},
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Song key C, edit' }));
    const input = canvas.getByRole('textbox', { name: 'Song key' });
    await userEvent.clear(input);
    await userEvent.type(input, 'E');
    await expect(input).toHaveValue('E');
  },
};
