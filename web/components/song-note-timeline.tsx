'use client';

import { buildSongNoteTimeline, songSectionStartMs, type NoteTimelineSection, type NoteTimelineSong } from '@/lib/song-note-timeline';
import { songPlaybackOccurrenceId, songPlaybackSectionFrameAt, type SongPlaybackFrame } from '@/lib/song-playback';
import { VexFlowSongStaff } from './vexflow-song-staff';
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';

type SongNoteTimelineProps = {
  song: NoteTimelineSong;
  section?: NoteTimelineSection;
  playing?: boolean;
  guided?: boolean;
  playedNotes?: number[];
  playbackFrame?: SongPlaybackFrame;
  keyboardAligned?: boolean;
  keyboardScrollLeft?: number;
  keyboardZoom?: number;
  targetPitches?: number[];
  countInStartedAt?: number;
  countInDurationMs?: number;
  targetStartMs?: number;
};

const pianoStart = 21;
const pianoEnd = 108;
const blackPitchClasses = new Set([1, 3, 6, 8, 10]);
const EMPTY_PITCHES: number[] = [];
const whiteKeyIndex = (pitch: number) => Array.from({ length: pitch - pianoStart + 1 }, (_, index) => pianoStart + index).filter((midi) => !blackPitchClasses.has(midi % 12)).length;
const fallingKeyGeometry = (pitch: number) => {
  const whiteKeys = 52;
  const black = blackPitchClasses.has(pitch % 12);
  const width = black ? (0.66 / whiteKeys) * 100 : (1 / whiteKeys) * 100;
  const left = black ? (whiteKeyIndex(pitch) - 0.33) / whiteKeys * 100 : (whiteKeyIndex(pitch) - 1) / whiteKeys * 100;
  return { left, width };
};

const pitchLabel = (pitch: number) => {
  const names = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  return names[pitch % 12] + (Math.floor(pitch / 12) - 1);
};

export function SongNoteTimeline({ song, section, playing = false, guided = false, playedNotes = [], playbackFrame, keyboardAligned = false, keyboardScrollLeft = 0, keyboardZoom }: SongNoteTimelineProps) {
  const songNotes = useMemo(() => buildSongNoteTimeline(section ? { ...song, sections: song.sections.some((item) => item.id === section.id) ? song.sections : [section] } : song), [section, song]);
  const sectionStart = useMemo(() => section ? songSectionStartMs(song, section.id, songNotes) : 0, [section, song, songNotes]);
  const notes = useMemo(() => section ? songNotes.filter((note) => note.sectionId === section.id).map((note) => ({ ...note, start: note.start - sectionStart })) : songNotes, [section, sectionStart, songNotes]);
  const sectionEnd = useMemo(() => section ? Math.max(sectionStart, ...songNotes.filter((note) => note.sectionId === section.id).map((note) => note.start + note.duration)) : Math.max(0, ...songNotes.map((note) => note.start + note.duration)), [section, sectionStart, songNotes]);
  const sectionFrame = playbackFrame && section ? songPlaybackSectionFrameAt(notes, playbackFrame.cursorMs, sectionStart, sectionEnd) : undefined;
  const duration = useMemo(() => Math.max(1, ...notes.map((note) => note.start + note.duration)), [notes]);
  const fallWindowMs = 240000 / Math.max(1, song.bpm ?? 100);
  const scrollableNotes = keyboardAligned && !guided && playbackFrame === undefined;
  const fallsThrough = keyboardAligned && guided && playbackFrame !== undefined;
  const activeOccurrences = new Set((section ? sectionFrame?.active : playbackFrame?.active)?.map((note) => songPlaybackOccurrenceId(note)) ?? []);
  const visibleNotes = useMemo(() => fallsThrough && playbackFrame
    ? notes.filter((note) => note.start <= playbackFrame.cursorMs + fallWindowMs && note.start + note.duration >= playbackFrame.cursorMs - fallWindowMs)
    : notes, [fallsThrough, fallWindowMs, notes, playbackFrame]);
  const timelineRef = useRef<HTMLDivElement>(null);
  const [fallingRunwayPx, setFallingRunwayPx] = useState(384);
  const scrollHeightPx = (duration + fallWindowMs) / fallWindowMs * fallingRunwayPx;
  useLayoutEffect(() => {
    if (!scrollableNotes) return;
    const updateRunway = () => setFallingRunwayPx(timelineRef.current?.clientHeight || 384);
    updateRunway();
    window.addEventListener('resize', updateRunway);
    return () => window.removeEventListener('resize', updateRunway);
  }, [scrollableNotes]);
  useLayoutEffect(() => {
    if (scrollableNotes && timelineRef.current) timelineRef.current.scrollTop = timelineRef.current.scrollHeight - timelineRef.current.clientHeight;
  }, [scrollableNotes, song, section, fallingRunwayPx]);
  return <div ref={timelineRef} className={(keyboardAligned ? 'h-[calc(100dvh_-_27rem)] min-h-56 flex-none bg-zinc-950/70 sm:h-[calc(100dvh_-_26rem)] sm:min-h-64 lg:min-h-72' : 'mt-3 bg-zinc-950/70 py-3') + (scrollableNotes ? ' overflow-x-hidden overflow-y-auto' : fallsThrough ? ' overflow-x-clip overflow-y-visible' : ' overflow-hidden')} data-testid="song-note-timeline" data-guided={guided ? 'true' : 'false'} data-scrollable={scrollableNotes ? 'true' : undefined} data-falls-through={fallsThrough ? 'true' : undefined} data-cursor-ms={scrollableNotes ? undefined : playbackFrame?.cursorMs} data-count-in={!scrollableNotes && playbackFrame && playbackFrame.cursorMs < 0 ? 'true' : undefined} data-keyboard-aligned={keyboardAligned ? 'true' : 'false'} role={scrollableNotes ? 'region' : undefined} aria-label={scrollableNotes ? 'Falling notes timeline' : undefined} tabIndex={scrollableNotes ? 0 : undefined}>
    <div className={(keyboardAligned ? scrollableNotes ? 'relative min-h-full' : 'h-full relative' : 'h-64 relative') + (fallsThrough ? ' overflow-x-clip overflow-y-visible' : ' overflow-x-hidden ' + (scrollableNotes ? '' : 'overflow-y-hidden')) + ' bg-[linear-gradient(to_bottom,rgba(255,255,255,0.05)_1px,transparent_1px)] bg-[size:100%_32px]'} style={scrollableNotes ? { minHeight: `max(100%, ${scrollHeightPx}px)` } : undefined}>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-amber-300/20 via-teal-300/10 to-transparent" aria-hidden="true" />
      {keyboardAligned ? <div className="absolute inset-y-0 left-[5px] w-[calc(100%-10px)] min-w-[1392px] sm:min-w-[2192px]" style={{ transform: `translateX(-${keyboardScrollLeft}px)`, ...(keyboardZoom === undefined ? {} : { left: 0, width: `calc(52 * var(--base-piano-white-key-width) * ${keyboardZoom})`, minWidth: 0 }) }}>
      {visibleNotes.length ? visibleNotes.map((note, index) => {
        const geometry = fallingKeyGeometry(Math.max(pianoStart, Math.min(pianoEnd, note.pitch)));
        const noteHeight = scrollableNotes ? Math.max(14, note.duration / fallWindowMs * fallingRunwayPx) : Math.max(3, note.duration / fallWindowMs * 100);
        const cursorMs = scrollableNotes ? undefined : playbackFrame?.cursorMs;
        const noteEnd = note.start + note.duration;
        const top = cursorMs === undefined
          ? scrollableNotes ? note.start / fallWindowMs * 384 : playing ? 0 : note.start / duration * 100
          : cursorMs < note.start
            ? 100 - noteHeight - (note.start - cursorMs) / fallWindowMs * 100
            : cursorMs < noteEnd
              ? 100 - noteHeight + (cursorMs - note.start) / note.duration * noteHeight
              : 100 + (cursorMs - noteEnd) / fallWindowMs * 100;
        const touchingKeyboard = cursorMs !== undefined && top <= 100 && top + noteHeight >= 100;
        const expectedNow = activeOccurrences.has(songPlaybackOccurrenceId(note));
        const active = expectedNow && playedNotes.includes(note.pitch);
        const scrollableTop = scrollHeightPx - fallingRunwayPx - note.start / fallWindowMs * fallingRunwayPx - noteHeight;
        return <span key={note.id ?? note.pitch + '-' + note.start + '-' + index} aria-label={'Note ' + pitchLabel(note.pitch)} data-note-contact={touchingKeyboard ? 'true' : undefined} data-note-active={active ? 'true' : undefined} data-fallen-below-keyboard={cursorMs !== undefined && top > 100 ? 'true' : undefined} className={'absolute top-0 min-h-[14px] overflow-hidden rounded-full border text-center text-[10px] font-medium leading-5 text-zinc-950 shadow-[0_0_14px_rgb(45_212_191/30%)] ' + (note.hand === 'left' ? 'border-teal-100/80 bg-gradient-to-b from-teal-100 via-cyan-300 to-teal-500' : 'border-amber-100/80 bg-gradient-to-b from-amber-100 via-yellow-300 to-amber-500') + (active ? ' brightness-150 shadow-[0_0_22px_rgb(253_224_71/80%)]' : '') + (playing && cursorMs === undefined ? ' animate-[note-fall-to-keyboard_linear_forwards]' : '')} style={{ left: geometry.left + '%', width: geometry.width + '%', minWidth: '8px', height: scrollableNotes ? noteHeight + 'px' : noteHeight + '%', top: scrollableNotes ? scrollableTop + 'px' : top + '%', animationDuration: Math.max(1200, duration) + 'ms', animationDelay: playing ? -note.start + 'ms' : '0ms', '--falling-note-height': noteHeight + (scrollableNotes ? 'px' : '%') } as CSSProperties}>{keyboardAligned ? null : pitchLabel(note.pitch)}</span>;
      }) : <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">No notes in this song yet.</p>}
      </div> : notes.length ? notes.map((note, index) => {
        const geometry = fallingKeyGeometry(Math.max(pianoStart, Math.min(pianoEnd, note.pitch)));
        const active = activeOccurrences.has(songPlaybackOccurrenceId(note)) || playedNotes.includes(note.pitch);
        return <span key={note.id ?? note.pitch + '-' + note.start + '-' + index} aria-label={'Note ' + pitchLabel(note.pitch)} data-note-active={active ? 'true' : undefined} className={'absolute top-0 overflow-hidden rounded-full border text-center text-[9px] font-medium leading-5 text-zinc-950 shadow-[0_0_14px_rgb(45_212_191/30%)] ' + (note.hand === 'left' ? 'border-teal-100/80 bg-gradient-to-b from-teal-100 via-cyan-300 to-teal-500' : 'border-amber-100/80 bg-gradient-to-b from-amber-100 via-yellow-300 to-amber-500') + (active ? ' brightness-150 shadow-[0_0_22px_rgb(253_224_71/80%)]' : '') + (playing ? ' animate-[note-fall_linear_infinite]' : '')} style={{ left: geometry.left + '%', width: geometry.width + '%', minWidth: '8px', height: Math.max(14, (note.duration / duration) * 240) + 'px', top: playing ? '0px' : (note.start / duration) * 240 + 'px', animationDuration: Math.max(1200, duration) + 'ms', animationDelay: playing ? -note.start + 'ms' : '0ms' }}>{pitchLabel(note.pitch)}</span>;
      }) : <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">No notes in this section yet.</p>}
    </div>
  </div>;
}

export function SongStaffNotation({ song, section, playing = false, guided = false, playedNotes = EMPTY_PITCHES, playbackFrame, targetPitches = EMPTY_PITCHES, targetStartMs, countInStartedAt, countInDurationMs }: SongNoteTimelineProps & { section: NoteTimelineSection }) {
  return <VexFlowSongStaff song={song} section={section} playing={playing} guided={guided} playedNotes={playedNotes} playbackFrame={playbackFrame} targetPitches={targetPitches} targetStartMs={targetStartMs} countInStartedAt={countInStartedAt} countInDurationMs={countInDurationMs} />;
  /*
  const notes = buildSongNoteTimeline({ ...song, sections: [section] });
  const duration = Math.max(1, ...notes.map((note) => note.start + note.duration));
  const beatMs = 60000 / Math.max(1, song.bpm ?? 100);
  const measureCount = Math.max(1, Math.ceil(duration / (beatMs * 4)));
  const layoutDuration = measureCount * beatMs * 4;
  const activeNote = notes.find((note) => playedNotes.includes(note.pitch));
  const playheadStart = activeNote?.start ?? (playing ? 0 : null);
  const renderStaff = (hand: 'left' | 'right', top: number, clef: string, label: string) => {
    const handNotes = notes.filter((note) => note.hand === hand || (!note.hand && hand === 'right'));
    const baseline = hand === 'right' ? 64 : 43;
    const rests: Array<{ start: number; duration: number }> = [];
    let previousEnd: number | null = null;
    for (const note of handNotes) {
      if (previousEnd !== null && note.start - previousEnd >= beatMs * 0.75) rests.push({ start: previousEnd, duration: note.start - previousEnd });
      previousEnd = Math.max(previousEnd ?? 0, note.start + note.duration);
    }
    const tuplets: Array<{ left: number; right: number; top: number }> = [];
    for (let index = 0; index + 2 < handNotes.length; index += 1) {
      const group = handNotes.slice(index, index + 3);
      const first = group[0]!;
      const last = group[2]!;
      const span = last.start - first.start;
      if (group.every((note) => note.duration <= beatMs * 0.5) && span <= beatMs * 1.1) tuplets.push({ left: noteLeft(first.start, layoutDuration), right: noteLeft(last.start, layoutDuration), top: hand === 'right' ? 68 : 68 });
    }
    const slurNotes = handNotes.slice(0, Math.min(4, handNotes.length));
    const velocities = handNotes.map((note) => note.velocity).filter((velocity): velocity is number => typeof velocity === 'number');
    const lowestVelocity = velocities.length ? Math.min(...velocities) : null;
    const dynamic = lowestVelocity === null ? null : lowestVelocity < 0.45 ? 'p' : lowestVelocity < 0.6 ? 'mp' : lowestVelocity < 0.8 ? 'mf' : 'f';
    const ledgerLines = handNotes.flatMap((note) => ledgerOffsets(noteTop(note.pitch, baseline)).map((line) => ({
      key: noteIdentity(note) + '-' + line,
      left: noteLeft(note.start, layoutDuration),
      top: line,
    })));
    const beamStems = new Map<string, { y: number; stemUp: boolean }>();
    const beams = handNotes.slice(0, -1).flatMap((note, index) => {
      const next = handNotes[index + 1];
      if (note.duration > beatMs * 0.75 || next.start > note.start + note.duration + 0.001 || next.duration > beatMs * 0.75) return [];
      const left = noteLeft(note.start, layoutDuration);
      const nextLeft = noteLeft(next.start, layoutDuration);
      const notePosition = noteTop(note.pitch, baseline);
      const nextPosition = noteTop(next.pitch, baseline);
      const stemUp = (notePosition + nextPosition) / 2 > 26;
      const y = (position: number) => position + (stemUp ? -31 : 31);
      const firstY = y(notePosition);
      const nextY = y(nextPosition);
      beamStems.set((note.id ?? note.pitch) + '-' + note.start, { y: firstY, stemUp });
      beamStems.set((next.id ?? next.pitch) + '-' + next.start, { y: nextY, stemUp });
      return [{ left, width: nextLeft - left, y: [firstY, nextY] }];
    });
    return <div className="absolute inset-x-0 h-[8rem]" style={{ top }} data-staff={hand} data-staff-label={label}>
      <span className="absolute left-1 top-[-11px] z-10 font-serif text-[3.5rem] leading-none text-white/90" aria-hidden="true">{clef}</span>
      <span className="absolute left-12 top-2 z-10 text-sm font-serif text-white/75" aria-hidden="true">♭♭♭</span>
      <span className="absolute left-[5.9rem] top-1 z-10 flex flex-col text-center font-serif text-[0.72rem] font-semibold leading-[0.8rem] text-white/75" aria-hidden="true"><span>4</span><span>4</span></span>
      <div className="absolute inset-x-0 top-0 h-[53px] bg-[repeating-linear-gradient(to_bottom,rgba(255,255,255,.68)_0_1px,transparent_1px_13px)]" aria-hidden="true" />
      {hand === 'right' && dynamic ? <span data-notation-dynamic="true" className="absolute left-[14%] top-[62px] z-20 font-serif text-xl italic text-white/80" aria-hidden="true">{dynamic}</span> : null}
      {ledgerLines.map((line) => <span key={line.key} data-notation-ledger="true" className="pointer-events-none absolute z-10 h-px w-7 -translate-x-1/2 bg-white/60" style={{ left: line.left + '%', top: line.top }} aria-hidden="true" />)}
      <svg className="pointer-events-none absolute inset-x-0 top-0 z-10 h-full w-full overflow-visible" viewBox="0 0 100 300" preserveAspectRatio="none" data-notation-beam="true" data-beam-attached="true" aria-hidden="true">
        {beams.map((beam) => <line key={beam.left} x1={beam.left} y1={beam.y[0]} x2={beam.left + beam.width} y2={beam.y[1]} stroke="white" strokeOpacity="0.9" strokeLinecap="round" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />)}
      </svg>
      {rests.map((rest) => <span key={'rest-' + rest.start} data-notation-rest="true" className="absolute z-20" style={{ left: noteLeft(rest.start + rest.duration / 2, layoutDuration) + '%', top: hand === 'right' ? 20 : 16 }} aria-hidden="true">
        <svg className="h-8 w-5" viewBox="0 0 24 32" aria-hidden="true">
          {rest.duration >= beatMs * 3.5 ? <rect x="3" y="14" width="18" height="5" rx="1" fill="white" fillOpacity=".88" /> : rest.duration >= beatMs * 1.75 ? <rect x="3" y="9" width="18" height="5" rx="1" fill="white" fillOpacity=".88" /> : <path d="M13 2 C6 7 17 10 10 16 C4 21 15 23 10 30" fill="none" stroke="white" strokeLinecap="round" strokeWidth="3" strokeOpacity=".88" />}
        </svg>
      </span>)}
      {tuplets.map((tuplet) => <span key={'tuplet-' + tuplet.left} data-notation-tuplet="3" className="absolute z-20 font-serif text-xs italic text-white/80" style={{ left: ((tuplet.left + tuplet.right) / 2) + '%', top: tuplet.top }} aria-hidden="true">3</span>)}
      {slurNotes.length >= 3 ? <svg className="pointer-events-none absolute inset-x-0 top-0 z-10 h-full w-full overflow-visible" viewBox="0 0 100 300" preserveAspectRatio="none" data-notation-slur="true" aria-hidden="true"><path d={'M ' + noteLeft(slurNotes[0]!.start, layoutDuration) + ' 18 Q ' + ((noteLeft(slurNotes[0]!.start, layoutDuration) + noteLeft(slurNotes.at(-1)!.start, layoutDuration)) / 2) + ' -32 ' + noteLeft(slurNotes.at(-1)!.start, layoutDuration) + ' 18'} fill="none" stroke="rgba(255,255,255,.78)" strokeLinecap="round" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg> : null}
      {handNotes.map((note) => {
        const active = playedNotes.includes(note.pitch);
        const topPosition = noteTop(note.pitch, baseline);
        const stem = beamStems.get((note.id ?? note.pitch) + '-' + note.start);
        const stemUp = stem?.stemUp ?? topPosition > 26;
        const stemHeight = stem ? Math.max(18, Math.abs(stem.y - topPosition) + 2) : 36;
        const wholeNote = note.duration >= beatMs * 3.5;
        const hollowNote = note.duration >= beatMs * 1.75;
        const left = noteLeft(note.start, layoutDuration);
        const noteClass = [
          'absolute z-20 h-[13px] w-[19px] -translate-x-1/2 -translate-y-1/2 -rotate-12 rounded-[50%] border-2 shadow-[0_1px_1px_rgb(0_0_0/35%)]',
          hollowNote ? 'bg-transparent' : 'bg-white',
          active ? 'border-amber-300 bg-amber-300 shadow-[0_0_18px_rgb(245_158_11/80%)]' : 'border-white/90',
        ].join(' ');
        const dotted = note.duration > beatMs * 1.25 && note.duration < beatMs * 1.75;
        return <span key={noteIdentity(note)} data-note-pitch={pitchLabel(note.pitch)} data-note-hand={hand} data-note-active={active ? 'true' : undefined} data-note-dotted={dotted ? 'true' : undefined} className={noteClass} style={{ left: left + '%', top: topPosition }}>
          {!wholeNote ? <span data-note-stem="true" className={'absolute w-[2px] bg-white/90 ' + (stemUp ? 'bottom-1/2 left-full origin-bottom' : 'left-0 top-1/2 origin-top')} style={{ height: stemHeight }} aria-hidden="true" /> : null}
          {dotted ? <span className="absolute left-[calc(100%+4px)] top-1/2 h-1.5 w-1.5 -translate-y-1/2 rounded-full bg-current" aria-hidden="true" /> : null}
        </span>;
      })}
    </div>;
  };
  return <div className="mt-3 overflow-x-auto bg-zinc-950 py-4" data-testid="song-staff-notation" data-guided={guided ? 'true' : 'false'} data-staff-notation-version="classical-dark">
    <div className="relative min-h-[22rem] min-w-[24rem] overflow-hidden bg-[radial-gradient(circle_at_50%_30%,rgba(255,255,255,.045),transparent_52%),linear-gradient(180deg,#090a0f_0%,#07080c_100%)] px-4 pt-2" data-testid="staff-notation-system">
      <span className="absolute left-4 top-2 text-[0.65rem] font-semibold uppercase tracking-[0.24em] text-white/45">Notes</span>
      <span className="absolute right-4 top-2 font-serif text-sm italic text-white/60" aria-label="Tempo">{'♩ = ' + Math.round(song.bpm ?? 100)}</span>
      {playheadStart !== null ? <span data-testid="notation-playhead" className="pointer-events-none absolute top-[4.6rem] z-30 h-[12.1rem] w-8 -translate-x-1/2 bg-amber-300/10 shadow-[0_0_24px_rgb(245_158_11/12%)]" style={{ left: noteLeft(playheadStart, layoutDuration) + '%' }} aria-hidden="true" /> : null}
      <svg className="pointer-events-none absolute left-0 top-[4.6rem] z-20 h-[12.1rem] w-7 overflow-visible" viewBox="0 0 28 300" preserveAspectRatio="none" data-testid="grand-staff-brace" aria-hidden="true">
        <path d="M24 2 C8 24 8 116 19 150 C8 184 8 276 24 298" fill="none" stroke="rgba(255,255,255,.8)" strokeLinecap="round" strokeWidth="2.2" />
      </svg>
      {Array.from({ length: measureCount + 1 }, (_, index) => <span key={'grand-bar-' + index} data-grand-staff-barline="true" className="pointer-events-none absolute top-[4.6rem] z-10 h-[12.1rem] w-px bg-white/45" style={{ left: noteLeft(index * beatMs * 4, layoutDuration) + '%' }} aria-hidden="true" />)}
      <span className="absolute left-4 right-4 top-[9.45rem] h-px bg-white/8" aria-hidden="true" />
      {renderStaff('right', 74, '𝄞', 'Right hand treble staff')}
      {renderStaff('left', 214, '𝄢', 'Left hand bass staff')}
    </div>
  </div>;
  */
}
