import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SongChordOverview } from '../components/song-chord-overview';
import type { SongChordOverviewItem } from '../lib/song-chord-overview.ts';

afterEach(() => cleanup());

const chords: SongChordOverviewItem[] = [
  { name: 'C', midiNotes: [60, 64, 67], romanNumeral: 'I' },
  { name: 'Dm', midiNotes: [62, 65, 69], romanNumeral: 'ii' },
];
const range = { startMidi: 58, endMidi: 71, tonicMidi: 60 };

describe('PIA-30-OVERVIEW-001/003/004/009/010/015/018/019: stacked song chord overview', () => {
  it('starts expanded with stacked keyboards and one tonic label aligned over every row', () => {
    const { container } = render(<SongChordOverview songKey="C" chords={chords} range={range} />);
    expect(screen.getByRole('heading', { name: 'Chords in this song' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Collapse chords in this song' })).toBeTruthy();
    expect(container.querySelectorAll('[data-testid="song-chord-overview-row"]')).toHaveLength(2);
    expect(screen.getAllByTestId('song-key-marker')).toHaveLength(1);
    expect(screen.queryByTestId('song-key-guide-line')).toBeNull();
    expect(screen.getAllByTestId('song-chord-roman-numeral').map((label) => label.textContent)).toEqual(['I', 'ii']);
  });

  it('keeps the song-key editor available when the song has no chords', () => {
    render(<SongChordOverview songKey="C" chords={[]} range={range} />);
    expect(screen.getByRole('heading', { name: 'Chords in this song' })).toBeTruthy();
    expect(screen.getByTestId('song-key-marker')).toBeTruthy();
    expect(screen.queryAllByTestId('song-chord-overview-row')).toHaveLength(0);
  });

  it('keeps Roman numerals beside chord names without hover, focus, or touch', () => {
    const { container } = render(<SongChordOverview songKey="C" chords={chords} range={range} />);
    const row = container.querySelector('[data-testid="song-chord-overview-row"]')!;
    expect(row.querySelector('[data-testid="song-chord-roman-numeral"]')?.textContent).toBe('I');
    fireEvent.pointerEnter(row, { pointerType: 'mouse' });
    expect(row.querySelector('[data-testid="song-chord-roman-numeral"]')?.textContent).toBe('I');
    fireEvent.pointerLeave(row, { pointerType: 'mouse' });
    fireEvent.focus(row);
    fireEvent.pointerDown(row, { pointerType: 'touch' });
    fireEvent.click(row);
    expect(row.querySelector('[data-testid="song-chord-roman-numeral"]')?.textContent).toBe('I');
  });

  it('sizes each piano to its chord and aligns the song tonic across rows', () => {
    const layoutChords: SongChordOverviewItem[] = [
      { name: 'C', midiNotes: [60, 64, 67], romanNumeral: 'I' },
      { name: 'G7', midiNotes: [55, 59, 62, 65], romanNumeral: 'V7' },
    ];
    const { container } = render(<SongChordOverview songKey="C" chords={layoutChords} range={{ startMidi: 51, endMidi: 73, tonicMidi: 60 }} />);
    const keyboards = [...container.querySelectorAll<HTMLElement>('[data-testid="song-chord-mini-keyboard"]')];
    expect(keyboards.every((keyboard) => keyboard.classList.contains('w-max'))).toBe(true);
    expect(new Set(keyboards.map((keyboard) => keyboard.querySelectorAll('[data-midi]').length)).size).toBe(2);
    expect(new Set(keyboards.map((keyboard) => keyboard.style.left)).size).toBe(2);
    expect(new Set(keyboards.map((keyboard) => keyboard.dataset.songKeyAnchor)).size).toBe(1);
    const pitchGrids = container.querySelectorAll('[data-testid="song-chord-pitch-grid"]');
    expect(pitchGrids).toHaveLength(3);
    expect(pitchGrids[0]?.firstElementChild?.className).toContain('w-[var(--piano-white-key-width)]');
    expect(keyboards[0]?.querySelector('[data-midi="61"]')?.getAttribute('style')).toContain('width: var(--piano-black-key-width)');
    expect(Number(keyboards[0]?.dataset.songKeyAnchor)).toBeCloseTo(Number.parseFloat((container.querySelector('[data-testid="song-key-marker"]') as HTMLElement).style.left) / 100);
  });

  it('places each chord name next to its own song-key-aligned keyboard', () => {
    const layoutChords: SongChordOverviewItem[] = [
      { name: 'C', midiNotes: [60, 64, 67], romanNumeral: 'I' },
      { name: 'G7', midiNotes: [55, 59, 62, 65], romanNumeral: 'V7' },
    ];
    const { container } = render(<SongChordOverview songKey="C" chords={layoutChords} range={{ startMidi: 51, endMidi: 73, tonicMidi: 60 }} />);
    const labels = [...container.querySelectorAll<HTMLElement>('[data-testid="song-chord-label"]')];
    const names = [...container.querySelectorAll<HTMLElement>('[data-testid="song-chord-name"]')];
    const keyboards = [...container.querySelectorAll<HTMLElement>('[data-testid="song-chord-mini-keyboard"]')];
    expect(names.map((label) => label.textContent)).toEqual(['C', 'G7']);
    expect(screen.getAllByTestId('song-chord-roman-numeral').map((label) => label.textContent)).toEqual(['I', 'V7']);
    expect(labels.map((label) => label.style.left)).toEqual(keyboards.map((keyboard) => keyboard.style.left));
    expect(labels.every((label) => label.style.top === 'calc(50% + 7px)' && label.style.transform === 'translate(-100%, -50%) translateX(-0.5rem)')).toBe(true);
    expect(new Set(labels.map((label) => label.style.left)).size).toBe(2);
  });

  it('shows note names only when the global preference is enabled', () => {
    const { rerender } = render(<SongChordOverview songKey="C" chords={chords} range={range} showNoteNames={false} />);
    expect(screen.queryByText('C4')).toBeNull();
    rerender(<SongChordOverview songKey="C" chords={chords} range={range} showNoteNames />);
    expect(screen.getAllByText('C4').length).toBeGreaterThan(0);
  });

  it('collapses by button and reports the new state', () => {
    const onExpandedChange = vi.fn();
    render(<SongChordOverview songKey="C" chords={chords} range={range} onExpandedChange={onExpandedChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Collapse chords in this song' }));
    expect(onExpandedChange).toHaveBeenCalledWith(false);
  });
});

describe('PIA-30-OVERVIEW-006/007/008/011/012: song key editor', () => {
  it('supports voice commands to open, fill, and save the editor', async () => {
    const onSongKeyChange = vi.fn();
    const onKeyEditorCommandHandled = vi.fn();
    const { rerender } = render(<SongChordOverview songKey="C" chords={chords} range={range} onSongKeyChange={onSongKeyChange} onKeyEditorCommandHandled={onKeyEditorCommandHandled} keyEditorCommand={{ id: 1, operation: 'open' }} />);
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Song key' })).toBeTruthy());
    rerender(<SongChordOverview songKey="C" chords={chords} range={range} onSongKeyChange={onSongKeyChange} onKeyEditorCommandHandled={onKeyEditorCommandHandled} keyEditorCommand={{ id: 2, operation: 'fill', songKey: 'F#m' }} />);
    await waitFor(() => expect((screen.getByRole('textbox', { name: 'Song key' }) as HTMLInputElement).value).toBe('F#m'));
    rerender(<SongChordOverview songKey="C" chords={chords} range={range} onSongKeyChange={onSongKeyChange} onKeyEditorCommandHandled={onKeyEditorCommandHandled} keyEditorCommand={{ id: 3, operation: 'save' }} />);
    await waitFor(() => expect(onSongKeyChange).toHaveBeenCalledWith('F#m'));
    rerender(<SongChordOverview songKey="C" chords={chords} range={range} onSongKeyChange={onSongKeyChange} onKeyEditorCommandHandled={onKeyEditorCommandHandled} keyEditorCommand={{ id: 4, operation: 'save', songKey: 'G' }} />);
    await waitFor(() => expect(onSongKeyChange).toHaveBeenCalledWith('G'));
    await waitFor(() => expect(onKeyEditorCommandHandled).toHaveBeenCalledWith(4));
  });

  it('saves a typed key on Enter and cancels a draft on Escape', () => {
    const onSongKeyChange = vi.fn();
    render(<SongChordOverview songKey="C" chords={chords} range={range} onSongKeyChange={onSongKeyChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Song key C, edit' }));
    const input = screen.getByRole('textbox', { name: 'Song key' });
    fireEvent.change(input, { target: { value: 'E' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onSongKeyChange).toHaveBeenCalledWith('E');

    fireEvent.click(screen.getByRole('button', { name: 'Song key C, edit' }));
    const secondInput = screen.getByRole('textbox', { name: 'Song key' });
    fireEvent.change(secondInput, { target: { value: 'Bm' } });
    fireEvent.keyDown(secondInput, { key: 'Escape' });
    expect(onSongKeyChange).toHaveBeenCalledOnce();
  });

  it('keeps the previous key when input is invalid', () => {
    const onSongKeyChange = vi.fn();
    const onInvalidSongKey = vi.fn();
    render(<SongChordOverview songKey="C" chords={chords} range={range} onSongKeyChange={onSongKeyChange} onInvalidSongKey={onInvalidSongKey} />);
    fireEvent.click(screen.getByRole('button', { name: 'Song key C, edit' }));
    const input = screen.getByRole('textbox', { name: 'Song key' });
    fireEvent.change(input, { target: { value: 'not a key' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save key' }));
    expect(onSongKeyChange).not.toHaveBeenCalled();
    expect(onInvalidSongKey).toHaveBeenCalledWith('invalid-key');
    expect(screen.getByText('Enter a major or minor key, such as D or Bm.')).toBeTruthy();
  });
});
