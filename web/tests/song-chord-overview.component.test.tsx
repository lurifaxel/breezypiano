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

it('SONG-CHORD-OVERVIEW-029: follows global piano size until an overview zoom is saved', () => {
  window.localStorage.clear();
  const { unmount, rerender } = render(<SongChordOverview songKey="C" chords={chords} range={range} defaultZoom={0.3} />);
  expect(screen.getByTestId('song-chord-overview').style.getPropertyValue('--overview-zoom')).toBe('0.3');
  rerender(<SongChordOverview songKey="C" chords={chords} range={range} defaultZoom={0.4} />);
  expect(screen.getByTestId('song-chord-overview').style.getPropertyValue('--overview-zoom')).toBe('0.4');
  unmount();
  window.localStorage.setItem('breezypiano-chord-overview-zoom', '1.2');
  render(<SongChordOverview songKey="C" chords={chords} range={range} defaultZoom={0.3} />);
  expect(screen.getByTestId('song-chord-overview').style.getPropertyValue('--overview-zoom')).toBe('1.2');
  window.localStorage.clear();
});

it('SONG-CHORD-OVERVIEW-025/026: ctrl-scroll scales keyboards and persists zoom without scaling labels', () => {
  window.localStorage.clear();
  const { unmount } = render(<SongChordOverview songKey="C" chords={chords} range={range} />);
  const overview = screen.getByTestId('song-chord-overview');
  fireEvent.wheel(overview, { ctrlKey: true, deltaY: 100 });
  expect(Number(overview.style.getPropertyValue('--overview-zoom'))).toBeGreaterThanOrEqual(0.5);
  expect(Number(overview.style.getPropertyValue('--overview-zoom'))).toBeLessThan(1);
  expect(screen.getAllByTestId('song-chord-label')[0]?.style.getPropertyValue('zoom')).toBe('');
  const zoom = overview.style.getPropertyValue('--overview-zoom');
  unmount();
  render(<SongChordOverview songKey="G" chords={chords} range={range} />);
  expect(screen.getByTestId('song-chord-overview').style.getPropertyValue('--overview-zoom')).toBe(zoom);
  window.localStorage.clear();
});

it('SONG-CHORD-OVERVIEW-025/029: zooms smoothly from a global piano size below 50%', () => {
  window.localStorage.clear();
  const { rerender } = render(<SongChordOverview songKey="C" chords={chords} range={range} defaultZoom={0.3} />);
  const overview = screen.getByTestId('song-chord-overview');
  fireEvent.wheel(overview, { ctrlKey: true, deltaY: -100 });
  const zoom = Number(overview.style.getPropertyValue('--overview-zoom'));
  expect(zoom).toBeGreaterThan(0.3);
  expect(zoom).toBeLessThan(0.5);
  rerender(<SongChordOverview songKey="C" chords={chords} range={range} defaultZoom={1} />);
  fireEvent.wheel(overview, { ctrlKey: true, deltaY: -50 });
  expect(Number(overview.style.getPropertyValue('--overview-zoom'))).toBeLessThan(0.5);
  window.localStorage.clear();
});

it('SONG-CHORD-OVERVIEW-025: pinch scales keyboards and preserves ordinary scrolling', () => {
  window.localStorage.clear();
  render(<SongChordOverview songKey="C" chords={chords} range={range} />);
  const overview = screen.getByTestId('song-chord-overview');
  fireEvent.wheel(overview, { deltaY: 100 });
  expect(overview.style.getPropertyValue('--overview-zoom')).toBe('0.75');
  fireEvent.touchStart(overview, { touches: [{ clientX: 0, clientY: 0 }, { clientX: 100, clientY: 0 }] });
  fireEvent.touchMove(overview, { touches: [{ clientX: 0, clientY: 0 }, { clientX: 50, clientY: 0 }] });
  expect(overview.style.getPropertyValue('--overview-zoom')).toBe('0.5');
  fireEvent.touchEnd(overview, { touches: [] });
  window.localStorage.clear();
});

describe('PIA-30-OVERVIEW-001/003/004/010/015/018: stacked song chord overview', () => {
  it('starts expanded with stacked keyboards and one tonic label aligned over every row', () => {
    const { container } = render(<SongChordOverview songKey="C" chords={chords} range={range} />);
    expect(screen.getByRole('heading', { name: 'Chords overview' })).toBeTruthy();
    expect(screen.getByText('Song key: C')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Collapse chords overview' })).toBeTruthy();
    expect(container.querySelectorAll('[data-testid="song-chord-overview-row"]')).toHaveLength(2);
    expect(screen.getAllByTestId('song-key-marker')).toHaveLength(1);
    expect(screen.queryByTestId('song-key-guide-line')).toBeNull();
    expect(screen.queryByTestId('song-chord-roman-numeral')).toBeNull();
  });

  it('keeps the song-key editor available when the song has no chords', () => {
    render(<SongChordOverview songKey="C" chords={[]} range={range} />);
    expect(screen.getByRole('heading', { name: 'Chords overview' })).toBeTruthy();
    expect(screen.getByTestId('song-key-marker')).toBeTruthy();
    expect(screen.queryAllByTestId('song-chord-overview-row')).toHaveLength(0);
  });

  it('omits Roman numerals from chord names', () => {
    const { container } = render(<SongChordOverview songKey="C" chords={chords} range={range} />);
    expect(container.querySelector('[data-testid="song-chord-name"]')?.textContent).toBe('C');
    expect(container.querySelector('[data-testid="song-chord-roman-numeral"]')).toBeNull();
  });

  it('shows a uniform key count and aligns the song tonic across rows', () => {
    const layoutChords: SongChordOverviewItem[] = [
      { name: 'C', midiNotes: [60, 64, 67], romanNumeral: 'I' },
      { name: 'G7', midiNotes: [55, 59, 62, 65], romanNumeral: 'V7' },
    ];
    const { container } = render(<SongChordOverview songKey="C" chords={layoutChords} range={{ startMidi: 51, endMidi: 73, tonicMidi: 60 }} />);
    const keyboards = [...container.querySelectorAll<HTMLElement>('[data-testid="song-chord-mini-keyboard"]')];
    expect(keyboards.every((keyboard) => keyboard.classList.contains('w-max'))).toBe(true);
    expect(
      new Set(keyboards.map((keyboard) => keyboard.querySelectorAll('[data-midi]').length)).size,
      'SONG-CHORD-OVERVIEW-023: all overview keyboards show the same number of keys',
    ).toBe(1);
    expect(new Set(keyboards.map((keyboard) => keyboard.style.left)).size).toBe(1);
    expect(new Set(keyboards.map((keyboard) => keyboard.dataset.songKeyAnchor)).size).toBe(1);
    const pitchGrids = container.querySelectorAll('[data-testid="song-chord-pitch-grid"]');
    expect(pitchGrids).toHaveLength(2);
    expect(pitchGrids[0]?.firstElementChild?.className).toContain('w-[var(--piano-white-key-width)]');
    expect(keyboards[0]?.querySelector('[data-midi="61"]')?.getAttribute('style')).toContain('width: var(--piano-black-key-width)');
    expect(screen.getByTestId('song-key-marker').textContent).toBe('Song key: C');
  });

  it('aligns all chord names to the leftmost overview keyboard', () => {
    const layoutChords: SongChordOverviewItem[] = [
      { name: 'C', midiNotes: [60, 64, 67], romanNumeral: 'I' },
      { name: 'G7', midiNotes: [55, 59, 62, 65], romanNumeral: 'V7' },
    ];
    const { container } = render(<SongChordOverview songKey="C" chords={layoutChords} range={{ startMidi: 51, endMidi: 73, tonicMidi: 60 }} />);
    const names = [...container.querySelectorAll<HTMLElement>('[data-testid="song-chord-name"]')];
    const labels = container.querySelector('[data-testid="song-chord-overview-labels"]');
    const keyboards = container.querySelector('[data-testid="song-chord-overview-scroll"]');
    expect(names.map((label) => label.textContent)).toEqual(['C', 'G7']);
    expect(screen.queryByTestId('song-chord-roman-numeral')).toBeNull();
    expect(labels?.nextElementSibling).toBe(keyboards);
  });

  it('PIA-30-OVERVIEW-015: keeps chord names in a fixed column outside the keyboard scroller', () => {
    const { container } = render(<SongChordOverview songKey="C" chords={chords} range={range} />);
    const labels = container.querySelector('[data-testid="song-chord-overview-labels"]');
    const keyboards = container.querySelector('[data-testid="song-chord-overview-scroll"]');
    expect(labels?.parentElement).toBe(keyboards?.parentElement);
    expect(labels?.contains(keyboards)).toBe(false);
    expect(keyboards?.contains(labels)).toBe(false);
    expect([...labels!.querySelectorAll('[data-testid="song-chord-name"]')].map((label) => label.textContent)).toEqual(['C', 'Dm']);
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
    fireEvent.click(screen.getByRole('button', { name: 'Collapse chords overview' }));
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
