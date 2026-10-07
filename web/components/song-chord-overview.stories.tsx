import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, within } from 'storybook/test';

import { buildSongChordOverview } from '@/lib/song-chord-overview';
import { PianoKeyboard } from './piano-keyboard';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { SongChordOverview } from './song-chord-overview';

function SongOverviewStory({ showNoteNames = false, showGlobalPiano = false, narrow = false, chordNames = ['Am', 'C', 'G', 'D/F#'] }: { showNoteNames?: boolean; showGlobalPiano?: boolean; narrow?: boolean; chordNames?: string[] }) {
  const [songKey, setSongKey] = useState('C');
  const overview = buildSongChordOverview(chordNames, songKey);
  return <main className={`min-h-96 rounded-2xl bg-background p-5 text-foreground sm:p-8 ${narrow ? 'w-[375px]' : 'w-full max-w-4xl'}`}>
    <Card className="border-white/8 bg-card/80 shadow-xl backdrop-blur">
      <CardHeader className="pb-3"><CardTitle>Autumn Leaves</CardTitle><p className="text-xs text-muted-foreground">By Cannonball Adderley</p></CardHeader>
      <CardContent className="space-y-3 pt-0">
        <SongChordOverview songKey={songKey} chords={overview.chords} range={overview} showNoteNames={showNoteNames} onSongKeyChange={setSongKey} />
        <div className="rounded-lg border border-white/8 bg-black/10 p-4 text-sm text-muted-foreground">Verse · Am · D7 · G · C</div>
      </CardContent>
    </Card>
    {showGlobalPiano ? <section className="mt-4 space-y-2 rounded-xl border border-white/8 bg-card/80 p-4"><h2 className="text-sm font-medium">Global piano key width reference</h2><PianoKeyboard activeNotes={[]} centerActiveNotes={false} ariaLabel="Global piano reference" showNoteNames={false} className="h-14 sm:h-14" /></section> : null}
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
    const chordNames = canvas.getAllByTestId('song-chord-name');
    await expect(miniKeyboards.every((keyboard) => Number.parseFloat((keyboard as HTMLElement).style.width) < 100)).toBe(true);
    await expect(new Set(miniKeyboards.map((keyboard) => (keyboard as HTMLElement).style.left)).size).toBeGreaterThan(1);
    await expect(chordNames.map((name) => (name as HTMLElement).style.left)).toEqual(miniKeyboards.map((keyboard) => (keyboard as HTMLElement).style.left));
    for (const [index, name] of chordNames.entries()) {
      const nameBox = name.getBoundingClientRect();
      const keyboardBox = miniKeyboards[index]!.getBoundingClientRect();
      const trackBox = miniKeyboards[index]!.closest('[data-testid="song-chord-keyboard-track"]')!.getBoundingClientRect();
      const nameToKeyboardGap = keyboardBox.left - nameBox.right;
      await expect(nameToKeyboardGap).toBeGreaterThan(0);
      await expect(nameToKeyboardGap).toBeLessThanOrEqual(20);
      await expect(Math.abs((nameBox.top + nameBox.bottom) / 2 - (keyboardBox.top + keyboardBox.bottom) / 2)).toBeLessThanOrEqual(2);
      await expect(keyboardBox.bottom).toBeLessThanOrEqual(trackBox.bottom);
    }
    await expect(new Set(miniKeyboards.map((keyboard) => (keyboard as HTMLElement).dataset.songKeyAnchor)).size).toBe(1);
    await expect(Number.parseFloat((canvas.getByTestId('song-key-marker') as HTMLElement).style.left)).toBeCloseTo(Number((miniKeyboards[0] as HTMLElement).dataset.songKeyAnchor) * 100);
    await userEvent.hover(canvas.getByRole('button', { name: 'Am chord keyboard' }));
    await expect(canvas.getByRole('tooltip')).toHaveTextContent('vi');
    await userEvent.unhover(canvas.getByRole('button', { name: 'Am chord keyboard' }));
    await expect(canvas.queryByRole('tooltip')).toBeNull();
  },
};

export const WithNoteNames: Story = { args: { showNoteNames: true } };

export const GlobalPianoKeyWidth: Story = {
  args: { showGlobalPiano: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const chordKeys = canvas.getByRole('button', { name: 'C chord keyboard' });
    const chordC = chordKeys.querySelector<HTMLElement>('[data-midi="60"]');
    const globalPiano = canvas.getByRole('application', { name: 'Global piano reference scroll area' });
    const globalC = globalPiano.querySelector<HTMLElement>('[data-midi="60"]');

    await expect(chordC).not.toBeNull();
    await expect(globalC).not.toBeNull();
    await expect(Math.abs(chordC!.getBoundingClientRect().width - globalC!.getBoundingClientRect().width)).toBeLessThan(0.5);
  },
};

export const NarrowExtendedChord: Story = {
  args: { narrow: true, chordNames: ['C#maj13/G#'] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const scrollRegion = canvas.getByTestId('song-chord-overview-scroll');
    const chordName = canvas.getByTestId('song-chord-name');
    const nameBox = chordName.getBoundingClientRect();
    const scrollBox = scrollRegion.getBoundingClientRect();
    await expect(scrollRegion.scrollWidth).toBeGreaterThan(scrollRegion.clientWidth);
    await expect(nameBox.left).toBeGreaterThanOrEqual(scrollBox.left);
    await expect(nameBox.right).toBeLessThanOrEqual(scrollBox.right);
  },
};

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
