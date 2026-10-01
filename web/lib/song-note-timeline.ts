import { identifyChord, noteNames, parseChord } from './chords.ts';
import { CHORD_SHARD_DURATION_MS } from './song-shards.ts';
import type { MidiSequenceNote } from './midi-sequence.ts';
import { SCORE_TICKS_PER_QUARTER, type ScoreGraph } from './score-graph.ts';
import { compilePerformanceProjection } from './score-projections.ts';

const CHORD_GAP_MS = 1000;

export type NoteTimelineNote = {
  id?: string;
  pitch: number;
  start: number;
  duration: number;
  sectionId: string;
  chordIndex: number;
  sectionRepeatIndex?: number;
  hand?: 'left' | 'right';
  velocity?: number;
};

export type CanonicalNoteEvent = {
  id: string;
  pitch: number;
  start: number;
  duration: number;
  hand: 'left' | 'right';
  velocity?: number;
};

export type NoteTimelineSection = {
  id: string;
  name?: string;
  progression: string;
  repeats?: number;
  chordVoicings?: number[][];
  midiSequences?: MidiSequenceNote[][];
  chordModes?: Array<'chord' | 'sequence'>;
  noteEvents?: CanonicalNoteEvent[];
  repeatRegions?: Array<{ id: string; startMeasureIndex: number; endMeasureIndex: number; times: number }>;
};

export type NoteTimelineSong = {
  score?: ScoreGraph;
  transposeOffset?: number;
  bpm?: number;
  sections: NoteTimelineSection[];
};

export const noteTimelineClusters = (notes: readonly NoteTimelineNote[]) => {
  const clusters: NoteTimelineNote[][] = [];
  for (const note of notes) {
    const current = clusters.at(-1);
    if (current && current[0]?.start === note.start) current.push(note);
    else clusters.push([note]);
  }
  return clusters;
};

export const projectNoteEventsToChordLabels = (notes: readonly NoteTimelineNote[]) => noteTimelineClusters(notes)
  .map((cluster) => cluster.length > 1 ? identifyChord(cluster.map((note) => note.pitch))?.name : `${noteNames([cluster[0]!.pitch])[0] ?? '?'}*`)
  .filter((label): label is string => Boolean(label));

const shifted = (pitch: number, offset: number) => pitch + offset;

export const buildSongNoteTimeline = (song: NoteTimelineSong): NoteTimelineNote[] => {
  if (song.score) {
    const millisecondsPerTick = 60000 / (Math.max(1, song.bpm ?? 100) * SCORE_TICKS_PER_QUARTER);
    return compilePerformanceProjection(song.score).map((note) => ({ id: note.id, pitch: note.pitch.midi, start: note.startTick * millisecondsPerTick, duration: note.durationTicks * millisecondsPerTick, sectionId: note.sectionId, chordIndex: -1, sectionRepeatIndex: note.sectionRepeatIndex, hand: note.hand, velocity: note.velocity }));
  }
  const notes: NoteTimelineNote[] = [];
  let cursor = 0;
  const offset = song.transposeOffset ?? 0;

  for (const section of song.sections) {
    if (section.noteEvents?.length) {
      const beatMs = 60000 / Math.max(1, song.bpm ?? 100);
      const sectionRepeats = Math.max(1, section.repeats ?? 1);
      const sectionDuration = Math.max(...section.noteEvents.map((note) => note.start + note.duration)) * beatMs;
      for (let sectionRepeat = 0; sectionRepeat < sectionRepeats; sectionRepeat += 1) {
        for (const note of section.noteEvents) notes.push({
          id: note.id,
          pitch: shifted(note.pitch, offset),
          start: cursor + note.start * beatMs + sectionRepeat * (sectionDuration + CHORD_GAP_MS),
          duration: note.duration * beatMs,
          sectionId: section.id,
          chordIndex: -1,
          hand: note.hand,
          velocity: note.velocity,
        });
      }
      cursor += sectionRepeats * (sectionDuration + CHORD_GAP_MS);
      continue;
    }
    const tokens = section.progression.replace(/[×✕]/g, 'x').split(/[\s,|]+/).filter(Boolean);
    const entries: Array<{ name: string; repeats: number }> = [];
    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index]!;
      if (token.toLowerCase() === 'x') {
        const repeats = Number(tokens[index + 1]);
        if (entries.length && Number.isFinite(repeats)) entries[entries.length - 1]!.repeats = repeats;
        index += 1;
        continue;
      }
      const compact = /^(.*?)x(\d+)$/i.exec(token);
      if (compact && !compact[1]) {
        if (entries.length) entries[entries.length - 1]!.repeats = Number(compact[2]);
        continue;
      }
      entries.push({ name: compact?.[1] ?? token, repeats: compact ? Number(compact[2]) : 1 });
    }
    const repeats = Math.max(1, section.repeats ?? 1);
    for (let sectionRepeat = 0; sectionRepeat < repeats; sectionRepeat += 1) {
      entries.forEach((entry, chordIndex) => {
        const chord = parseChord(entry.name.replace(/\*$/, ''));
        if (!chord) return;
        const sequence = section.midiSequences?.[chordIndex];
        const mode = section.chordModes?.[chordIndex] ?? (sequence?.length ? 'sequence' : 'chord');
        const storedPitches = section.chordVoicings?.[chordIndex]?.length ? section.chordVoicings[chordIndex] : chord.midiNotes;
        const arrangement = mode === 'sequence' && sequence?.length
          ? sequence
          : storedPitches.map((pitch) => ({ pitch, start: 0, duration: CHORD_SHARD_DURATION_MS }));
        for (let tokenRepeat = 0; tokenRepeat < entry.repeats; tokenRepeat += 1) {
          for (const note of arrangement) notes.push({ pitch: shifted(note.pitch, offset), start: cursor + note.start, duration: note.duration, sectionId: section.id, chordIndex });
          const end = Math.max(CHORD_SHARD_DURATION_MS, ...arrangement.map((note) => note.start + note.duration));
          cursor += end + CHORD_GAP_MS;
        }
      });
    }
  }
  return notes;
};

export const songSectionStartMs = (song: NoteTimelineSong, sectionId: string, notes: readonly NoteTimelineNote[]) => {
  const firstTimelineNote = notes.filter((note) => note.sectionId === sectionId).reduce((first, note) => Math.min(first, note.start), Infinity);
  const section = song.sections.find((item) => item.id === sectionId);
  const sourceStartMs = section?.noteEvents?.length
    ? Math.min(...section.noteEvents.map((note) => note.start)) * (60000 / Math.max(1, song.bpm ?? 100))
    : song.score
      ? Math.min(...song.score.notes.filter((note) => note.sectionId === sectionId).map((note) => note.startTick)) * (60000 / (Math.max(1, song.bpm ?? song.score.tempoMap[0]?.bpm ?? 100) * song.score.ticksPerQuarter))
      : 0;
  return Number.isFinite(firstTimelineNote) ? firstTimelineNote - sourceStartMs : 0;
};
