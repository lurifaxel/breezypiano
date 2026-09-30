import type { NoteTimelineNote } from './song-note-timeline.ts';

export const DEFAULT_SONG_BPM = 100;
export const SONG_BPM_MIN = 40;
export const SONG_BPM_MAX = 240;

export type GuideChordMode = 'chord' | 'sequence';

export function guideChordMode(mode: GuideChordMode | undefined, sequenceLength: number): GuideChordMode {
  return mode ?? (sequenceLength > 0 ? 'sequence' : 'chord');
}

export function normalizeSongBpm(value: unknown): number {
  const bpm = typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : DEFAULT_SONG_BPM;
  return Math.min(SONG_BPM_MAX, Math.max(SONG_BPM_MIN, bpm));
}

export function metronomeBeat(index: number): { beat: number; accented: boolean } {
  const beat = ((index % 4) + 4) % 4 + 1;
  return { beat, accented: beat === 1 || beat === 3 };
}

export function songPlaybackFrameAt(notes: readonly NoteTimelineNote[], timeMs: number) {
  const cursorMs = Number.isFinite(timeMs) ? Math.max(0, timeMs) : 0;
  const ordered = [...notes].sort((a, b) => a.start - b.start);
  const occurrence = (note: NoteTimelineNote) => ({
    ...note,
    occurrenceId: `${note.id ?? `${note.sectionId}:${note.chordIndex}:${note.pitch}`}@${note.start}`,
  });
  const nextStart = ordered.find((note) => note.start > cursorMs)?.start;

  return {
    cursorMs,
    active: ordered.filter((note) => note.start <= cursorMs && cursorMs < note.start + note.duration).map(occurrence),
    upcoming: nextStart === undefined ? [] : ordered.filter((note) => note.start === nextStart).map(occurrence),
  };
}
