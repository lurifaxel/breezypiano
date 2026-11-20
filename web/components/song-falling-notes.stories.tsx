import { useEffect, useMemo, useState, type ComponentProps, type CSSProperties } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, within } from 'storybook/test';
import { buildSongNoteTimeline } from '@/lib/song-note-timeline';
import { songPlaybackFrameAt } from '@/lib/song-playback';
import { PianoKeyboard } from './piano-keyboard';
import { SongNoteTimeline } from './song-note-timeline';

const song = {
  bpm: 96,
  sections: [{
    id: 'falling-verse',
    name: 'Verse',
    progression: '',
    noteEvents: [
      { id: 'bass-c', pitch: 36, start: 0, duration: 2, hand: 'left' as const },
      { id: 'bass-e', pitch: 40, start: 0, duration: 2, hand: 'left' as const },
      { id: 'bass-g-chord', pitch: 43, start: 0, duration: 2, hand: 'left' as const },
      { id: 'melody-c', pitch: 48, start: 0, duration: 1, hand: 'right' as const },
      { id: 'melody-e', pitch: 52, start: 1, duration: 1, hand: 'right' as const },
      { id: 'bass-g', pitch: 55, start: 2, duration: 2, hand: 'left' as const },
      { id: 'melody-g', pitch: 55, start: 2, duration: 1.5, hand: 'left' as const },
      { id: 'melody-a', pitch: 57, start: 3.5, duration: 0.5, hand: 'right' as const },
      { id: 'melody-c-high', pitch: 60, start: 4, duration: 2, hand: 'right' as const },
    ],
  }],
};

const defaultChordSong = { bpm: 96, sections: [{ id: 'default-chord', name: 'Chord', progression: 'C' }] };
const benchmarkSong = { bpm: 96, sections: [{ id: 'benchmark', name: 'Benchmark', progression: '', noteEvents: Array.from({ length: 120 }, (_, index) => ({ id: 'benchmark-' + index, pitch: 36 + index % 48, start: index / 2, duration: 0.45, hand: index % 2 ? 'right' as const : 'left' as const })) }] };
const countInSong = { bpm: 96, sections: [{ id: 'count-in-chord', progression: '', noteEvents: [
  { id: 'count-in-c', pitch: 24, start: 0, duration: 2, hand: 'left' as const },
  { id: 'count-in-e', pitch: 28, start: 0, duration: 2, hand: 'left' as const },
  { id: 'count-in-g', pitch: 31, start: 0, duration: 2, hand: 'left' as const },
] }] };

function FallingNotesFrame(props: ComponentProps<typeof SongNoteTimeline> & { pianoZoom?: number }) {
  const [keyboardScrollLeft, setKeyboardScrollLeft] = useState(0);
  const centerNotes = useMemo(() => [...new Set(buildSongNoteTimeline(props.song).map((note) => Math.max(21, Math.min(108, note.pitch))))], [props.song]);
  return <div data-app-shell style={props.pianoZoom === undefined ? undefined : { '--global-piano-zoom': props.pianoZoom } as CSSProperties} className="flex h-dvh flex-col overflow-hidden bg-background text-foreground">
    <header className="shrink-0 border-b border-white/8 bg-black/20 px-5 py-4 sm:px-8">
      <h1 className="font-heading text-lg font-semibold tracking-tight">Autumn practice</h1>
      <p className="text-xs text-muted-foreground">By Breezy Piano</p>
    </header>
    <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 pb-[calc(100dvh_-_283px)] sm:px-8 sm:pb-[calc(100dvh_-_227px)] lg:pb-[calc(100dvh_-_211px)]">
      <section className="rounded-xl border border-white/8 bg-card/80 shadow-xl backdrop-blur">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="rounded-lg border border-white/10 px-3 py-2 text-xs text-muted-foreground">Transpose 0 · pc 0</div>
          <div className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs text-muted-foreground"><span>BPM</span><strong>{props.song.bpm ?? 100}</strong><button type="button" className="rounded-md border border-white/15 px-3 py-1 text-foreground">Play</button></div>
          <div className="flex items-center gap-1 rounded-lg border border-white/10 p-1 text-xs"><span className="rounded bg-white/10 px-2 py-1 text-muted-foreground">Chords</span><span className="rounded bg-white/10 px-2 py-1 text-muted-foreground">Notes</span><span className="rounded bg-amber-300 px-2 py-1 font-medium text-zinc-950">Falling</span></div>
        </div>
      </section>
    </main>
    <div data-testid="global-keyboard-dock" className="fixed inset-x-0 bottom-0 z-50 border-t border-teal-300/20 bg-zinc-950 px-2 pt-2 pb-0 shadow-[0_-20px_60px_rgb(0_0_0/45%)] backdrop-blur-xl sm:px-3 sm:pt-3 sm:pb-0">
      <div className="pointer-events-none mb-2 flex items-baseline gap-2 rounded-md border border-white/10 bg-zinc-950/80 px-2 py-1 text-sm">
        <span className="text-[0.6rem] font-medium uppercase tracking-[0.14em] text-muted-foreground">Playing</span>
        <strong className="font-heading text-amber-200">C</strong>
      </div>
      <SongNoteTimeline {...props} keyboardAligned keyboardScrollLeft={keyboardScrollLeft} keyboardZoom={props.pianoZoom} />
      <PianoKeyboard
        zoom={props.pianoZoom}
        activeNotes={props.playedNotes ?? []}
        centerNotes={centerNotes}
        playedNotes={props.playedNotes}
        onScrollLeftChange={setKeyboardScrollLeft}
        scrollLeft={keyboardScrollLeft}
        ariaLabel="Global piano keyboard"
        className="h-24 rounded-lg sm:h-32 lg:h-36"
      />
    </div>
  </div>;
}

function LiveFallingNotesFrame(props: Omit<ComponentProps<typeof SongNoteTimeline>, 'playbackFrame'>) {
  const [cursorMs, setCursorMs] = useState(0);
  const occurrences = useMemo(() => buildSongNoteTimeline(props.song), [props.song]);
  const durationMs = Math.max(1, ...occurrences.map((note) => note.start + note.duration));
  useEffect(() => {
    let frame = 0;
    const startedAt = performance.now();
    const advance = (now: number) => {
      setCursorMs((now - startedAt) % durationMs);
      frame = requestAnimationFrame(advance);
    };
    frame = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(frame);
  }, [durationMs]);
  return <FallingNotesFrame {...props} guided playing playbackFrame={songPlaybackFrameAt(occurrences, cursorMs)} />;
}

const meta = {
  title: 'Songs/FallingNotes',
  component: SongNoteTimeline,
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
  args: { song, section: song.sections[0] },
  render: (args) => <FallingNotesFrame {...args} />,
} satisfies Meta<typeof SongNoteTimeline>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Resting: Story = {};

export const ZoomedPianoAlignment: Story = {
  render: (args) => <FallingNotesFrame {...args} pianoZoom={0.5} />,
  play: async ({ canvasElement }) => {
    const note = canvasElement.querySelector<HTMLElement>('[aria-label="Note C3"]')!;
    const key = canvasElement.querySelector<HTMLElement>('[data-midi="48"]')!;
    const center = (element: HTMLElement) => element.getBoundingClientRect().left + element.getBoundingClientRect().width / 2;
    await expect(Math.abs(center(note) - center(key)), 'GLOBAL-KEYBOARD-022: falling notes align with zoomed keys').toBeLessThan(3);
  },
};

export const NotesBeingPlayed: Story = {
  args: { playedNotes: [48, 55] },
};

export const MidChordCorrectlyPlayed: Story = {
  args: { playing: true, playedNotes: [36, 40, 43], playbackFrame: songPlaybackFrameAt(buildSongNoteTimeline(song), 625) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('song-note-timeline')).not.toHaveAttribute('data-count-in', 'true');
    for (const label of ['Note C2', 'Note E2', 'Note G2']) {
      const note = canvas.getByLabelText(label);
      await expect(note.isConnected).toBe(true);
      await expect(note).toHaveAttribute('data-note-contact', 'true');
      await expect(note).toHaveAttribute('data-note-active', 'true');
    }
    await expect(canvas.getByLabelText('Note C3')).not.toHaveAttribute('data-note-active', 'true');
    for (const pitch of [36, 40, 43]) {
      const key = canvasElement.querySelector(`[data-midi="${pitch}"]`);
      await expect(key).toHaveAttribute('data-played', 'true');
    }
  },
};

export const NoteAtKeyboardContact: Story = {
  args: {
    song: defaultChordSong,
    section: defaultChordSong.sections[0],
    playing: true,
    guided: true,
    playedNotes: [60, 64, 67],
    playbackFrame: songPlaybackFrameAt(buildSongNoteTimeline(defaultChordSong), 0),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const [label, pitch] of [['Note C4', 60], ['Note E4', 64], ['Note G4', 67]] as const) {
      const note = canvas.getByLabelText(label);
      await expect(note).toHaveAttribute('data-note-contact', 'true');
      await expect(note).toHaveAttribute('data-note-active', 'true');
      await expect(note.style.top).toBe('52%');
      await expect(note.style.height).toBe('48%');
      await expect(canvasElement.querySelector(`[data-midi="${pitch}"]`)).toHaveAttribute('data-played', 'true');
    }
  },
};

export const GuidedChordFallsThroughPiano: Story = {
  args: {
    song: defaultChordSong,
    section: defaultChordSong.sections[0],
    playing: true,
    guided: true,
    playedNotes: [60, 64, 67],
    playbackFrame: songPlaybackFrameAt(buildSongNoteTimeline(defaultChordSong), 600),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const timeline = canvas.getByTestId('song-note-timeline');
    await expect(timeline).toHaveAttribute('data-falls-through', 'true');
    for (const [label, pitch] of [['Note C4', 60], ['Note E4', 64], ['Note G4', 67]] as const) {
      const note = canvas.getByLabelText(label);
      const key = canvasElement.querySelector(`[data-midi="${pitch}"]`)!;
      await expect(note).toHaveAttribute('data-note-active', 'true');
      await expect(note.textContent).toBe('');
      await expect(note.style.top).toBe('76%');
      await expect(note.getBoundingClientRect().bottom).toBeGreaterThan(key.getBoundingClientRect().top);
    }
    for (const pitch of [60, 64, 67]) {
      await expect(canvasElement.querySelector(`[data-midi="${pitch}"]`)).toHaveAttribute('data-played', 'true');
    }
  },
};

export const GlobalChordCorrectlyPlayed: Story = {
  args: {
    song: defaultChordSong,
    section: undefined,
    playing: true,
    guided: true,
    playedNotes: [60, 64, 67],
    playbackFrame: songPlaybackFrameAt(buildSongNoteTimeline(defaultChordSong), 600),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const label of ['Note C4', 'Note E4', 'Note G4']) await expect(canvas.getByLabelText(label)).toHaveAttribute('data-note-active', 'true');
    await expect(getComputedStyle(canvas.getByTestId('global-keyboard-dock')).backgroundColor).toBe('rgb(9, 9, 11)');
    await expect(canvas.getByTestId('global-keyboard-dock').getBoundingClientRect().bottom).toBe(window.innerHeight);
  },
};

export const ChordDefaultLength: Story = {
  args: {
    song: defaultChordSong,
    section: defaultChordSong.sections[0],
    keyboardAligned: true,
    playing: true,
    playedNotes: [60, 64, 67],
    playbackFrame: songPlaybackFrameAt(buildSongNoteTimeline(defaultChordSong), 600),
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const label of ['Note C4', 'Note E4', 'Note G4']) {
      const note = canvas.getByLabelText(label);
      await expect(note).toHaveAttribute('data-note-active', 'true');
      await expect(note.style.height).toBe('48%');
    }
  },
};

export const FallingCountIn: Story = {
  args: { playing: true, guided: true, playbackFrame: songPlaybackFrameAt(buildSongNoteTimeline(countInSong), -1250), song: countInSong, section: countInSong.sections[0] },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByTestId('song-note-timeline')).toHaveAttribute('data-count-in', 'true');
    for (const label of ['Note C1', 'Note E1', 'Note G1']) await expect(canvas.getByLabelText(label).style.top).toBe('0%');
  },
};

export const ScrollableArrangement: Story = {
  args: { song: { ...song, sections: [{ ...song.sections[0]!, noteEvents: [...song.sections[0]!.noteEvents, { id: 'late-note', pitch: 31, start: 12, duration: 1, hand: 'right' as const }] }] }, section: undefined, keyboardAligned: true },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const timeline = canvas.getByRole('region', { name: 'Falling notes timeline' });
    await expect(timeline).toHaveAttribute('data-scrollable', 'true');
    await expect(timeline.scrollHeight).toBeGreaterThan(timeline.clientHeight);
    await expect(timeline.scrollTop).toBe(timeline.scrollHeight - timeline.clientHeight);
    const firstNote = canvas.getByLabelText('Note C2').getBoundingClientRect();
    await expect(Math.abs(firstNote.bottom - timeline.getBoundingClientRect().top)).toBeLessThanOrEqual(1);
    timeline.scrollTop = timeline.scrollHeight - timeline.clientHeight;
    const finalNote = canvas.getByLabelText('Note G1');
    await expect(timeline.getBoundingClientRect().bottom - finalNote.getBoundingClientRect().bottom).toBeGreaterThan(380);
  },
};

export const FallingSmoothnessScrollOnly: Story = {
  args: { song: benchmarkSong, section: undefined, keyboardAligned: true },
};

export const FallingSmoothnessScrollAndFall: Story = {
  args: { song: benchmarkSong, section: undefined, keyboardAligned: true, playing: true },
};

export const FallingSmoothnessPlayback: Story = {
  args: { song: benchmarkSong, section: undefined, keyboardAligned: true, playedNotes: [] },
  render: (args) => <LiveFallingNotesFrame {...args} />,
  play: async ({ canvasElement }) => {
    const renderedNotes = canvasElement.querySelectorAll('[aria-label^="Note "]');
    await expect(renderedNotes.length).toBeGreaterThan(0);
    await expect(renderedNotes.length).toBeLessThan(120);
  },
};

export const EmptySong: Story = {
  args: { song: { bpm: 96, sections: [] }, section: undefined },
};
