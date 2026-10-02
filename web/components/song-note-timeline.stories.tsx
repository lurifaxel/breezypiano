import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import type { ComponentProps } from 'react';
import { buildSongNoteTimeline } from '@/lib/song-note-timeline';
import { songPlaybackEndMs, songPlaybackFrameAt } from '@/lib/song-playback';
import { GripVertical, Volume2 } from 'lucide-react';
import { SongStaffNotation } from './song-note-timeline';
import { PianoKeyboard } from './piano-keyboard';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Card, CardContent, CardHeader } from './ui/card';
import { SongPlaybackSettings } from './song-playback-settings';

function SongsViewFrame({ children, bpm, sectionName, transposeOffset, initialWaitForNotes = true, playedNotes = [], targetPitches = [], bpmDisabled = false }: { children: React.ReactNode; bpm: number; sectionName: string; transposeOffset: number; initialWaitForNotes?: boolean; playedNotes?: number[]; targetPitches?: number[]; bpmDisabled?: boolean }) {
  const [waitForNotes, setWaitForNotes] = useState(initialWaitForNotes);
  const [playing, setPlaying] = useState(false);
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
                <SongPlaybackSettings id="storybook-song-bpm" bpm={bpm} bpmDisabled={bpmDisabled} onBpmChange={() => undefined} canPlay playing={playing} onTogglePlay={() => setPlaying((value) => !value)} waitForNotes={waitForNotes} transposeOffset={transposeOffset} onToggleWaitForNotes={() => setWaitForNotes((value) => !value)} transposeLabel={`Transpose ${transposeOffset > 0 ? '+' : ''}${transposeOffset} · pc ${((transposeOffset % 12) + 12) % 12}`} onTranspose={() => undefined} />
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
        <div className="mb-2 rounded-lg border border-white/10 px-2 py-1.5 text-[10px] uppercase tracking-widest text-muted-foreground" aria-live="polite">{playedNotes.length ? `Playing ${playedNotes.map((note) => ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][note % 12] + (Math.floor(note / 12) - 1)).join(' ')}` : 'Ready'}</div>
        <PianoKeyboard activeNotes={playedNotes.filter((note) => targetPitches.includes(note))} playedNotes={playedNotes} hintNotes={targetPitches} ariaLabel="Global piano keyboard" className="h-24 sm:h-32 lg:h-36" />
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
  render: (args) => <SongsViewFrame bpm={args.song.bpm ?? 100} sectionName={args.section.name ?? 'Section'} transposeOffset={args.song.transposeOffset ?? 0} playedNotes={args.playedNotes} targetPitches={args.targetPitches}><SongStaffNotation {...args} /></SongsViewFrame>,
  args: { song, section: song.sections[0] },
} satisfies Meta<typeof SongStaffNotation>;

export default meta;
type Story = StoryObj<typeof meta>;

function LiveCountInStory({ args }: { args: ComponentProps<typeof SongStaffNotation> }) {
  const [countInStartedAt] = useState(() => Date.now() + 3000);
  return <SongsViewFrame bpm={args.song.bpm ?? 100} sectionName={args.section.name ?? 'Section'} transposeOffset={args.song.transposeOffset ?? 0} playedNotes={args.playedNotes} targetPitches={args.targetPitches} bpmDisabled>
    <SongStaffNotation {...args} countInStartedAt={countInStartedAt} />
  </SongsViewFrame>;
}

export const ClassicalScore: Story = {};

export const MixedDurationChord: Story = {
  args: {
    song: { bpm: 100, sections: [{ id: 'mixed', name: 'Mixed duration', progression: '', noteEvents: [
      { id: 'sustained-c', pitch: 60, start: 0, duration: 2, hand: 'right' },
      { id: 'quarter-e', pitch: 64, start: 0, duration: 1, hand: 'right' },
      { id: 'next-g', pitch: 67, start: 1, duration: 1, hand: 'right' },
    ] }] },
    section: { id: 'mixed', name: 'Mixed duration', progression: '', noteEvents: [
      { id: 'sustained-c', pitch: 60, start: 0, duration: 2, hand: 'right' },
      { id: 'quarter-e', pitch: 64, start: 0, duration: 1, hand: 'right' },
      { id: 'next-g', pitch: 67, start: 1, duration: 1, hand: 'right' },
    ] },
  },
};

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

export const CountInPlayhead: Story = {
  args: { guided: true, targetPitches: [72], playbackFrame: songPlaybackFrameAt(buildSongNoteTimeline(song), 0), countInDurationMs: 4800 },
  render: (args) => <LiveCountInStory args={args} />,
};

export const GuidedPlayback: Story = {
  args: { playing: true, guided: true, playedNotes: [72, 48], targetPitches: [72], targetStartMs: 0 },
};

export const PartialChordFeedback: Story = {
  args: { song: { bpm: 84, sections: [simultaneousChordSection] }, section: simultaneousChordSection, playedNotes: [60], targetPitches: [60, 64, 67], guided: true },
};

export const CompletedChordFeedback: Story = {
  args: { song: { bpm: 84, sections: [simultaneousChordSection] }, section: simultaneousChordSection, playedNotes: [60, 64, 67], targetPitches: [60, 64, 67], guided: true },
};

export const TempoFollowingPlayback: Story = {
  args: { playing: true, guided: true, playedNotes: [72], targetPitches: [72], playbackFrame: songPlaybackFrameAt(buildSongNoteTimeline(song), 800) },
  render: (args) => <SongsViewFrame bpm={args.song.bpm ?? 100} sectionName={args.section.name ?? 'Section'} transposeOffset={args.song.transposeOffset ?? 0} initialWaitForNotes={false} playedNotes={args.playedNotes} targetPitches={args.targetPitches}><SongStaffNotation {...args} /></SongsViewFrame>,
};

export const FinalBarPlayhead: Story = {
  args: {
    playing: true,
    playbackFrame: songPlaybackFrameAt(buildSongNoteTimeline(song), songPlaybackEndMs(buildSongNoteTimeline(song), song.bpm ?? 100) - 100),
  },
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
