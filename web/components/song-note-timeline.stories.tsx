import type { Meta, StoryObj } from '@storybook/react-vite';
import { buildSongNoteTimeline } from '@/lib/song-note-timeline';
import { songPlaybackFrameAt } from '@/lib/song-playback';
import { GripVertical, Minus, Plus, Volume2 } from 'lucide-react';
import { SongStaffNotation } from './song-note-timeline';
import { PianoKeyboard } from './piano-keyboard';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Card, CardContent, CardHeader } from './ui/card';

function SongsViewFrame({ children, bpm, sectionName, transposeOffset }: { children: React.ReactNode; bpm: number; sectionName: string; transposeOffset: number }) {
  return <main className="min-h-screen overflow-hidden bg-background text-foreground">
    <div className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_15%_0%,rgb(245_158_11/13%),transparent_38%),radial-gradient(circle_at_90%_15%,rgb(45_212_191/10%),transparent_32%)]" />
    <div className="relative flex min-h-screen">
      <aside aria-label="Songs sidebar" className="hidden w-64 shrink-0 border-r border-white/10 bg-card/40 p-6 lg:block">
        <p className="text-sm font-medium">BreezyPiano</p><p className="mt-8 text-sm text-muted-foreground">Songs</p>
      </aside>
      <div className="min-w-0 flex-1 pb-52 sm:pb-60 lg:h-screen lg:min-h-0 lg:overflow-y-auto">
        <header className="border-b border-white/8 bg-black/20 backdrop-blur-xl">
          <div className="flex items-center gap-3 px-5 py-4 sm:px-8">
            <div><h1 className="font-heading text-lg font-semibold tracking-tight">Notation sample</h1><p className="text-xs text-muted-foreground">By Storybook</p></div>
          </div>
        </header>
        <section aria-label="Song sections" className="mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 lg:py-12">
          <Card className="border-white/8 bg-card/80 shadow-xl backdrop-blur">
            <CardHeader className="pb-3">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div aria-label="Song transpose" className="flex items-center gap-1 rounded-lg border border-white/10 px-1 py-1 text-xs text-muted-foreground">
                  <span className="px-1.5 tabular-nums">Transpose {transposeOffset > 0 ? '+' : ''}{transposeOffset} · pc {((transposeOffset % 12) + 12) % 12}</span>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Transpose song down"><Minus /></Button>
                  <Button type="button" variant="ghost" size="icon-sm" aria-label="Transpose song up"><Plus /></Button>
                  <Button type="button" variant="ghost" size="sm" aria-label="Reset song transpose" disabled>Reset</Button>
                </div>
                <div aria-label="Song playback" className="flex items-center gap-2 rounded-lg border border-white/10 px-2 py-1.5 text-xs text-muted-foreground">
                  <label htmlFor="storybook-song-bpm" className="whitespace-nowrap">BPM</label>
                  <Input id="storybook-song-bpm" aria-label="Song BPM" type="number" min={40} max={240} step={1} value={bpm} readOnly className="h-7 w-16 border-white/10 bg-black/20 px-2 text-center tabular-nums" />
                  <Button type="button" variant="outline" size="sm" aria-label="Play song">Play</Button>
                </div>
                <nav aria-label="Song visual mode" className="flex shrink-0 items-center gap-1">
                  <Button type="button" variant="outline" size="sm" aria-label="Show chords">Chords</Button>
                  <Button type="button" variant="default" size="sm" aria-label="Show classical notes" aria-pressed="true">Notes</Button>
                  <Button type="button" variant="outline" size="sm" aria-label="Show falling notes">Falling</Button>
                </nav>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 pt-0">
              <div className="flex items-center gap-1 pb-1">
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Reorder ${sectionName}`}><GripVertical /></Button>
                <Input aria-label={`${sectionName} name`} value={sectionName} readOnly className="h-8 border-transparent bg-transparent px-2 text-sm font-medium" />
                <Button type="button" variant="ghost" size="icon-sm" aria-label={`Play ${sectionName} chords`}><Volume2 /></Button>
              </div>
              {children}
            </CardContent>
          </Card>
        </section>
      </div>
      <div aria-label="Bottom piano keyboard" className="fixed inset-x-0 bottom-0 z-50 border-t border-teal-300/20 bg-zinc-950/95 p-3 shadow-xl">
        <PianoKeyboard activeNotes={[]} fitToWidth ariaLabel="Global piano keyboard" className="h-24" />
      </div>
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
  render: (args) => <SongsViewFrame bpm={args.song.bpm ?? 100} sectionName={args.section.name ?? 'Section'} transposeOffset={args.song.transposeOffset ?? 0}><SongStaffNotation {...args} /></SongsViewFrame>,
  args: { song, section: song.sections[0] },
} satisfies Meta<typeof SongStaffNotation>;

export default meta;
type Story = StoryObj<typeof meta>;

export const ClassicalScore: Story = {};

const simultaneousChordSection = {
  id: 'simultaneous-chord',
  name: 'Verse',
  progression: 'C',
  noteEvents: [
    { id: 'c4', pitch: 60, start: 0, duration: 2, hand: 'right' as const },
    { id: 'e4', pitch: 64, start: 0, duration: 2, hand: 'right' as const },
    { id: 'g4', pitch: 67, start: 0, duration: 2, hand: 'right' as const },
  ],
};

export const SimultaneousChord: Story = {
  args: {
    song: { bpm: 84, sections: [simultaneousChordSection] },
    section: simultaneousChordSection,
  },
};

export const EmptySection: Story = {
  args: {
    song: { bpm: 100, sections: [{ id: 'empty', name: 'Verse', progression: '', noteEvents: [] }] },
    section: { id: 'empty', name: 'Verse', progression: '', noteEvents: [] },
  },
};

export const SharedPlaybackCursor: Story = {
  args: { playbackFrame: songPlaybackFrameAt(buildSongNoteTimeline(song), 800) },
};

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
