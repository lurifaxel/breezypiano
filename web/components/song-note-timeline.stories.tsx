import type { Meta, StoryObj } from '@storybook/react-vite';
import { buildSongNoteTimeline } from '@/lib/song-note-timeline';
import { songPlaybackFrameAt } from '@/lib/song-playback';
import { SongStaffNotation } from './song-note-timeline';
import { PianoKeyboard } from './piano-keyboard';

function SongsViewFrame({ children }: { children: React.ReactNode }) {
  return <main className="min-h-screen bg-background pb-44 text-foreground">
    <div className="flex min-h-screen">
      <aside aria-label="Songs sidebar" className="hidden w-64 shrink-0 border-r border-white/10 bg-card/40 p-6 lg:block">
        <p className="text-sm font-medium">BreezyPiano</p><p className="mt-8 text-sm text-muted-foreground">Songs</p>
      </aside>
      <div className="min-w-0 flex-1 px-5 py-8 sm:px-8">
      <div className="mx-auto w-full max-w-6xl">
      <p className="text-sm text-muted-foreground">Songs</p>
      <header className="mb-6 mt-2">
        <h1 className="text-2xl font-medium tracking-tight">Notation sample</h1>
      </header>
      <section aria-label="Song sections" className="rounded-xl border border-white/10 bg-card/80 p-5 shadow-xl">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium">Verse</h2>
          <div aria-label="Song playback controls" className="flex items-center gap-2 rounded-lg border border-white/10 px-2 py-1.5 text-xs text-muted-foreground"><span>BPM 84</span><span className="rounded bg-white/10 px-2 py-1">Play</span></div>
          <nav aria-label="Song display mode" className="flex items-center gap-1 rounded-lg border border-white/10 p-1 text-xs text-muted-foreground">
            <span className="rounded-md px-2 py-1">Chords</span>
            <span aria-current="page" className="rounded-md bg-primary px-2 py-1 text-primary-foreground">Notes</span>
            <span className="rounded-md px-2 py-1">Falling</span>
          </nav>
        </div>
        {children}
      </section>
      </div>
    </div>
    </div>
    <div aria-label="Bottom piano keyboard" className="fixed inset-x-0 bottom-0 z-50 border-t border-teal-300/20 bg-zinc-950/95 p-3 shadow-xl">
      <PianoKeyboard activeNotes={[]} fitToWidth ariaLabel="Global piano keyboard" className="h-24" />
    </div>
  </main>;
}

const song = {
  bpm: 84,
  sections: [
    {
      id: 'storybook-section',
      name: 'Verse',
      progression: '',
      noteEvents: [
        {
          id: 'right-1',
          pitch: 72,
          start: 0,
          duration: 1,
          hand: 'right' as const,
          velocity: 0.35,
        },
        {
          id: 'left-1',
          pitch: 48,
          start: 0,
          duration: 2,
          hand: 'left' as const,
        },
        {
          id: 'right-2',
          pitch: 76,
          start: 1,
          duration: 0.5,
          hand: 'right' as const,
        },
        {
          id: 'right-3',
          pitch: 79,
          start: 1.5,
          duration: 0.5,
          hand: 'right' as const,
        },
        {
          id: 'left-2',
          pitch: 52,
          start: 2,
          duration: 1,
          hand: 'left' as const,
        },
        {
          id: 'right-4',
          pitch: 74,
          start: 2,
          duration: 2,
          hand: 'right' as const,
        },
        {
          id: 'left-3',
          pitch: 55,
          start: 3,
          duration: 1,
          hand: 'left' as const,
        },
        {
          id: 'right-5',
          pitch: 72,
          start: 4,
          duration: 0.5,
          hand: 'right' as const,
        },
        {
          id: 'right-6',
          pitch: 74,
          start: 4.5,
          duration: 0.5,
          hand: 'right' as const,
        },
        {
          id: 'right-7',
          pitch: 76,
          start: 5,
          duration: 1,
          hand: 'right' as const,
        },
        {
          id: 'left-4',
          pitch: 48,
          start: 4,
          duration: 2,
          hand: 'left' as const,
        },
        {
          id: 'right-dotted',
          pitch: 81,
          start: 6,
          duration: 1.5,
          hand: 'right' as const,
        },
        {
          id: 'right-triplet-1',
          pitch: 76,
          start: 7.5,
          duration: 0.25,
          hand: 'right' as const,
        },
        {
          id: 'right-triplet-2',
          pitch: 77,
          start: 7.75,
          duration: 0.25,
          hand: 'right' as const,
        },
        {
          id: 'right-triplet-3',
          pitch: 79,
          start: 8,
          duration: 0.25,
          hand: 'right' as const,
        },
        {
          id: 'left-5',
          pitch: 52,
          start: 8,
          duration: 2,
          hand: 'left' as const,
        },
        {
          id: 'right-whole',
          pitch: 69,
          start: 8,
          duration: 4,
          hand: 'right' as const,
        },
        {
          id: 'right-ledger',
          pitch: 84,
          start: 9,
          duration: 1,
          hand: 'right' as const,
        },
      ],
    },
  ],
};

const meta = {
  title: 'Songs/Sheet Music',
  component: SongStaffNotation,
  parameters: { a11y: { test: 'error' }, layout: 'fullscreen' },
  render: (args) => <SongsViewFrame><SongStaffNotation {...args} /></SongsViewFrame>,
  args: { song, section: song.sections[0] },
} satisfies Meta<typeof SongStaffNotation>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ClassicalScore: Story = {};

export const EmptySection: Story = {
  args: {
    song: { bpm: 100, sections: [{ id: 'empty', name: 'Verse', progression: '', noteEvents: [] }] },
    section: { id: 'empty', name: 'Verse', progression: '', noteEvents: [] },
  },
};

export const SharedPlaybackCursor: Story = {
  args: { playbackFrame: songPlaybackFrameAt(buildSongNoteTimeline(song), 800) },
};

export const RepeatBarlines: Story = {
export const GuidedPlayback: Story = {
  args: { playing: true, guided: true, playedNotes: [72, 48] },
};

export const RepeatPassage: Story = {
  args: {
    song: {
      ...song,
      sections: [
        {
          ...song.sections[0],
          repeatRegions: [
            {
              id: 'repeat-verse',
              startMeasureIndex: 0,
              endMeasureIndex: 1,
              times: 4,
            },
          ],
        },
      ],
    },
    section: {
      ...song.sections[0],
      repeatRegions: [
        {
          id: 'repeat-verse',
          startMeasureIndex: 0,
          endMeasureIndex: 1,
          times: 4,
        },
      ],
    },
  },
};
