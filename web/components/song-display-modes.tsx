'use client';

import { useEffect, useRef, useState } from 'react';
import { ListMusic, Music2, Waves } from 'lucide-react';

import { cn } from '@/lib/utils';

export type SongDisplayMode = 'chords' | 'notes' | 'falling-notes';
export type FallingNotesState = 'idle' | 'approaching' | 'hitting';

type SongDisplayModesProps = {
  activeMode?: SongDisplayMode;
  onModeChange?: (mode: SongDisplayMode) => void;
  playedNotes?: number[];
  fallingNotesState?: FallingNotesState;
};

const modes = [
  { id: 'chords', label: 'Chords', icon: Music2 },
  { id: 'notes', label: 'Classic notes', icon: ListMusic },
  { id: 'falling-notes', label: 'Falling notes', icon: Waves },
] as const satisfies ReadonlyArray<{ id: SongDisplayMode; label: string; icon: typeof Music2 }>;

const fallingNotes = [
  { pitch: 'C4', midi: 60, start: 260, duration: 620, hand: 'left' },
  { pitch: 'E4', midi: 64, start: 980, duration: 520, hand: 'left' },
  { pitch: 'G4', midi: 67, start: 220, duration: 880, hand: 'right' },
  { pitch: 'C#4', midi: 61, start: 1180, duration: 360, hand: 'right' },
  { pitch: 'C5', midi: 72, start: 760, duration: 420, hand: 'right' },
  { pitch: 'E5', midi: 76, start: 420, duration: 720, hand: 'right' },
];

const allMidi = Array.from({ length: 88 }, (_, index) => 21 + index);
const allWhiteMidi = allMidi.filter((midi) => ![1, 3, 6, 8, 10].includes(midi % 12));
const whiteKeyPosition = (midi: number) => allWhiteMidi.indexOf(midi) / allWhiteMidi.length * 100;
const keyWidth = 100 / allWhiteMidi.length;
const isBlackKey = (midi: number) => [1, 3, 6, 8, 10].includes(midi % 12);
const blackKeyWidth = keyWidth * 0.66;
const keyTopGeometry = (midi: number) => {
  if (isBlackKey(midi)) return { left: whiteKeyPosition(midi - 1) + keyWidth - blackKeyWidth / 2, width: blackKeyWidth };
  const leftInset = isBlackKey(midi - 1) ? blackKeyWidth / 2 : 0;
  const rightInset = isBlackKey(midi + 1) ? blackKeyWidth / 2 : 0;
  return { left: whiteKeyPosition(midi) + leftInset, width: keyWidth - leftInset - rightInset };
};
const pianoCanvas = 'min-w-[1400px] sm:min-w-[2200px]';

export function SongDisplayModes({ activeMode, onModeChange, playedNotes = [64], fallingNotesState = 'idle' }: SongDisplayModesProps) {
  const [internalMode, setInternalMode] = useState<SongDisplayMode>(activeMode ?? 'chords');
  const mode = activeMode ?? internalMode;
  const selectMode = (nextMode: SongDisplayMode) => {
    setInternalMode(nextMode);
    onModeChange?.(nextMode);
  };

  return (
    <section aria-label="Song display" className="mx-auto w-full max-w-6xl overflow-hidden rounded-3xl border border-white/10 bg-[#111214] text-stone-100 shadow-[0_30px_80px_rgb(0_0_0/45%)]">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/8 px-5 py-4 sm:px-8 sm:py-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-[0.18em] text-stone-400"><span className="size-2 rounded-full bg-amber-300 shadow-[0_0_10px_rgb(251_191_36/60%)]" /> Now practicing</div>
          <h2 className="mt-1 font-heading text-2xl tracking-tight">Moonlit practice</h2>
        </div>
        <div aria-label="Song display modes" className="flex items-center gap-1 rounded-2xl border border-white/10 bg-black/20 p-1.5">
          {modes.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-label={label}
              aria-pressed={mode === id}
              title={label}
              onClick={() => selectMode(id)}
              className={cn(
                'flex size-11 items-center justify-center rounded-xl text-stone-500 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300',
                mode === id && 'bg-teal-300/15 text-teal-100 shadow-[inset_0_0_0_1px_rgb(94_234_212/35%)]',
                mode !== id && 'hover:bg-white/10 hover:text-stone-200',
              )}
            >
              <Icon aria-hidden="true" className="size-5" />
              <span className="sr-only">{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={cn('bg-[radial-gradient(circle_at_50%_0%,rgb(45_212_191/8%),transparent_42%)] px-5 py-5 sm:px-8 sm:py-7', mode === 'falling-notes' && 'pb-0 sm:pb-0')}>
        {mode === 'chords' ? <ChordPreview /> : mode === 'notes' ? <ClassicNotesPreview /> : <FallingNotesPreview playedNotes={playedNotes} state={fallingNotesState} />}
      </div>

      <div className={cn('border-t border-white/8 bg-black/20 px-5 py-4 sm:px-8 sm:py-5', mode === 'falling-notes' && 'border-t-0 bg-transparent px-0 py-0 sm:px-0 sm:py-0')}>
        <KeyboardPreview playedNotes={playedNotes} attached={mode === 'falling-notes'} />
      </div>
    </section>
  );
}

function ChordPreview() {
  return <div className="flex min-h-80 items-center justify-center rounded-2xl border border-white/8 bg-black/15"><div className="flex flex-wrap justify-center gap-3"><span className="rounded-2xl border border-amber-300/50 bg-amber-300/15 px-7 py-5 font-heading text-2xl text-amber-100 shadow-[0_10px_30px_rgb(245_158_11/12%)]">C</span><span className="rounded-2xl border border-white/12 bg-white/5 px-7 py-5 font-heading text-2xl">Am</span><span className="rounded-2xl border border-white/12 bg-white/5 px-7 py-5 font-heading text-2xl">F</span><span className="rounded-2xl border border-white/12 bg-white/5 px-7 py-5 font-heading text-2xl">G</span></div></div>;
}

function ClassicNotesPreview() {
  return <div aria-label="Classic notes preview" className="relative space-y-10 rounded-2xl border border-white/8 bg-black/15 px-5 py-8 sm:px-20"><span className="absolute left-5 top-5 rounded-full bg-white/5 px-2.5 py-1 text-[10px] font-medium uppercase tracking-widest text-stone-400">4 / 4 · C major</span><Staff label="Right hand" notes={['C5', 'E5', 'G5', 'E5']} /><Staff label="Left hand" notes={['C3', 'G3', 'C3', 'G3']} /></div>;
}

function Staff({ label, notes }: { label: string; notes: string[] }) {
  return <div className="relative border-y border-stone-400/40 py-6"><span className="absolute -top-3 left-0 bg-[#111214] px-2 text-[10px] font-medium uppercase tracking-widest text-stone-300">{label}</span><div className="space-y-2">{[0, 1, 2, 3, 4].map((line) => <div key={line} className="h-px bg-stone-400/35" />)}</div><div className="absolute inset-x-8 top-1/2 flex -translate-y-1/2 justify-between">{notes.map((note, index) => <span key={`${note}-${index}`} className={cn('relative size-5 -rotate-12 rounded-full bg-amber-200 shadow-[0_0_16px_rgb(251_191_36/35%)]', index === 1 && 'bg-teal-200 shadow-[0_0_16px_rgb(45_212_191/35%)]')}><span className="absolute -top-8 left-1/2 h-10 w-px -translate-x-1/2 bg-stone-300/80" /></span>)}</div></div>;
}

function FallingNotesPreview({ playedNotes, state }: { playedNotes: number[]; state: FallingNotesState }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollLeft = 450; }, []);
  return <div aria-label="Falling notes preview" className="relative space-y-3 overflow-hidden rounded-2xl border border-white/8 bg-black/15 p-3 pb-0 pt-10 sm:space-y-4 sm:p-5 sm:pb-0 sm:pt-11"><div className="absolute inset-x-5 top-4 flex justify-between text-[10px] font-medium uppercase tracking-[0.2em] text-stone-500"><span>Earlier</span><span>{state === 'hitting' ? 'Playing now' : state === 'approaching' ? 'Next beat' : 'Next beat'}</span></div><section ref={scrollRef} aria-label="Falling notes timeline" className="overflow-x-auto"><button type="button" aria-label="Focus falling notes timeline" className="sr-only" /><div className={cn('relative space-y-3 sm:space-y-4', pianoCanvas)}><FallingLane label="Left hand" notes={fallingNotes.filter((note) => note.hand === 'left')} playedNotes={playedNotes} state={state} /><FallingLane label="Right hand" notes={fallingNotes.filter((note) => note.hand === 'right')} playedNotes={playedNotes} state={state} /><div className="pointer-events-none absolute inset-x-0 bottom-5 border-b border-white/70 shadow-[0_0_18px_rgb(255_255_255/60%)]" /></div></section></div>;
}

function FallingLane({ label, notes, playedNotes, state }: { label: string; notes: typeof fallingNotes; playedNotes: number[]; state: FallingNotesState }) {
  return <div aria-label={`${label} lane`} className={cn('relative h-36 overflow-hidden rounded-xl border bg-[linear-gradient(to_bottom,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[size:100%_36px] sm:h-44', label === 'Left hand' ? 'border-teal-300/25' : 'border-amber-300/25')}><span className={cn('absolute left-3 top-3 z-10 rounded-full px-2.5 py-1 text-[10px] font-medium uppercase tracking-widest', label === 'Left hand' ? 'bg-teal-300/10 text-teal-100/80' : 'bg-amber-300/10 text-amber-100/80')}>{label}</span>{notes.map((note) => { const geometry = keyTopGeometry(note.midi); const stateStyle = state === 'idle' ? { top: note.start / 2400 * 100, height: note.duration / 2400 * 100 } : state === 'approaching' ? { top: label === 'Left hand' ? 62 : 66, height: 14 } : { top: label === 'Left hand' ? 72 : 74, height: label === 'Left hand' ? 28 : 26 }; return <span key={note.pitch} aria-label={`${note.pitch} falling note`} className={cn('absolute rounded-xl border bg-gradient-to-b from-amber-200/60 via-amber-300/85 to-white shadow-[0_0_16px_rgb(251_191_36/45%)]', label === 'Left hand' && 'from-teal-200/60 via-teal-300/85 to-white shadow-[0_0_16px_rgb(45_212_191/45%)]', playedNotes.includes(note.midi) && 'border-white bg-white text-teal-950 shadow-[0_0_28px_rgb(45_212_191/95%)]')} style={{ left: `${geometry.left}%`, top: `${stateStyle.top}%`, height: `${stateStyle.height}%`, width: `${geometry.width}%` }}><span className="absolute inset-x-0 bottom-1 text-center text-[9px] font-medium">{note.pitch}</span></span>; })}</div>;
}

function KeyboardPreview({ playedNotes, attached = false }: { playedNotes: number[]; attached?: boolean }) {
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (scrollRef.current) scrollRef.current.scrollLeft = 450; }, []);
  return <section ref={scrollRef} aria-label="Global piano keyboard preview" className={cn('overflow-x-auto rounded-xl border border-white/10 bg-zinc-950 p-1.5 shadow-[0_8px_30px_rgb(0_0_0/35%)]', attached && 'rounded-t-none border-t-0 p-0')}><button type="button" aria-label="Focus global piano keyboard" className="sr-only" /><div className={cn('relative flex h-24', pianoCanvas)}><div className="flex w-full gap-px">{allWhiteMidi.map((midi) => <span key={midi} className={cn('relative flex-1 rounded-b border border-stone-300 bg-gradient-to-b from-white to-stone-200', midi === 64 && playedNotes.includes(64) && 'from-amber-100 to-amber-400 shadow-[0_0_22px_rgb(245_158_11/90%)]')} />)}</div><div className="pointer-events-none absolute inset-x-0 top-0">{allMidi.filter(isBlackKey).map((midi) => <span key={midi} className="absolute h-14 -translate-x-1/2 rounded-b bg-gradient-to-b from-zinc-700 via-zinc-900 to-black shadow-lg" style={{ left: `${whiteKeyPosition(midi - 1) + keyWidth}%`, width: `${blackKeyWidth}%` }} />)}</div></div></section>;
}
