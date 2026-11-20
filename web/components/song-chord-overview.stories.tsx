import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, userEvent, waitFor, within } from 'storybook/test';

import { buildSongChordOverview } from '@/lib/song-chord-overview';
import { setChordOverviewZoom } from '@/lib/chord-overview-zoom';
import { PianoKeyboard } from './piano-keyboard';
import { SongChordOverview } from './song-chord-overview';

function SongOverviewStory({ showNoteNames = false, showGlobalPiano = false, narrow = false, chordNames = ['Am', 'C', 'G', 'D/F#'], savedVoicing = [] }: { showNoteNames?: boolean; showGlobalPiano?: boolean; narrow?: boolean; chordNames?: string[]; savedVoicing?: number[] }) {
  const [songKey, setSongKey] = useState('C');
  const overview = buildSongChordOverview(chordNames, songKey, new Map(chordNames[1] && savedVoicing.length ? [[chordNames[1], savedVoicing]] : []));
  const pianoNotes = showGlobalPiano ? overview.chords[1]?.midiNotes ?? [] : [];
  return <main data-app-shell data-testid="song-view-frame" className={`min-h-96 bg-background p-5 text-foreground sm:p-8 ${showGlobalPiano ? 'min-h-[1100px] pb-44' : ''} ${narrow ? 'w-[375px]' : showGlobalPiano ? 'w-full max-w-none' : 'w-full max-w-4xl'}`}>
      <header className="mb-3"><h2 className="font-heading text-lg font-semibold">Autumn Leaves</h2><p className="text-xs text-muted-foreground">By Cannonball Adderley</p></header>
        <SongChordOverview songKey={songKey} chords={overview.chords} range={overview} defaultZoom={1} showNoteNames={showNoteNames} onSongKeyChange={setSongKey} />
        <div className="rounded-lg border border-white/8 bg-black/10 p-4 text-sm text-muted-foreground">Verse · Am · D7 · G · C</div>
    {showGlobalPiano ? <div className="fixed inset-x-0 bottom-0 z-50 border-t border-teal-300/20 bg-zinc-950 px-2 pt-2 pb-0 shadow-[0_-20px_60px_rgb(0_0_0/45%)] sm:px-3"><PianoKeyboard activeNotes={pianoNotes} centerActiveNotes={false} ariaLabel="Global piano keyboard" showNoteNames={false} interactive onToggleNote={() => {}} className="h-24 rounded-lg sm:h-32 lg:h-36" /></div> : null}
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
    await expect(canvas.getByRole('heading', { name: 'Chords overview' })).toBeVisible();
    const heading = canvas.getByRole('heading', { name: 'Chords overview' });
    await expect(heading).toHaveClass('text-xs', 'uppercase', 'tracking-[0.14em]', 'text-muted-foreground');
    await expect(heading.parentElement).toBe(canvas.getByTestId('song-chord-overview-heading-row'));
    await expect(canvas.getByTestId('song-chord-overview-heading-row').querySelector('[data-testid="song-chord-overview-toggle"]')).not.toBeNull();
    await expect(canvas.getByText('Song key: C')).toBeVisible();
    await expect(canvas.getByTestId('song-view-frame')).not.toHaveClass(/rounded-2xl/);
    await expect(canvas.getAllByTestId('song-chord-overview-row')).toHaveLength(4);
    await expect(canvas.getAllByTestId('song-key-marker')).toHaveLength(1);
    const miniKeyboards = canvas.getAllByTestId('song-chord-mini-keyboard');
    const chordNames = canvas.getAllByTestId('song-chord-label');
    await expect(canvas.queryByTestId('song-chord-roman-numeral')).toBeNull();
    const keyCounts = miniKeyboards.map((keyboard) => keyboard.querySelectorAll('[data-midi]').length);
    await expect(new Set(keyCounts).size, 'SONG-CHORD-OVERVIEW-023: every chord displays the same number of keys').toBe(1);
    const keyboardWidths = miniKeyboards.map((keyboard) => keyboard.getBoundingClientRect().width);
    await expect(Math.max(...keyboardWidths) - Math.min(...keyboardWidths), 'SONG-CHORD-OVERVIEW-023: chord keyboards all span the shared key range').toBeLessThan(0.05);
    for (const [index, keyboard] of miniKeyboards.entries()) {
      const pitches = [...keyboard.querySelectorAll<HTMLElement>('[data-midi]')].map((key) => Number(key.dataset.midi));
      await expect(Math.max(...pitches) - Math.min(...pitches), `PIA-30-OVERVIEW-003: ${chordNames[index]?.textContent ?? 'each chord'} keyboard spans at least one octave`).toBeGreaterThanOrEqual(12);
    }
    const tonicKeyPositions = miniKeyboards.map((keyboard) => keyboard.querySelector<HTMLElement>('[data-midi="60"]')!.getBoundingClientRect().left);
    await expect(tonicKeyPositions.every((left) => Math.abs(left - tonicKeyPositions[0]!) < 0.05), 'PIA-30-OVERVIEW-003: song tonic remains horizontally aligned across rows').toBe(true);
    await expect(new Set(miniKeyboards.map((keyboard) => (keyboard as HTMLElement).style.left)).size, 'SONG-CHORD-OVERVIEW-023: the shared keyboard range stays aligned to the song key').toBe(1);
    await expect(new Set(chordNames.map((name) => (name as HTMLElement).style.left)).size).toBe(1);
    const leftmostKeyboard = [...miniKeyboards].sort((left, right) => left.getBoundingClientRect().left - right.getBoundingClientRect().left)[0]!;
    const sharedNameBox = chordNames[0]!.getBoundingClientRect();
    await expect(leftmostKeyboard.getBoundingClientRect().left - sharedNameBox.right, 'PIA-30-OVERVIEW-015: labels align left of the leftmost chord keyboard').toBeLessThanOrEqual(20);
    await expect(miniKeyboards[0]!.getBoundingClientRect().top - canvas.getByTestId('song-key-marker').getBoundingClientRect().bottom, 'PIA-30-OVERVIEW-021: keyboards start close below the song key').toBeLessThanOrEqual(8);
    for (const [index, keyboard] of miniKeyboards.entries()) {
      if (index > 0) await expect(keyboard.getBoundingClientRect().top - miniKeyboards[index - 1]!.getBoundingClientRect().bottom, 'PIA-30-OVERVIEW-021: adjacent keyboard rows have at most 8px gap').toBeLessThanOrEqual(8);
    }
    for (const [index, name] of chordNames.entries()) {
      const nameBox = name.getBoundingClientRect();
      const keyboardBox = miniKeyboards[index]!.getBoundingClientRect();
      const trackBox = miniKeyboards[index]!.closest('[data-testid="song-chord-keyboard-track"]')!.getBoundingClientRect();
      const nameToKeyboardGap = keyboardBox.left - nameBox.right;
      await expect(nameToKeyboardGap).toBeGreaterThan(0);
      if (miniKeyboards[index] === leftmostKeyboard) await expect(nameToKeyboardGap).toBeLessThanOrEqual(20);
      await expect(Math.abs((nameBox.top + nameBox.bottom) / 2 - (keyboardBox.top + keyboardBox.bottom) / 2)).toBeLessThanOrEqual(2);
      await expect(keyboardBox.bottom).toBeLessThanOrEqual(trackBox.bottom);
    }
    await expect(new Set(miniKeyboards.map((keyboard) => (keyboard as HTMLElement).dataset.songKeyAnchor)).size).toBe(1);
  },
};

export const WithNoteNames: Story = { args: { showNoteNames: true } };

export const DefaultZoom: Story = {
  args: { showGlobalPiano: true },
  beforeEach: () => { window.localStorage.removeItem('breezypiano-chord-overview-zoom'); },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const overviewKey = canvas.getAllByTestId('song-chord-mini-keyboard')[0]!.querySelector<HTMLElement>('[data-midi="60"]')!;
    const globalKey = canvas.getByRole('application', { name: 'Global piano keyboard scroll area' }).querySelector<HTMLElement>('[data-midi="60"]')!;
    await expect(Math.abs(overviewKey.getBoundingClientRect().width / globalKey.getBoundingClientRect().width - 1), 'SONG-CHORD-OVERVIEW-029: default keys match the global piano').toBeLessThan(0.03);
  },
};

export const ZoomedOut: Story = {
  args: { showNoteNames: true },
  beforeEach: () => { setChordOverviewZoom(1); },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const overview = canvas.getByTestId('song-chord-overview');
    const keyboard = canvas.getAllByTestId('song-chord-mini-keyboard')[0]!;
    const label = canvas.getAllByTestId('song-chord-name')[0]!;
    await userEvent.hover(overview);
    const width = keyboard.getBoundingClientRect().width;
    const fontSize = getComputedStyle(label).fontSize;
    overview.dispatchEvent(new WheelEvent('wheel', { ctrlKey: true, deltaY: 350, bubbles: true, cancelable: true }));
    await waitFor(() => expect(keyboard.getBoundingClientRect().width, 'SONG-CHORD-OVERVIEW-025: keyboards shrink').toBeLessThan(width * 0.75));
    await expect(getComputedStyle(label).fontSize, 'SONG-CHORD-OVERVIEW-025: chord labels retain their size').toBe(fontSize);
  },
};

export const HoveredOverviewKeys: Story = {
  args: { showNoteNames: true },
  play: async ({ canvasElement }) => {
    const whiteKey = canvasElement.querySelector<HTMLElement>('[data-testid="song-chord-mini-keyboard"] [data-midi="62"]');
    const blackKey = canvasElement.querySelector<HTMLElement>('[data-testid="song-chord-mini-keyboard"] [data-midi="63"]');
    await expect(whiteKey, 'GLOBAL-KEYBOARD-016: overview white key renders').not.toBeNull();
    await expect(blackKey, 'GLOBAL-KEYBOARD-016: overview black key renders').not.toBeNull();
    await userEvent.hover(whiteKey!);
    await expect(whiteKey!.querySelector('small')).toHaveClass('group-hover/piano-key:font-bold');
    await userEvent.hover(blackKey!);
    await expect(blackKey!.querySelector('small')).toHaveClass('group-hover/piano-key:text-zinc-200');
  },
};

export const GlobalPianoKeyWidth: Story = {
  args: { showGlobalPiano: true },
  beforeEach: () => { setChordOverviewZoom(1); },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvas.getByTestId('song-chord-overview').style.getPropertyValue('--overview-zoom')).toBe('1'));
    const miniKeyboards = canvas.getAllByTestId('song-chord-mini-keyboard');
    const globalPiano = canvas.getByRole('application', { name: 'Global piano keyboard scroll area' });
    const globalKeys = new Map([...globalPiano.querySelectorAll<HTMLElement>('[data-midi]')].map((key) => [key.dataset.midi, key]));
    const globalKey = globalKeys.values().next().value as HTMLElement | undefined;
    await expect(globalKey).toBeDefined();

    for (const keyboard of miniKeyboards) {
      const chordKeys = [...keyboard.querySelectorAll<HTMLElement>('[data-midi]')];
      const whiteKeyWidth = chordKeys.filter((key) => ![1, 3, 6, 8, 10].includes(Number(key.dataset.midi) % 12)).reduce((total, key) => total + key.getBoundingClientRect().width, 0);
      await expect(Math.abs(keyboard.getBoundingClientRect().width - whiteKeyWidth)).toBeLessThan(1);
      await expect(keyboard.getBoundingClientRect().height / globalKey!.getBoundingClientRect().height, 'PIA-30-OVERVIEW-020: overview keys must retain at least 95% of global piano key height').toBeGreaterThanOrEqual(0.95);
      for (const chordKey of chordKeys) {
        const globalKey = globalKeys.get(chordKey.dataset.midi);
        await expect(globalKey).not.toBeNull();
        await expect(Math.abs(chordKey.getBoundingClientRect().width - globalKey!.getBoundingClientRect().width), 'PIA-30-OVERVIEW-018: overview and global piano keys must have identical rendered widths').toBeLessThan(0.05);
      }
    }
  },
};

export const SavedVoicingMatchesGlobalPiano: Story = {
  args: { showGlobalPiano: true, chordNames: ['D', 'F#m', 'Bm', 'G'], savedVoicing: [61, 66, 69] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const secondRow = canvas.getAllByTestId('song-chord-overview-row')[1]!;
    const overviewNotes = [...secondRow.querySelectorAll<HTMLElement>('[data-active="true"]')].map((key) => Number(key.dataset.midi)).sort((a, b) => a - b);
    const piano = canvas.getByRole('application', { name: 'Global piano keyboard scroll area' });
    const pianoNotes = [...piano.querySelectorAll<HTMLElement>('[data-active="true"]')].map((key) => Number(key.dataset.midi)).sort((a, b) => a - b);
    await expect(overviewNotes, 'PIA-30-OVERVIEW-003: overview notes match the saved voicing').toEqual([61, 66, 69]);
    await expect(pianoNotes, 'PIA-30-OVERVIEW-003: bottom piano shows the same keys as the second chord').toEqual(overviewNotes);
  },
};

export const NarrowExtendedChord: Story = {
  args: { narrow: true, chordNames: ['C#maj13/G#'] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const scrollRegion = canvas.getByTestId('song-chord-overview-scroll');
    const labels = canvas.getByTestId('song-chord-overview-labels');
    const chordName = canvas.getByTestId('song-chord-name');
    const initialLeft = chordName.getBoundingClientRect().left;
    await expect(scrollRegion.scrollWidth).toBeGreaterThan(scrollRegion.clientWidth);
    await expect(labels.nextElementSibling).toBe(scrollRegion);
    scrollRegion.scrollLeft = scrollRegion.scrollWidth;
    await expect(scrollRegion.scrollLeft).toBeGreaterThan(0);
    await expect(chordName.getBoundingClientRect().left).toBe(initialLeft);
  },
};

export const EditSongKey: Story = {
  args: {},
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Song key C, edit' }));
    const page = within(canvasElement.ownerDocument.body);
    const dialog = page.getByRole('dialog', { name: 'Edit song key' });
    await expect(dialog).toHaveAttribute('data-testid', 'song-key-editor');
    await expect(dialog).toHaveClass('fixed', 'top-1/2', 'left-1/2');
    const input = page.getByRole('textbox', { name: 'Song key' });
    await userEvent.clear(input);
    await userEvent.type(input, 'E');
    await expect(input).toHaveValue('E');
  },
};
