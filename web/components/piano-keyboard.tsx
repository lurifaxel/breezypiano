import { cn } from '@/lib/utils';

type PianoKeyboardProps = {
  activeNotes: number[];
  className?: string;
};

const startMidi = 48;
const endMidi = 84;
const isBlack = (midi: number) => [1, 3, 6, 8, 10].includes(midi % 12);
const allKeys = Array.from(
  { length: endMidi - startMidi + 1 },
  (_, index) => startMidi + index,
);
const whiteKeys = allKeys.filter((midi) => !isBlack(midi));
const blackKeys = allKeys.filter(isBlack);

export function PianoKeyboard({ activeNotes, className }: PianoKeyboardProps) {
  const activePitchClasses = new Set(activeNotes.map((midi) => midi % 12));

  return (
    <div
      aria-label="Piano keyboard"
      className={cn(
        'relative h-44 overflow-hidden rounded-xl border border-white/10 bg-zinc-950 p-1 shadow-[0_22px_55px_rgb(0_0_0/35%)] sm:h-52',
        className,
      )}
    >
      <div className="flex h-full gap-px">
        {whiteKeys.map((midi) => {
          const active = activePitchClasses.has(midi % 12);
          return (
            <span
              key={midi}
              data-active={active ? 'true' : undefined}
              data-midi={midi}
              className={cn(
                'relative flex-1 rounded-b-md border border-stone-300 bg-gradient-to-b from-white to-stone-100 transition-colors',
                active &&
                  'border-amber-300 bg-gradient-to-b from-amber-100 to-amber-400 shadow-[inset_0_-16px_24px_rgb(245_158_11/35%)]',
              )}
            >
              {midi === 60 ? (
                <small className="absolute inset-x-0 bottom-2 text-center text-[9px] font-semibold text-stone-500">
                  C4
                </small>
              ) : null}
            </span>
          );
        })}
      </div>

      {blackKeys.map((midi) => {
        const precedingWhiteCount = whiteKeys.filter((white) => white < midi).length;
        const left = (precedingWhiteCount / whiteKeys.length) * 100;
        const active = activePitchClasses.has(midi % 12);
        return (
          <span
            key={midi}
            data-active={active ? 'true' : undefined}
            data-midi={midi}
            className={cn(
              'absolute top-1 h-[61%] w-[2.7%] -translate-x-1/2 rounded-b-md border border-black bg-gradient-to-b from-zinc-700 via-zinc-900 to-black shadow-lg transition-colors',
              active &&
                'border-amber-200 bg-gradient-to-b from-amber-300 via-amber-500 to-amber-800 shadow-[0_0_22px_rgb(245_158_11/55%)]',
            )}
            style={{ left: `${left}%` }}
          />
        );
      })}
    </div>
  );
}
