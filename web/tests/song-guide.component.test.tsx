import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ChordExplorer } from '../components/chord-explorer';
import { projectScoreToSongSections } from '../lib/score-song-storage';

vi.mock('../components/ai-coach', () => ({
  AiCoach: ({ open, dictationRequest }: { open?: boolean; dictationRequest?: number }) => (
    <output data-testid="coach-midi-shortcut" data-open={open ? 'true' : 'false'} data-request={dictationRequest ?? 0} />
  ),
}));
vi.mock('../lib/supabase', () => ({ getSupabase: () => null }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(HTMLElement.prototype, 'animate');
  window.localStorage.clear();
  window.sessionStorage.clear();
  Reflect.deleteProperty(navigator, 'requestMIDIAccess');
});

it('AI-VOICE-MIDI-001: a held MIDI interval opens Coach and requests its existing mic flow', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    unobserve() {}
    disconnect() {}
  });
  const input: { id: string; name: string; onmidimessage: ((event: MIDIMessageEvent) => void) | null } = {
    id: 'test-piano',
    name: 'Test piano',
    onmidimessage: null,
  };
  Object.defineProperty(navigator, 'requestMIDIAccess', {
    configurable: true,
    value: vi.fn(async () => ({ inputs: new Map([[input.id, input]]), outputs: new Map(), onstatechange: null })),
  });
  render(<ChordExplorer />);
  await act(async () => { await Promise.resolve(); });
  const send = (status: number, note: number) => {
    act(() => input.onmidimessage?.({ data: new Uint8Array([status, note, 100]), timeStamp: performance.now() } as MIDIMessageEvent));
  };
  expect(input.onmidimessage).not.toBeNull();
  expect(screen.getByTestId('coach-midi-shortcut').getAttribute('data-request')).toBe('0');

  send(0x90, 49);
  send(0x90, 71);
  await act(async () => { await vi.advanceTimersByTimeAsync(999); });
  expect(screen.getByTestId('coach-midi-shortcut').getAttribute('data-request')).toBe('0');
  await act(async () => { await vi.advanceTimersByTimeAsync(1); });
  expect(screen.getByTestId('coach-midi-shortcut').getAttribute('data-open')).toBe('true');
  expect(screen.getByTestId('coach-midi-shortcut').getAttribute('data-request')).toBe('1');

  await act(async () => { await vi.advanceTimersByTimeAsync(1500); });
  expect(screen.getByTestId('coach-midi-shortcut').getAttribute('data-request')).toBe('1');
  send(0x80, 71);
  send(0x90, 71);
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  expect(screen.getByTestId('coach-midi-shortcut').getAttribute('data-request')).toBe('2');
});

it.each(['C D G', 'C Em G'])(
  'SONG-PLAY-034/037: reaches the final chord after releasing each press in %s',
  async (progression) => {
    vi.useFakeTimers();
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    window.localStorage.setItem(
      'breezypiano-songs',
      JSON.stringify([
        {
          id: 'regression-song',
          title: 'Guide regression',
          artist: '',
          bpm: 120,
          sections: [{ id: 'verse', name: 'Verse', progression }],
        },
      ]),
    );
    window.sessionStorage.setItem(
      'breezypiano-navigation',
      JSON.stringify({
        activeView: 'songs',
        selectedSongId: 'regression-song',
        settingsReturnView: 'songs',
      }),
    );
    const { container } = render(<ChordExplorer />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(100);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Play song' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4100);
    });

    const currentChord = () =>
      [
        ...container.querySelectorAll<HTMLButtonElement>(
          '[data-lane-item] button',
        ),
      ].find(
        (button) =>
          button.className.includes('border-amber-200') &&
          button.className.includes('bg-transparent'),
      )?.textContent;
    const press = async (codes: string[]) => {
      act(() => {
        for (const code of codes)
          fireEvent.keyDown(window, { code, altKey: true });
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
      act(() => {
        for (const code of codes)
          fireEvent.keyUp(window, { code, altKey: true });
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(100);
      });
    };

    expect(currentChord()).toBe('C');
    await press(['KeyA', 'KeyD', 'KeyG']);
    const penultimate = progression.split(' ')[1];
    expect(currentChord()).toBe(penultimate);
    await press(
      penultimate === 'Em'
        ? ['KeyD', 'KeyG', 'KeyJ']
        : ['KeyS', 'KeyT', 'KeyH'],
    );
    expect(
      currentChord(),
      'SONG-PLAY-034: matching the penultimate chord must advance to G',
    ).toBe('G');
  },
);

it('SONG-ADD-013: saves the exact MIDI pitches used to create a chord', async () => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const midiInput = { id: 'input-1', name: 'Test piano', onmidimessage: null as ((event: MIDIMessageEvent) => void) | null };
  const access = { inputs: new Map([[midiInput.id, midiInput]]), outputs: new Map(), onstatechange: null } as unknown as MIDIAccess;
  const midiNavigator = Object.create(navigator) as Navigator;
  Object.defineProperty(midiNavigator, 'requestMIDIAccess', { value: async () => access });
  vi.stubGlobal('navigator', midiNavigator);
  window.localStorage.setItem('breezypiano-songs', JSON.stringify([{
    id: 'voicing-song', title: 'Voicing regression', artist: '', bpm: 120,
    sections: [{ id: 'verse', name: 'Verse', progression: '' }],
  }]));
  window.sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'voicing-song', settingsReturnView: 'songs' }));
  render(<ChordExplorer />);
  await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  const chordInput = screen.getByRole('textbox', { name: 'Add chord to Verse line 1' });
  fireEvent.focus(chordInput);
  const send = (note: number, on: boolean, timeStamp: number) => midiInput.onmidimessage?.({ data: new Uint8Array([on ? 0x90 : 0x80, note, on ? 90 : 0]), timeStamp } as MIDIMessageEvent);
  act(() => { send(64, true, 1); });
  expect((chordInput as HTMLInputElement).value).toBe('e4');
  expect(chordInput.getAttribute('data-capture-active')).toBe('true');
  act(() => { send(67, true, 2); send(72, true, 3); });
  expect((chordInput as HTMLInputElement).value).toBe('C');
  act(() => { send(64, false, 10); send(67, false, 11); send(72, false, 12); });
  expect((chordInput as HTMLInputElement).value).toBe('C');
  expect(chordInput.getAttribute('data-capture-active')).not.toBe('true');
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  const savedSong = JSON.parse(window.localStorage.getItem('breezypiano-songs') ?? '[]')[0];
  expect(projectScoreToSongSections(savedSong.score)[0]?.chordVoicings[0], 'SONG-ADD-013: retain the played E-G-C inversion and octave').toEqual([64, 67, 72]);
  act(() => { send(60, true, 20); });
  expect((chordInput as HTMLInputElement).value).toBe('c4');
  act(() => { send(60, false, 30); });
  await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
  const updatedSong = JSON.parse(window.localStorage.getItem('breezypiano-songs') ?? '[]')[0];
  expect(projectScoreToSongSections(updatedSong.score)[0]?.chordVoicings[1], 'SONG-ADD-006: save a played single tone with its octave').toEqual([60]);
});

it('SONG-PLAY-037: clears a matched song release gate after switching songs', async () => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  window.localStorage.setItem(
    'breezypiano-songs',
    JSON.stringify([
      {
        id: 'regression-song',
        title: 'Guide regression',
        artist: '',
        bpm: 120,
        sections: [{ id: 'verse', name: 'Verse', progression: 'C Em G' }],
      },
      {
        id: 'other-song',
        title: 'Other song',
        artist: '',
        bpm: 120,
        sections: [{ id: 'verse', name: 'Verse', progression: 'F G' }],
      },
    ]),
  );
  window.sessionStorage.setItem(
    'breezypiano-navigation',
    JSON.stringify({
      activeView: 'songs',
      selectedSongId: 'regression-song',
      settingsReturnView: 'songs',
    }),
  );
  const { container } = render(<ChordExplorer />);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
  fireEvent.click(screen.getByRole('button', { name: 'Play song' }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(4100);
  });

  act(() => {
    for (const code of ['KeyA', 'KeyD', 'KeyG'])
      fireEvent.keyDown(window, { code, altKey: true });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
  fireEvent.click(screen.getByRole('button', { name: 'Other song' }));
  act(() => {
    for (const code of ['KeyA', 'KeyD', 'KeyG'])
      fireEvent.keyUp(window, { code, altKey: true });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
  fireEvent.click(screen.getByRole('button', { name: 'Guide regression' }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });

  act(() => {
    for (const code of ['KeyD', 'KeyG', 'KeyJ'])
      fireEvent.keyDown(window, { code, altKey: true });
  });
  await act(async () => {
    await vi.advanceTimersByTimeAsync(100);
  });
  const finalChord = [
    ...container.querySelectorAll<HTMLButtonElement>('[data-lane-item] button'),
  ].find((button) => button.textContent?.trim() === 'G');
  expect(finalChord?.className).toContain('border-amber-200');
});

const renderDragSong = async (rightGroup = false, rowBreaks = false) => {
  vi.useFakeTimers();
  Object.defineProperty(HTMLElement.prototype, 'animate', {
    configurable: true,
    value: vi.fn(() => ({ cancel: vi.fn(), finished: Promise.resolve() })),
  });
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  window.localStorage.setItem('breezypiano-songs', JSON.stringify([{
    id: 'drag-song', title: 'Drag regression', artist: '', bpm: 120,
    sections: [
      { id: 'verse', name: 'Verse', progression: 'C G Am F Dm Em', chordRowBreaks: rowBreaks ? [3] : undefined, chordGroups: { left: [4, 5], right: rightGroup ? [2, 3] : [] } },
      { id: 'chorus', name: 'Chorus', progression: 'D A Bm G', chordGroups: { left: [0, 1], right: [] } },
    ],
  }]));
  window.sessionStorage.setItem('breezypiano-navigation', JSON.stringify({ activeView: 'songs', selectedSongId: 'drag-song', settingsReturnView: 'songs' }));
  const { container } = render(<ChordExplorer />);
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  container.querySelectorAll<HTMLElement>('[data-lane-item]').forEach((element) => {
    const left = Number(element.dataset.chordIndex) * 100;
    element.getBoundingClientRect = () => ({ left, right: left + 80, top: 0, bottom: 40, width: 80, height: 40, x: left, y: 0, toJSON() {} });
  });
  return container;
};

it.each(['metaKey', 'ctrlKey'])('SONG-CHORD-ROW-013: %s and Enter split after the focused shard', async (modifier) => {
  const container = await renderDragSong();
  const previousChord = container.querySelector<HTMLButtonElement>('[data-section-id="verse"] [data-chord-index="0"] button')!;
  const chord = container.querySelector<HTMLButtonElement>('[data-section-id="verse"] [data-chord-index="1"] button')!;
  fireEvent.click(previousChord);
  chord.focus();
  fireEvent.keyDown(chord, { key: 'Enter', [modifier]: true });
  const nextChord = container.querySelector('[data-section-id="verse"] [data-chord-index="2"]')!;
  expect(chord.closest('[data-chord-row]')).not.toBe(nextChord.closest('[data-chord-row]'));
});

const dragData = () => ({ setData: vi.fn(), setDragImage: vi.fn(), effectAllowed: '' });
const dragOver = (target: Element, dataTransfer: ReturnType<typeof dragData>, clientX: number) => {
  const event = new MouseEvent('dragover', { bubbles: true, cancelable: true, clientX, clientY: 20 });
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  fireEvent(target, event);
};
const laneNames = (container: HTMLElement, section: string) => [...container.querySelectorAll(`[data-section-id="${section}"] [data-lane-item] button:not([data-duration-handle])`)].map((button) => button.textContent).filter(Boolean);

it('SONG-DND-046: dropping a grouped shard after its sibling commits the displayed order', async () => {
  const container = await renderDragSong();
  const dataTransfer = dragData();
  const source = container.querySelector('[data-section-id="verse"] [data-testid="left-hand-group"] [data-chord-index="4"]')!;
  const target = container.querySelector('[data-section-id="verse"] [data-testid="left-hand-group"] [data-chord-index="5"]')!;
  fireEvent.dragStart(source, { dataTransfer });
  dragOver(target, dataTransfer, 579);
  expect(source.isConnected, 'SONG-DND-048: preview preserves the native drag source').toBe(true);
  fireEvent.drop(target, { dataTransfer });
  expect(laneNames(container, 'verse')).toEqual(['C', 'G', 'Am', 'F', 'Em', 'Dm']);
});

it('SONG-DND-047: reordering one shard out of a group moves only that shard', async () => {
  const container = await renderDragSong();
  const dataTransfer = dragData();
  fireEvent.dragStart(container.querySelector('[data-section-id="verse"] [data-testid="left-hand-group"] [data-chord-index="4"]')!, { dataTransfer });
  const target = container.querySelector('[data-section-id="verse"] [data-chord-index="1"]')!;
  dragOver(target, dataTransfer, 179);
  fireEvent.drop(target, { dataTransfer });
  expect(laneNames(container, 'verse')).toEqual(['C', 'G', 'Dm', 'Am', 'F', 'Em']);
  expect(container.querySelector('[data-section-id="verse"] [data-testid="left-hand-group"]')).toBeNull();
});

it('SONG-DND-042: whole-group drop commits the previewed after position', async () => {
  const container = await renderDragSong();
  const dataTransfer = dragData();
  fireEvent.dragStart(container.querySelector('[data-section-id="verse"] [data-testid="left-hand-group"]')!, { dataTransfer });
  const target = container.querySelector('[data-section-id="verse"] [data-chord-index="1"]')!;
  dragOver(target, dataTransfer, 179);
  fireEvent.drop(target, { dataTransfer });
  expect(laneNames(container, 'verse')).toEqual(['C', 'G', 'Dm', 'Em', 'Am', 'F']);
});

it('SONG-DND-043: dropping a whole group in another section leaves both sections intact', async () => {
  const container = await renderDragSong();
  const before = [laneNames(container, 'verse'), laneNames(container, 'chorus')];
  const dataTransfer = dragData();
  fireEvent.dragStart(container.querySelector('[data-section-id="verse"] [data-testid="left-hand-group"]')!, { dataTransfer });
  const target = container.querySelector('[data-section-id="chorus"] [data-chord-index="2"]')!;
  dragOver(target, dataTransfer, 279);
  fireEvent.drop(target, { dataTransfer });
  expect([laneNames(container, 'verse'), laneNames(container, 'chorus')]).toEqual(before);
});

it('SONG-DND-042: dropping a whole group on a grouped shard commits its before preview', async () => {
  const container = await renderDragSong(true);
  const dataTransfer = dragData();
  fireEvent.dragStart(container.querySelector('[data-section-id="verse"] [data-testid="left-hand-group"]')!, { dataTransfer });
  const target = container.querySelector('[data-section-id="verse"] [data-testid="right-hand-group"] [data-chord-index="2"]')!;
  dragOver(target, dataTransfer, 201);
  fireEvent.drop(target, { dataTransfer });
  expect(laneNames(container, 'verse')).toEqual(['C', 'G', 'Dm', 'Em', 'Am', 'F']);
});

it('SONG-DND-042: whole-group reorder keeps moved members on the same chord row', async () => {
  const container = await renderDragSong(true, true);
  const dataTransfer = dragData();
  fireEvent.dragStart(container.querySelector('[data-section-id="verse"] [data-testid="left-hand-group"]')!, { dataTransfer });
  const target = container.querySelector('[data-section-id="verse"] [data-testid="right-hand-group"] [data-chord-index="2"]')!;
  dragOver(target, dataTransfer, 201);
  fireEvent.drop(target, { dataTransfer });
  const movedGroup = container.querySelector('[data-section-id="verse"] [data-testid="left-hand-group"]')!;
  const movedMembers = [...movedGroup.querySelectorAll('[data-chord-index]')];
  expect(movedMembers).toHaveLength(2);
  expect(movedMembers[0]?.closest('[data-chord-row]')).toBe(movedMembers[1]?.closest('[data-chord-row]'));
});

it.each([
  '[data-section-id="verse"] > [data-chord-lane] [data-chord-index="0"]',
  '[data-section-id="verse"] [data-testid="left-hand-group"]',
])('SONG-DND-045: drag image preserves the complete shard or group at its rendered size (%s)', async (selector) => {
  const container = await renderDragSong();
  const source = container.querySelector<HTMLElement>(selector)!;
  const label = source.querySelector<HTMLElement>('button')!;
  label.style.backgroundColor = 'rgb(240, 244, 246)';
  label.style.color = 'rgb(24, 32, 40)';
  label.style.borderRadius = '12px';
  const bounds = source.getBoundingClientRect();
  const dataTransfer = dragData();
  const event = new MouseEvent('dragstart', { bubbles: true, cancelable: true, clientX: bounds.left + 13, clientY: bounds.top + 7 });
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  fireEvent(source, event);
  const [image, offsetX, offsetY] = dataTransfer.setDragImage.mock.calls[0]!;
  expect(image).not.toBe(source);
  expect(image.style.width).toBe(`${bounds.width}px`);
  expect(image.style.height).toBe(`${bounds.height}px`);
  expect([offsetX, offsetY]).toEqual([13, 7]);
  expect(image.querySelectorAll('[data-duration-handle]')).toHaveLength(source.querySelectorAll('[data-duration-handle]').length);
  const imageLabel = image.querySelector('button');
  expect(imageLabel?.textContent).toBe(label.textContent);
  expect(imageLabel?.style.backgroundColor).toBe(label.style.backgroundColor);
  expect(imageLabel?.style.color).toBe(label.style.color);
  expect(imageLabel?.style.borderRadius).toBe(label.style.borderRadius);
  expect(image.getAttribute('aria-hidden')).toBe('true');
  fireEvent.dragEnd(source);
  expect(image.isConnected).toBe(false);
});


it('NAV-SONG-GROUP-001/002: songs can leave an entirely grouped library and the empty group remains', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  window.localStorage.setItem('breezypiano-songs', JSON.stringify(['a', 'b'].map((id) => ({ id, title: `Song ${id}`, artist: '', bpm: 120, sections: [] }))));
  window.localStorage.setItem('breezypiano-song-groups', JSON.stringify([{ id: 'group', name: 'Practice group', songIds: ['a', 'b'] }]));
  const { container } = render(<ChordExplorer />);
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  const sidebar = container.querySelector('[data-testid="sidebar"]')!;
  const heading = screen.getByText('Songs');
  for (const [title, destination] of [['Song a', heading], ['Song b', screen.getByLabelText('Ungroup songs')]] as const) {
    fireEvent.dragStart(screen.getByRole('button', { name: title }).parentElement!);
    fireEvent.dragOver(destination);
    fireEvent.drop(destination);
  }
  expect(sidebar.textContent).toContain('Practice group');
  expect(JSON.parse(window.localStorage.getItem('breezypiano-song-groups')!)[0].songIds).toEqual([]);
});


it('NAV-SONG-GROUP-004: rename selects the name and saves on blur', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  window.localStorage.setItem('breezypiano-songs', JSON.stringify([{ id: 'a', title: 'Song a', artist: '', bpm: 120, sections: [] }]));
  window.localStorage.setItem('breezypiano-song-groups', JSON.stringify([{ id: 'group', name: 'Practice group', songIds: ['a'] }]));
  render(<ChordExplorer />);
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  fireEvent.click(screen.getByRole('button', { name: 'Rename Practice group' }));
  const input = screen.getByRole('textbox', { name: 'Rename Practice group' }) as HTMLInputElement;
  expect(document.activeElement).toBe(input);
  expect([input.selectionStart, input.selectionEnd]).toEqual([0, input.value.length]);
  fireEvent.change(input, { target: { value: 'Favorites' } });
  fireEvent.blur(input);
  expect(screen.getByText('Favorites')).toBeTruthy();
});


it('NAV-SONG-GROUP-005: songs reorder before and after any group member', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  window.localStorage.setItem('breezypiano-songs', JSON.stringify(['a', 'b', 'c', 'd'].map((id) => ({ id, title: `Song ${id}`, artist: '', bpm: 120, sections: [] }))));
  window.localStorage.setItem('breezypiano-song-groups', JSON.stringify([{ id: 'group', name: 'Practice group', songIds: ['a', 'b', 'c', 'd'] }]));
  render(<ChordExplorer />);
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  const drop = (source: string, target: string, y: number) => {
    const from = screen.getByRole('button', { name: `Song ${source}` }).parentElement!;
    const to = screen.getByRole('button', { name: `Song ${target}` }).parentElement!;
    vi.spyOn(to, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 40, height: 40 } as DOMRect);
    fireEvent.dragStart(from);
    fireEvent(to, new MouseEvent('dragover', { bubbles: true, cancelable: true, clientY: y }));
    expect(to.className).toContain(y < 20 ? 'after:-top-px' : 'after:-bottom-px');
    fireEvent(to, new MouseEvent('drop', { bubbles: true, cancelable: true, clientY: y }));
  };
  const order = () => JSON.parse(window.localStorage.getItem('breezypiano-song-groups')!)[0].songIds;
  drop('d', 'b', 5);
  expect(order()).toEqual(['a', 'd', 'b', 'c']);
  drop('a', 'b', 35);
  expect(order()).toEqual(['d', 'b', 'a', 'c']);
});


it('NAV-SONG-GROUP-005: inserts ungrouped and other-group songs at the indicated position', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  window.localStorage.setItem('breezypiano-songs', JSON.stringify(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, title: `Song ${id}`, artist: '', bpm: 120, sections: [] }))));
  window.localStorage.setItem('breezypiano-song-groups', JSON.stringify([{ id: 'target', name: 'Target', songIds: ['a', 'b', 'c'] }, { id: 'source', name: 'Source', songIds: ['d', 'e'] }]));
  render(<ChordExplorer />);
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  const drop = (source: string, target: string, y: number) => {
    const from = screen.getByRole('button', { name: `Song ${source}` }).parentElement!;
    const to = screen.getByRole('button', { name: `Song ${target}` }).parentElement!;
    vi.spyOn(to, 'getBoundingClientRect').mockReturnValue({ top: 0, height: 40 } as DOMRect);
    fireEvent.dragStart(from);
    fireEvent(to, new MouseEvent('dragover', { bubbles: true, cancelable: true, clientY: y }));
    expect(to.className).toContain(y < 20 ? 'after:-top-px' : 'after:-bottom-px');
    fireEvent(to, new MouseEvent('drop', { bubbles: true, cancelable: true, clientY: y }));
  };
  drop('d', 'b', 5);
  const groups = () => JSON.parse(window.localStorage.getItem('breezypiano-song-groups')!);
  expect(groups()[0].songIds).toEqual(['a', 'd', 'b', 'c']);
  expect(groups()[1].songIds).toEqual(['e']);
  drop('f', 'b', 35);
  expect(groups()[0].songIds).toEqual(['a', 'd', 'b', 'f', 'c']);
  drop('e', 'b', 35);
  expect(groups()[0].songIds).toEqual(['a', 'd', 'b', 'e', 'f', 'c']);
  expect(groups()[1].songIds).toEqual([]);
});


it('NAV-SONG-GROUP-008/009: orders ungrouped songs and groups only on center drop', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  window.localStorage.setItem('breezypiano-songs', JSON.stringify(['a', 'b', 'c', 'd'].map((id) => ({ id, title: `Song ${id}`, artist: '', bpm: 120, sections: [] }))));
  window.localStorage.setItem('breezypiano-song-groups', JSON.stringify([{ id: 'group', name: 'Group', songIds: ['d'] }]));
  render(<ChordExplorer />);
  await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  const drop = (source: string, target: string, y: number) => {
    const from = screen.getByRole('button', { name: `Song ${source}` }).parentElement!;
    const to = screen.getByRole('button', { name: `Song ${target}` }).parentElement!;
    vi.spyOn(to, 'getBoundingClientRect').mockReturnValue({ top: 0, height: 40 } as DOMRect);
    fireEvent.dragStart(from);
    fireEvent(to, new MouseEvent('dragover', { bubbles: true, cancelable: true, clientY: y }));
    fireEvent(to, new MouseEvent('drop', { bubbles: true, cancelable: true, clientY: y }));
  };
  const songs = () => JSON.parse(window.localStorage.getItem('breezypiano-songs')!).map((song: { id: string }) => song.id);
  const groups = () => JSON.parse(window.localStorage.getItem('breezypiano-song-groups')!);
  drop('c', 'a', 3);
  expect(songs()).toEqual(['c', 'a', 'b', 'd']);
  expect(groups()).toHaveLength(1);
  drop('d', 'a', 37);
  expect(songs()).toEqual(['c', 'a', 'd', 'b']);
  expect(groups()[0].songIds).toEqual([]);
  drop('d', 'b', 20);
  expect(groups().find((group: { songIds: string[] }) => group.songIds.includes('b')).songIds).toEqual(['b', 'd']);
  for (const song of ['b', 'd']) {
    fireEvent.dragStart(screen.getByRole('button', { name: `Song ${song}` }).parentElement!);
    fireEvent.drop(screen.getByText('Songs'));
  }
  drop('d', 'b', 20);
  const ids = groups().map((group: { id: string }) => group.id);
  expect(new Set(ids).size, 'NAV-SONG-GROUP-011: each recreated group has its own identity').toBe(ids.length);
});
