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

export const songFallingCountInMs = (bpm: unknown) => 4 * 60000 / normalizeSongBpm(bpm);

export const songFallingCursorAt = (elapsedMs: number, bpm: unknown) =>
  Math.max(0, Number.isFinite(elapsedMs) ? elapsedMs : 0) - songFallingCountInMs(bpm);

export const rescaleSongPlaybackCursor = (cursorMs: number, fromBpm: unknown, toBpm: unknown) =>
  cursorMs * normalizeSongBpm(fromBpm) / normalizeSongBpm(toBpm);

export function metronomeBeat(index: number): { beat: number; accented: boolean } {
  const beat = ((index % 4) + 4) % 4 + 1;
  return { beat, accented: beat === 1 || beat === 3 };
}

export const songPlaybackOccurrenceId = (note: NoteTimelineNote) =>
  `${note.id ?? `${note.sectionId}:${note.chordIndex}:${note.pitch}`}@${note.start}`;

export function songPlaybackFrameAt(notes: readonly NoteTimelineNote[], timeMs: number) {
  const cursorMs = Number.isFinite(timeMs) ? timeMs : 0;
  const ordered = [...notes].sort((a, b) => a.start - b.start);
  const occurrence = (note: NoteTimelineNote) => ({ ...note, occurrenceId: songPlaybackOccurrenceId(note) });
  const nextStart = ordered.find((note) => note.start > cursorMs)?.start;

  return {
    cursorMs,
    active: ordered.filter((note) => note.start <= cursorMs && cursorMs < note.start + note.duration).map(occurrence),
    upcoming: nextStart === undefined ? [] : ordered.filter((note) => note.start === nextStart).map(occurrence),
  };
}

export type SongPlaybackFrame = ReturnType<typeof songPlaybackFrameAt>;

export function songPlaybackSectionFrameAt(notes: readonly NoteTimelineNote[], cursorMs: number, sectionStartMs: number, sectionEndMs: number) {
  if (cursorMs < sectionStartMs || cursorMs >= sectionEndMs) return undefined;
  return songPlaybackFrameAt(notes, cursorMs - sectionStartMs);
}

export function songPlaybackIndexAt(starts: readonly number[], timeMs: number): number {
  const cursorMs = Number.isFinite(timeMs) ? Math.max(0, timeMs) : 0;
  const index = starts.findIndex((start) => start >= cursorMs);
  return index < 0 ? starts.length : index;
}

export function songPlaybackContainingIndexAt(starts: readonly number[], timeMs: number, preferredIndex?: number): number {
  const cursorMs = Number.isFinite(timeMs) ? Math.max(0, timeMs) : 0;
  if (preferredIndex !== undefined && preferredIndex >= 0 && preferredIndex <= starts.length) return preferredIndex;
  const index = starts.findLastIndex((start) => start <= cursorMs);
  if (index < 0) return 0;
  return starts[index] === cursorMs ? starts.findIndex((start) => start === cursorMs) : index;
}

export const songPlaybackIndexAfterNoteCluster = (starts: readonly number[], nextStart: number | undefined) =>
  nextStart === undefined ? starts.length : songPlaybackContainingIndexAt(starts, nextStart);

export const songNoteStartAtSectionRepeat = (notes: readonly NoteTimelineNote[], sectionId: string, noteId: string, sectionRepeatIndex: number) =>
  notes.filter((note) => note.sectionId === sectionId && note.id === noteId && note.sectionRepeatIndex === sectionRepeatIndex)
    .sort((a, b) => a.start - b.start)[0]?.start;

export const songPlaybackCursorAfterTarget = (starts: readonly number[], index: number, endOfTimeline: number) => starts[index] ?? endOfTimeline;

export const songPlaybackCursorAt = (startMs: number, elapsedMs: number, waitForNotes: boolean) =>
  waitForNotes ? startMs : Math.max(0, startMs + elapsedMs);

export const songGuideHasReleasedNotes = (matchedNotes: readonly number[], activeNotes: readonly number[]) =>
  matchedNotes.every((note) => !activeNotes.includes(note));

export const songPlaybackEndMs = (notes: readonly NoteTimelineNote[], bpm: number, startMs = 0) => {
  const endMs = Math.max(0, ...notes.map((note) => note.start + note.duration));
  const barMs = 240_000 / Math.max(1, bpm);
  return startMs + Math.max(1, Math.ceil(endMs / barMs)) * barMs;
};

export const songLeadInDurationMs = (bpm: number) => 480_000 / Math.max(1, bpm);

export const songCountInCursorX = (targetX: number, pixelsPerMs: number, startedAt: number, durationMs: number, nowMs = Date.now()) => {
  const remainingMs = Math.max(0, startedAt + durationMs - nowMs);
  return targetX - pixelsPerMs * remainingMs;
};

export function scoreChordAnnotationAt(score: { notes: Array<{ id: string; sectionId: string }>; chordAnnotations: Array<{ id: string; label: string; noteIds: string[]; startTick: number }> }, sectionId: string, index: number) {
  const noteIds = new Set(score.notes.filter((note) => note.sectionId === sectionId).map((note) => note.id));
  return score.chordAnnotations
    .filter((annotation) => annotation.noteIds.some((noteId) => noteIds.has(noteId)))
    .sort((a, b) => a.startTick - b.startTick)[index];
}
