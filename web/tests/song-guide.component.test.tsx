import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ChordExplorer } from '../components/chord-explorer';

vi.mock('../components/ai-coach', () => ({ AiCoach: () => null }));
vi.mock('../lib/supabase', () => ({ getSupabase: () => null }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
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
