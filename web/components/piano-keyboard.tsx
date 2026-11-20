import { useEffect, useRef, type CSSProperties } from 'react';

import { cn } from '@/lib/utils';
import { visibleKeyboardNoteLabel } from '@/lib/keyboard-labels';
import { shouldRecenterKeyboard } from '@/lib/keyboard-navigation';
import { standardPianoWhiteKeyWidthClass } from '@/lib/piano-keyboard-layout';
import { blackPianoKeyHover, blackPianoKeyLabelHover, greyBlackPianoKeyHover, greyWhitePianoKeyHover, primaryPianoKeyHover, whitePianoKeyHover, whitePianoKeyLabelHover } from '@/lib/piano-key-hover-styles';

type PianoKeyboardProps = {
  activeNotes: number[];
  previewNotes?: number[];
  ariaLabel?: string;
  className?: string;
  centerActiveNotes?: boolean;
  centerPreviewNotesWithActive?: boolean;
  centerNotes?: number[];
  initialCenterNote?: number;
  fitToWidth?: boolean;
  interactive?: boolean;
  onScrollLeftChange?: (scrollLeft: number) => void;
  onToggleNote?: (midi: number) => void;
  hintNotes?: number[];
  guided?: boolean;
  playedNotes?: number[];
  playedNotesStrong?: boolean;
  scrollLeft?: number;
  showNoteNames?: boolean;
  zoom?: number;
};

// Standard piano range: A0 through C8.
const startMidi = 21;
const endMidi = 108;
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
  // Shift the complete voicing by octaves when needed. This preserves its
  // inversion, instead of projecting each pitch class independently.
  const uniqueNotes = [...new Set(activeNotes)].sort((a, b) => a - b);
  let shiftedNotes = uniqueNotes;
  while (
    shiftedNotes.length &&
    shiftedNotes.at(-1)! > endMidi &&
    shiftedNotes[0] - 12 >= startMidi
  ) {
    shiftedNotes = shiftedNotes.map((midi) => midi - 12);
  }
  while (
    shiftedNotes.length &&
    shiftedNotes[0] < startMidi &&
    shiftedNotes.at(-1)! + 12 <= endMidi
  ) {
    shiftedNotes = shiftedNotes.map((midi) => midi + 12);
  }
  if (shiftedNotes.every((midi) => allKeys.includes(midi))) return shiftedNotes;

  const pitchClasses = [...new Set(activeNotes.map((midi) => midi % 12))];
  const projectedNotes = pitchClasses.map((pitchClass) => {
    const candidates = allKeys.filter((midi) => midi % 12 === pitchClass);
    return candidates.reduce((closest, midi) =>
      Math.abs(midi - 60) < Math.abs(closest - 60) ? midi : closest,
    );
  });
  return [
    ...new Set([
      ...shiftedNotes.filter((midi) => allKeys.includes(midi)),
      ...projectedNotes,
    ]),
  ];
};

export function PianoKeyboard({
  activeNotes,
  previewNotes = [],
  ariaLabel = 'Piano keyboard',
  className,
  centerActiveNotes = true,
  centerPreviewNotesWithActive = false,
  centerNotes = [],
  initialCenterNote,
  fitToWidth = false,
  interactive = false,
  onScrollLeftChange,
  onToggleNote,
  hintNotes = [],
  guided = false,
  playedNotes = [],
  playedNotesStrong = false,
  scrollLeft,
  showNoteNames = true,
  zoom,
}: PianoKeyboardProps) {
  const scrollViewportRef = useRef<HTMLDivElement>(null);
  const hasCenteredRef = useRef(false);
  const lastRecenterAtRef = useRef(0);
  const centeredSongPitchRangeRef = useRef('');
  const centralNotes = centralActiveNotes(activeNotes);
  const centralPreviewNotes = centralActiveNotes(previewNotes);
  const isCenteringSongNotes = centerNotes.length > 0;
  const centeringNotes = isCenteringSongNotes ? centerNotes : centerActiveNotes ? centerPreviewNotesWithActive ? [...new Set([...activeNotes, ...previewNotes])] : activeNotes.length ? activeNotes : previewNotes : [];
  const centeringKey = centeringNotes.join(',');
  const isActive = (midi: number) =>
    interactive ? activeNotes.includes(midi) : centralNotes.includes(midi);

  useEffect(() => {
    const viewport = scrollViewportRef.current;
    if (!isCenteringSongNotes) centeredSongPitchRangeRef.current = '';
    const initialDefaultCenter = !hasCenteredRef.current && !isCenteringSongNotes && initialCenterNote !== undefined;
    if (!viewport || (!centeringNotes.length && !initialDefaultCenter) || (!centerActiveNotes && !isCenteringSongNotes && !initialDefaultCenter)) return;

    const frame = window.requestAnimationFrame(() => {
      const initialSongCentering = isCenteringSongNotes && centeredSongPitchRangeRef.current !== centeringKey;
      const isPreviewCentering = !isCenteringSongNotes && (!centerActiveNotes || (!activeNotes.length && !isCenteringSongNotes));
      const selector = initialDefaultCenter ? `[data-midi="${initialCenterNote}"]` : initialSongCentering ? '[data-center="true"]' : isCenteringSongNotes ? '[data-active="true"]' : isPreviewCentering ? '[data-preview="true"]' : centerPreviewNotesWithActive ? '[data-active="true"], [data-preview="true"]' : '[data-active="true"]';
      const activeElements = [...viewport.querySelectorAll<HTMLElement>(selector)];
      if (!activeElements.length) return;
      const activeBounds = activeElements.reduce((bounds, element) => {
        const rect = element.getBoundingClientRect();
        return { left: Math.min(bounds.left, rect.left), right: Math.max(bounds.right, rect.right) };
      }, { left: Infinity, right: -Infinity });
      const activeCenter = (activeBounds.left + activeBounds.right) / 2;
      const viewportCenter = viewport.getBoundingClientRect().left + viewport.clientWidth / 2;
      if (!initialSongCentering && !shouldRecenterKeyboard({
        hasCentered: hasCenteredRef.current,
        activeLeft: activeBounds.left,
        activeRight: activeBounds.right,
        viewportLeft: viewport.getBoundingClientRect().left,
        viewportWidth: viewport.clientWidth,
        now: performance.now(),
        lastRecenterAt: lastRecenterAtRef.current,
      })) return;
      const target = viewport.scrollLeft + activeCenter - viewportCenter;
      const maxScroll = viewport.scrollWidth - viewport.clientWidth;
      const left = Math.max(0, Math.min(target, maxScroll));
      if (hasCenteredRef.current) {
        if (typeof viewport.scrollTo === 'function') viewport.scrollTo({ left, behavior: 'smooth' });
        else viewport.scrollLeft = left;
      } else {
        if (typeof viewport.scrollTo === 'function') viewport.scrollTo({ left, behavior: 'instant' });
        else viewport.scrollLeft = left;
        onScrollLeftChange?.(left);
      }
      hasCenteredRef.current = true;
      if (initialSongCentering) centeredSongPitchRangeRef.current = centeringKey;
      lastRecenterAtRef.current = performance.now();
    });

    return () => window.cancelAnimationFrame(frame);
  }, [activeNotes, centerActiveNotes, centerPreviewNotesWithActive, centeringKey, centeringNotes.length, initialCenterNote, isCenteringSongNotes, onScrollLeftChange]);

  useEffect(() => {
    if (!scrollViewportRef.current || scrollLeft === undefined) return;
    scrollViewportRef.current.scrollLeft = scrollLeft;
  }, [scrollLeft]);

  return (
    <div
      aria-label={ariaLabel}
      style={zoom === undefined ? undefined : { '--piano-white-key-width': `calc(var(--base-piano-white-key-width) * ${zoom})`, '--piano-black-key-width': 'calc(var(--piano-white-key-width) * 0.66)', height: 'calc(var(--global-piano-base-height) * var(--global-piano-zoom))' } as CSSProperties}
      className={cn(
        'relative h-32 min-w-0 overflow-hidden rounded-xl border border-white/10 bg-zinc-950 shadow-[0_22px_55px_rgb(0_0_0/35%)] sm:h-48',
        className,
      )}
    >
      <div
        ref={scrollViewportRef}
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        role="application"
        aria-label={`${ariaLabel} scroll area`}
        onScroll={(event) => onScrollLeftChange?.(event.currentTarget.scrollLeft)}
        className={cn('h-full min-w-0 overflow-x-auto overscroll-x-contain [scrollbar-color:rgb(120_113_108/60%)_transparent] [scrollbar-width:thin] touch-pan-x', zoom === undefined ? 'scroll-smooth snap-x snap-proximity' : 'scroll-auto snap-none')}
      >
        <div style={zoom === undefined ? undefined : { width: 'calc(52 * var(--piano-white-key-width))', minWidth: 0 }} className={cn('relative box-border h-full', zoom === undefined ? 'p-1' : 'p-0', fitToWidth ? 'w-full' : 'min-w-[1400px] sm:min-w-[2200px]')}>
          <div className="flex h-full">
            {whiteKeys.map((midi) => {
              const active = isActive(midi);
              const preview = (centerActiveNotes ? centralPreviewNotes : previewNotes).includes(midi);
              const hint = hintNotes.includes(midi);
              const played = playedNotes.includes(midi);
              const center = centerNotes.includes(midi);
              const greyed = !active && (preview || (hint && guided) || played);
              const content = showNoteNames ? (
                <small style={zoom === undefined ? undefined : { fontSize: `${10 * zoom}px`, bottom: `${8 * zoom}px` }} className={cn('pointer-events-none absolute inset-x-0 bottom-2 text-center text-[10px] font-medium leading-none text-stone-500/80', whitePianoKeyLabelHover)}>
                  {visibleKeyboardNoteLabel(midi)}
                </small>
              ) : null;
              const classNames = cn(
        cn('group/piano-key relative rounded-b-[2px] border border-stone-300 bg-white bg-linear-to-b from-white to-stone-100 transition-none sm:rounded-b-[3px]', active ? primaryPianoKeyHover : greyed ? greyWhitePianoKeyHover : whitePianoKeyHover),
        fitToWidth ? 'min-w-0 flex-1' : `flex-none ${standardPianoWhiteKeyWidthClass}`,
                interactive &&
                  'cursor-pointer p-0 focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-[-3px] focus-visible:outline-teal-500',
                preview && !active &&
                  'bg-linear-to-b from-stone-100 to-stone-300/70',
                active &&
                  'border-amber-300 bg-linear-to-b from-amber-100 to-amber-400 shadow-[inset_0_-16px_24px_rgb(245_158_11/35%)]',
                hint && !active && (guided
                  ? 'bg-linear-to-b from-stone-100 to-stone-300/70'
                  : 'z-[1] border-yellow-300/85 ring-2 ring-inset ring-yellow-300/75 shadow-[inset_0_0_18px_rgb(253_224_71/12%)]'),
                played && !active &&
                  'bg-linear-to-b from-stone-200 to-stone-400/80',
                played &&
                  (playedNotesStrong
                    ? 'ring-2 ring-inset ring-[var(--app-key-played-ring)] shadow-[0_0_24px_var(--app-key-played-glow)]'
                    : 'ring-2 ring-inset ring-stone-400/80 shadow-[0_0_12px_rgb(168_162_158/28%)]'),
              );
              return interactive ? (
                <button
                  key={midi}
                  type="button"
                  aria-label={noteLabel(midi)}
                  aria-pressed={active}
                  data-active={active ? 'true' : undefined}
                  data-preview={preview ? 'true' : undefined}
                  data-center={center ? 'true' : undefined}
                  data-played={played ? 'true' : undefined}
                  data-played-strong={played && playedNotesStrong ? 'true' : undefined}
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
                data-preview={preview ? 'true' : undefined}
                data-center={center ? 'true' : undefined}
                data-played={played ? 'true' : undefined}
                data-played-strong={played && playedNotesStrong ? 'true' : undefined}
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
            const preview = (centerActiveNotes ? centralPreviewNotes : previewNotes).includes(midi);
            const hint = hintNotes.includes(midi);
            const played = playedNotes.includes(midi);
            const center = centerNotes.includes(midi);
            const greyed = !active && (preview || (hint && guided) || played);
            const classNames = cn(
              cn('group/piano-key absolute z-10 h-[61%] -translate-x-1/2 rounded-b-[2px] border border-black bg-linear-to-b from-zinc-700 via-zinc-900 to-black shadow-lg transition-none sm:rounded-b-[3px]', zoom === undefined ? 'top-1' : 'top-0', active ? primaryPianoKeyHover : greyed ? greyBlackPianoKeyHover : blackPianoKeyHover),
              interactive &&
                'cursor-pointer p-0 focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300',
              preview && !active &&
                'bg-linear-to-b from-stone-400 via-zinc-600 to-zinc-800',
              active &&
                'border-amber-200 bg-linear-to-b from-amber-300 via-amber-500 to-amber-800 shadow-[0_0_22px_rgb(245_158_11/55%)]',
              hint && !active && (guided
                ? 'bg-linear-to-b from-stone-400 via-zinc-600 to-zinc-800'
                : 'border-yellow-300/85 ring-2 ring-inset ring-yellow-300/75 shadow-[0_0_14px_rgb(253_224_71/16%)]'),
              played && !active &&
                'bg-linear-to-b from-stone-500/70 via-zinc-700/80 to-zinc-950/90',
              played &&
                (playedNotesStrong
                  ? 'ring-2 ring-inset ring-[var(--app-key-played-ring)] shadow-[0_0_22px_var(--app-key-played-glow)]'
                  : 'ring-2 ring-inset ring-stone-400/80 shadow-[0_0_10px_rgb(168_162_158/32%)]'),
            );
            const sharedProps = {
              'data-active': active ? ('true' as const) : undefined,
              'data-preview': preview ? ('true' as const) : undefined,
              'data-center': center ? ('true' as const) : undefined,
              'data-played': played ? ('true' as const) : undefined,
              'data-played-strong': played && playedNotesStrong ? ('true' as const) : undefined,
              'data-midi': midi,
              className: classNames,
              style: { left: `${left}%`, width: fitToWidth ? `${(0.66 / whiteKeys.length) * 100}%` : 'var(--piano-black-key-width)' },
            };
            const content = showNoteNames ? (
              <small style={zoom === undefined ? undefined : { fontSize: `${8 * zoom}px`, bottom: `${8 * zoom}px` }} className={cn('pointer-events-none absolute inset-x-0 bottom-2 text-center text-[8px] font-medium leading-none text-zinc-400/80', blackPianoKeyLabelHover)}>
                {visibleKeyboardNoteLabel(midi)}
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
      </div>
    </div>
  );
}
