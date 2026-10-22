export type PracticeActivityKind =
  | 'note_on' | 'note_off' | 'note_selection' | 'view_selected' | 'song_selected' | 'chord_selected'
  | 'playback_started' | 'playback_stopped' | 'guide_result' | 'attempt_started' | 'attempt_ended'
  | 'song_created' | 'song_edited' | 'song_deleted';

export type PracticeActivitySource = 'midi' | 'computer-keyboard' | 'screen' | 'app';

export type PracticeActivityEvent = {
  id: string;
  occurredAt: number;
  kind: PracticeActivityKind;
  source?: PracticeActivitySource;
  noteId?: string;
  pitch?: number;
  velocity?: number;
  songId?: string;
  songTitle?: string;
  attemptId?: string;
  details?: Record<string, string | number | boolean | null>;
};

export type PerformedNote = {
  noteId: string;
  pitch: number;
  velocity: number;
  source: PracticeActivitySource;
  startAt: number;
  endAt: number | null;
  songId?: string;
  songTitle?: string;
  attemptId?: string;
};

export const performedNotes = (events: readonly PracticeActivityEvent[]): PerformedNote[] => {
  const releases = new Map(events.filter((event) => event.kind === 'note_off' && event.noteId).map((event) => [event.noteId!, event]));
  return events
    .filter((event) => event.kind === 'note_on' && event.noteId && event.pitch !== undefined)
    .sort((left, right) => left.occurredAt - right.occurredAt)
    .map((event) => {
      const release = releases.get(event.noteId!);
      return {
        noteId: event.noteId!,
        pitch: event.pitch!,
        velocity: event.velocity ?? 0,
        source: event.source ?? 'midi',
        startAt: event.occurredAt,
        endAt: release?.occurredAt ?? null,
        ...(event.songId ? { songId: event.songId } : {}),
        ...(event.songTitle ? { songTitle: event.songTitle } : {}),
        ...(event.attemptId ? { attemptId: event.attemptId } : {}),
      };
    });
};

export type ActivityQuery = { from?: number; to?: number; songId?: string; attemptId?: string; limit?: number; allAttemptEvents?: boolean };

export const queryPracticeActivity = (events: readonly PracticeActivityEvent[], query: ActivityQuery) => {
  const matching = events
    .filter((event) => (query.from === undefined || event.occurredAt >= query.from)
      && (query.to === undefined || event.occurredAt <= query.to)
      && (!query.songId || event.songId === query.songId)
      && (!query.attemptId || event.attemptId === query.attemptId))
    .sort((left, right) => left.occurredAt - right.occurredAt);
  return query.attemptId && query.allAttemptEvents ? matching : matching.slice(-Math.max(1, Math.min(query.limit ?? 100, 200)));
};

export type PracticeActivitySummary = {
  recent: {
    from: number;
    through: number;
    eventCount: number;
    performedNoteCount: number;
    pitchRange: { lowest: number; highest: number } | null;
    sources: Record<string, number>;
    songs: Array<{ id: string; title: string; eventCount: number; performedNoteCount: number }>;
    notableEvents: PracticeActivityEvent[];
    noRecordedActivity: boolean;
  };
  allTime?: { eventCount: number; performedNoteCount: number; songs: Array<{ id: string; title: string }> };
};

export const buildActivitySummary = (
  events: readonly PracticeActivityEvent[],
  { since, through, recentWindowMs = 30 * 60 * 1000, allTime }: { since: number | null; through: number; recentWindowMs?: number; allTime?: NonNullable<PracticeActivitySummary['allTime']> },
): PracticeActivitySummary => {
  const from = since ?? Math.max(0, through - recentWindowMs);
  const intervalEvents = events.filter((event) => event.occurredAt >= from && event.occurredAt <= through);
  const recentNotes = performedNotes(intervalEvents);
  const songs = new Map<string, { id: string; title: string; eventCount: number; performedNoteCount: number }>();
  for (const event of intervalEvents) if (event.songId) {
    const existing = songs.get(event.songId) ?? { id: event.songId, title: event.songTitle ?? event.songId, eventCount: 0, performedNoteCount: 0 };
    existing.eventCount += 1;
    songs.set(event.songId, existing);
  }
  for (const note of recentNotes) if (note.songId) {
    const song = songs.get(note.songId);
    if (song) song.performedNoteCount += 1;
  }
  const sources = Object.fromEntries([...new Set(recentNotes.map((note) => note.source))].map((source) => [source, recentNotes.filter((note) => note.source === source).length]));
  const summary: PracticeActivitySummary = {
    recent: {
      from,
      through,
      eventCount: intervalEvents.length,
      performedNoteCount: recentNotes.length,
      pitchRange: recentNotes.length ? recentNotes.reduce((range, note) => ({ lowest: Math.min(range.lowest, note.pitch), highest: Math.max(range.highest, note.pitch) }), { lowest: recentNotes[0]!.pitch, highest: recentNotes[0]!.pitch }) : null,
      sources,
      songs: [...songs.values()],
      notableEvents: intervalEvents.filter((event) => event.kind !== 'note_on' && event.kind !== 'note_off').slice(-30),
      noRecordedActivity: intervalEvents.length === 0,
    },
  };
  if (since === null) {
    if (allTime) {
      summary.allTime = allTime;
      return summary;
    }
    const songs = new Map<string, string>();
    for (const event of events) if (event.songId) songs.set(event.songId, event.songTitle ?? event.songId);
    summary.allTime = {
      eventCount: events.length,
      performedNoteCount: performedNotes(events).length,
      songs: [...songs].map(([id, title]) => ({ id, title })),
    };
  }
  return summary;
};

export const comparePracticeAttempts = (events: readonly PracticeActivityEvent[], firstAttemptId: string, secondAttemptId: string) => {
  const notes = performedNotes(events);
  const firstNotes = notes.filter((note) => note.attemptId === firstAttemptId);
  const secondNotes = notes.filter((note) => note.attemptId === secondAttemptId);
  const firstPitches = firstNotes.map((note) => note.pitch);
  const secondPitches = secondNotes.map((note) => note.pitch);
  const first = new Set(firstPitches);
  const second = new Set(secondPitches);
  const stats = (attemptId: string, attemptNotes: PerformedNote[]) => ({
    attemptId,
    performedNoteCount: attemptNotes.length,
    pitches: attemptNotes.map((note) => note.pitch),
    notes: attemptNotes.map((note) => ({ pitch: note.pitch, velocity: note.velocity, startOffsetMs: note.startAt - (attemptNotes[0]?.startAt ?? note.startAt), durationMs: note.endAt === null ? null : note.endAt - note.startAt })),
    interOnsetIntervalsMs: attemptNotes.slice(1).map((note, index) => note.startAt - attemptNotes[index]!.startAt),
    averageVelocity: attemptNotes.length ? attemptNotes.reduce((sum, note) => sum + note.velocity, 0) / attemptNotes.length : null,
    averageDurationMs: attemptNotes.length ? attemptNotes.reduce((sum, note) => sum + (note.endAt === null ? 0 : note.endAt - note.startAt), 0) / attemptNotes.length : null,
  });
  return {
    first: stats(firstAttemptId, firstNotes),
    second: stats(secondAttemptId, secondNotes),
    addedPitches: [...second].filter((pitch) => !first.has(pitch)),
    removedPitches: [...first].filter((pitch) => !second.has(pitch)),
  };
};
