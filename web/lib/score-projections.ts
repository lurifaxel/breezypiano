import { identifyChord, noteNames } from './chords.ts';
import { SCORE_TICKS_PER_QUARTER, type ScoreGraph, type ScoreNote } from './score-graph.ts';

export type PerformanceNote = ScoreNote & { occurrenceId: string; startMs: number; durationMs: number };
export type FallingNote = PerformanceNote & { pitchLabel: string };
export type ChordProjection = { startTick: number; durationTicks: number; label: string; noteIds: string[]; provenance: 'authored' | 'derived' };
export type NotationProjection = { measureId: string; sectionId: string; startTick: number; durationTicks: number; notes: ScoreNote[]; rests: ScoreGraph['rests'] };

const bpmAt = (score: ScoreGraph, tick: number) => [...score.tempoMap].reverse().find((tempo) => tempo.startTick <= tick)?.bpm ?? 100;
const midiToLabel = (midi: number) => ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][midi % 12]! + (Math.floor(midi / 12) - 1);

export const compilePerformanceProjection = (score: ScoreGraph): PerformanceNote[] => score.notes
  .slice()
  .sort((a, b) => a.startTick - b.startTick || a.id.localeCompare(b.id))
  .map((note) => {
    const millisecondsPerTick = 60000 / (bpmAt(score, note.startTick) * SCORE_TICKS_PER_QUARTER);
    return { ...note, occurrenceId: `${note.id}:written`, startMs: note.startTick * millisecondsPerTick, durationMs: note.durationTicks * millisecondsPerTick, };
  });

export const compileFallingNoteProjection = (score: ScoreGraph): FallingNote[] => compilePerformanceProjection(score).map((note) => ({ ...note, pitchLabel: midiToLabel(note.pitch.midi) }));

export const compileNotationProjection = (score: ScoreGraph): NotationProjection[] => score.measures.map((measure) => ({
  measureId: measure.id,
  sectionId: measure.sectionId,
  startTick: measure.startTick,
  durationTicks: measure.durationTicks,
  notes: score.notes.filter((note) => note.sectionId === measure.sectionId && note.startTick >= measure.startTick && note.startTick < measure.startTick + measure.durationTicks),
  rests: score.rests.filter((rest) => rest.sectionId === measure.sectionId && rest.startTick >= measure.startTick && rest.startTick < measure.startTick + measure.durationTicks),
}));

export const compileChordProjection = (score: ScoreGraph): ChordProjection[] => {
  const authored = score.chordAnnotations.map((annotation) => ({
    startTick: annotation.startTick,
    durationTicks: annotation.durationTicks,
    label: annotation.label,
    noteIds: annotation.noteIds,
    provenance: annotation.provenance === 'derived' ? 'derived' as const : 'authored' as const,
  }));
  const groups = new Map<number, ScoreNote[]>();
  for (const note of score.notes) groups.set(note.startTick, [...(groups.get(note.startTick) ?? []), note]);
  const derived = [...groups.entries()].sort(([a], [b]) => a - b).map(([startTick, notes]) => ({
    startTick,
    durationTicks: Math.max(...notes.map((note) => note.durationTicks)),
    label: notes.length > 1 ? identifyChord(notes.map((note) => note.pitch.midi))?.name ?? '?' : `${noteNames([notes[0]!.pitch.midi])[0] ?? '?'}*`,
    noteIds: notes.map((note) => note.id),
    provenance: 'derived' as const,
  }));
  const authoredNoteIds = new Set(authored.flatMap((annotation) => annotation.noteIds));
  return [...authored, ...derived.filter((projection) => projection.noteIds.some((noteId) => !authoredNoteIds.has(noteId)))].sort((a, b) => a.startTick - b.startTick);
};
