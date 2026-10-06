import type { ScoreGraph } from './score-graph.ts';
import { normalizeChordHandGroups } from './song-groups.ts';

export type ScoreSongSectionProjection = {
  id: string;
  name: string;
  progression: string;
  lyrics?: string;
  lyricsByRow?: string[];
  repeats: number;
  chordVoicings: number[][];
  midiSequences: Array<Array<{ pitch: number; start: number; duration: number }>>;
  chordModes: Array<'chord' | 'sequence'>;
  chordGroups: { left: number[]; right: number[] };
  chordRowBreaks: number[];
  chordTimings: Array<{ startTick: number; durationTicks: number; noteIds: string[] }>;
  noteEvents: Array<{ id: string; pitch: number; start: number; duration: number; hand: 'left' | 'right'; velocity?: number }>;
  repeatRegions: Array<{ id: string; startMeasureIndex: number; endMeasureIndex: number; times: number }>;
};

const ticksToBeats = (score: ScoreGraph, ticks: number) => ticks / score.ticksPerQuarter;

export const projectScoreToSongSections = (score: ScoreGraph): ScoreSongSectionProjection[] => score.sections.map((section) => {
  const annotations = score.chordAnnotations.filter((annotation) => score.notes.some((note) => annotation.noteIds.includes(note.id) && note.sectionId === section.id)).sort((a, b) => a.startTick - b.startTick);
  const noteEvents = score.notes.filter((note) => note.sectionId === section.id).map((note) => ({ id: note.id, pitch: note.pitch.midi, start: ticksToBeats(score, note.startTick), duration: ticksToBeats(score, note.durationTicks), hand: note.hand ?? 'right' as const, velocity: note.velocity }));
  const chordVoicings = annotations.map((annotation) => annotation.noteIds.map((id) => score.notes.find((note) => note.id === id)?.pitch.midi).filter((pitch): pitch is number => pitch !== undefined));
  const midiSequences = annotations.map((annotation) => annotation.noteIds.map((id) => score.notes.find((note) => note.id === id)).filter((note): note is NonNullable<typeof note> => Boolean(note)).sort((a, b) => a.startTick - b.startTick).map((note) => ({ pitch: note.pitch.midi, start: ticksToBeats(score, note.startTick - annotation.startTick) * 600, duration: ticksToBeats(score, note.durationTicks) * 600 })));
  const chordGroups = annotations.reduce((groups, annotation, index) => {
    const hands = new Set(annotation.noteIds.map((id) => score.notes.find((note) => note.id === id)?.hand));
    if (hands.has('left')) groups.left.push(index);
    if (hands.has('right')) groups.right.push(index);
    return groups;
  }, { left: [] as number[], right: [] as number[] });
  const repeatRegions = score.repeats.filter((repeat) => {
    const start = score.measures.find((measure) => measure.id === repeat.startMeasureId);
    const end = score.measures.find((measure) => measure.id === repeat.endMeasureId);
    return start?.sectionId === section.id && end?.sectionId === section.id;
  }).map((repeat) => ({
    id: repeat.id,
    startMeasureIndex: score.measures.find((measure) => measure.id === repeat.startMeasureId)?.index ?? 0,
    endMeasureIndex: score.measures.find((measure) => measure.id === repeat.endMeasureId)?.index ?? 0,
    times: repeat.times,
  }));
  return {
    id: section.id,
    name: section.name,
    progression: annotations.map((annotation) => `${annotation.label}${annotation.noteIds.length > 1 ? '' : '*'}`).join(' '),
    repeats: section.repeatCount,
    lyrics: section.lyrics,
    lyricsByRow: section.lyricsByRow,
    chordVoicings,
    midiSequences,
    chordModes: midiSequences.map((sequence) => sequence.length > 1 && new Set(sequence.map((note) => note.start)).size > 1 ? 'sequence' : 'chord'),
    chordGroups: normalizeChordHandGroups(section.chordGroups ?? chordGroups, annotations.length),
    chordRowBreaks: section.chordRowBreaks ?? [],
    chordTimings: annotations.map(({ startTick, durationTicks, noteIds }) => ({ startTick, durationTicks, noteIds })),
    noteEvents,
    repeatRegions,
  };
});

export const prepareSongsForStorage = <T extends { score?: ScoreGraph; sections: unknown[] }>(songs: T[]) => songs.map((song) => {
  if (!song.score) return song;
  const { sections: _sections, ...canonicalSong } = song;
  return canonicalSong;
});
