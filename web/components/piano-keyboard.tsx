import { cn } from '@/lib/utils';

type PianoKeyboardProps = {
  activeNotes: number[];
  ariaLabel?: string;
  className?: string;
  interactive?: boolean;
  onToggleNote?: (midi: number) => void;
  showNoteNames?: boolean;
};

const startMidi = 48;
const endMidi = 72;
const isBlack = (midi: number) => [1, 3, 6, 8, 10].includes(midi % 12);
const allKeys = Array.from(
  { length: endMidi - startMidi + 1 },
  (_, index) => startMidi + index,
);
const whiteKeys = allKeys.filter((midi) => !isBlack(midi));
const blackKeys = allKeys.filter(isBlack);
const pitchNames = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
];
const noteLabel = (midi: number) =>
  `${pitchNames[midi % 12]}${Math.floor(midi / 12) - 1}`;

const centralActiveNotes = (activeNotes: number[]) => {
  // Keep octave-aware notes whenever possible. Re-centering every pitch class
  // made a root-position C chord render as G3-C4-E4, which looked inverted.
  const exactNotes = [...new Set(activeNotes.filter((midi) => allKeys.includes(midi)))];
  const representedPitchClasses = new Set(exactNotes.map((midi) => midi % 12));
  const pitchClasses = [...new Set(activeNotes.map((midi) => midi % 12))].filter(
    (pitchClass) => !representedPitchClasses.has(pitchClass),
  );
  const projectedNotes = pitchClasses.map((pitchClass) => {
    const candidates = allKeys.filter((midi) => midi % 12 === pitchClass);
    return candidates.reduce((closest, midi) =>
      Math.abs(midi - 60) < Math.abs(closest - 60) ? midi : closest,
    );
  });
  return [...exactNotes, ...projectedNotes];
};

export function PianoKeyboard({
  activeNotes,
  ariaLabel = 'Piano keyboard',
  className,
  interactive = false,
  onToggleNote,
  showNoteNames = true,
}: PianoKeyboardProps) {
  const centralNotes = centralActiveNotes(activeNotes);
  const isActive = (midi: number) =>
    interactive ? activeNotes.includes(midi) : centralNotes.includes(midi);

  return (
    <div
      aria-label={ariaLabel}
      className={cn(
        'relative h-40 overflow-hidden rounded-xl border border-white/10 bg-zinc-950 p-1 shadow-[0_22px_55px_rgb(0_0_0/35%)] sm:h-48',
        className,
      )}
    >
      <div className="flex h-full gap-px">
        {whiteKeys.map((midi) => {
          const active = isActive(midi);
          const content = showNoteNames ? (
            <small className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[10px] font-medium leading-none text-stone-500/80">
              {pitchNames[midi % 12]}
            </small>
          ) : null;
          const classNames = cn(
            'relative flex-1 rounded-b-sm border border-stone-300 bg-gradient-to-b from-white to-stone-100 transition-colors',
            interactive &&
              'cursor-pointer p-0 focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-teal-500',
            active &&
              'border-amber-300 bg-gradient-to-b from-amber-100 to-amber-400 shadow-[inset_0_-16px_24px_rgb(245_158_11/35%)]',
          );
          return interactive ? (
            <button
              key={midi}
              type="button"
              aria-label={noteLabel(midi)}
              aria-pressed={active}
              data-active={active ? 'true' : undefined}
              data-midi={midi}
              className={classNames}
              onClick={() => onToggleNote?.(midi)}
            >
              {content}
            </button>
          ) : (
            <span
              key={midi}
              data-active={active ? 'true' : undefined}
              data-midi={midi}
              className={classNames}
            >
              {content}
            </span>
          );
        })}
      </div>

      {blackKeys.map((midi) => {
        const precedingWhiteCount = whiteKeys.filter(
          (white) => white < midi,
        ).length;
        const left = (precedingWhiteCount / whiteKeys.length) * 100;
        const active = isActive(midi);
        const classNames = cn(
          'absolute top-1 z-10 h-[61%] w-[4.5%] -translate-x-1/2 rounded-b-sm border border-black bg-gradient-to-b from-zinc-700 via-zinc-900 to-black shadow-lg transition-colors',
          interactive &&
            'cursor-pointer p-0 focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300',
          active &&
            'border-amber-200 bg-gradient-to-b from-amber-300 via-amber-500 to-amber-800 shadow-[0_0_22px_rgb(245_158_11/55%)]',
        );
        const sharedProps = {
          'data-active': active ? ('true' as const) : undefined,
          'data-midi': midi,
          className: classNames,
          style: { left: `${left}%` },
        };
        const content = showNoteNames ? (
          <small className="pointer-events-none absolute inset-x-0 bottom-2 text-center text-[8px] font-medium leading-none text-zinc-400/80">
            {pitchNames[midi % 12]}
          </small>
        ) : null;
        return interactive ? (
          <button
            key={midi}
            type="button"
            aria-label={noteLabel(midi)}
            aria-pressed={active}
            onClick={() => onToggleNote?.(midi)}
            {...sharedProps}
          >
            {content}
          </button>
        ) : (
          <span key={midi} {...sharedProps}>
            {content}
          </span>
        );
      })}
    </div>
  );
}
