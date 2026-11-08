import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ChordExplorer } from '../components/chord-explorer';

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
