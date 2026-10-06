import { identifyChord, noteNames } from './chords.ts';
import { SCORE_TICKS_PER_QUARTER, type ScoreGraph, type ScoreNote } from './score-graph.ts';

export type PerformanceNote = ScoreNote & { occurrenceId: string; occurrenceIndex: number; sectionRepeatIndex: number; startMs: number; durationMs: number };
export type FallingNote = PerformanceNote & { pitchLabel: string };
export type ChordProjection = { startTick: number; durationTicks: number; label: string; noteIds: string[]; provenance: 'authored' | 'derived' };
export type NotationProjection = { measureId: string; sectionId: string; startTick: number; durationTicks: number; notes: ScoreNote[]; rests: ScoreGraph['rests'] };

const bpmAt = (score: ScoreGraph, tick: number) => [...score.tempoMap].reverse().find((tempo) => tempo.startTick <= tick)?.bpm ?? 100;
const midiToLabel = (midi: number) => ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'][midi % 12]! + (Math.floor(midi / 12) - 1);

const expandSection = (score: ScoreGraph, sectionId: string) => {
  const section = score.sections.find((candidate) => candidate.id === sectionId);
  if (!section) return { notes: [] as Array<{ note: ScoreNote; startTick: number; occurrenceIndex: number }>, length: 0 };
  const measures = score.measures.filter((measure) => measure.sectionId === sectionId).sort((a, b) => a.index - b.index);
  const sectionEnd = Math.max(...measures.map((measure) => measure.startTick + measure.durationTicks), 0, ...score.chordAnnotations.filter((annotation) => annotation.noteIds.some((id) => score.notes.some((note) => note.id === id && note.sectionId === sectionId))).map((annotation) => annotation.startTick + annotation.durationTicks));
  const regions = score.repeats
    .filter((repeat) => measures.some((measure) => measure.id === repeat.startMeasureId) && measures.some((measure) => measure.id === repeat.endMeasureId))
    .map((repeat) => ({ ...repeat, startTick: score.measures.find((measure) => measure.id === repeat.startMeasureId)!.startTick, endTick: score.measures.find((measure) => measure.id === repeat.endMeasureId)!.startTick + score.measures.find((measure) => measure.id === repeat.endMeasureId)!.durationTicks }))
    .sort((a, b) => a.startTick - b.startTick);
  const expanded: Array<{ note: ScoreNote; startTick: number; occurrenceIndex: number }> = [];
  let sourceCursor = 0;
  let outputCursor = 0;
  for (const region of regions) {
    if (region.startTick < sourceCursor) continue;
    for (const note of score.notes.filter((candidate) => candidate.sectionId === sectionId && candidate.startTick >= sourceCursor && candidate.startTick < region.startTick)) expanded.push({ note, startTick: outputCursor + note.startTick - sourceCursor, occurrenceIndex: 1 });
    outputCursor += region.startTick - sourceCursor;
    const regionLength = region.endTick - region.startTick;
    for (let occurrenceIndex = 1; occurrenceIndex <= region.times; occurrenceIndex += 1) {
      for (const note of score.notes.filter((candidate) => candidate.sectionId === sectionId && candidate.startTick >= region.startTick && candidate.startTick < region.endTick)) expanded.push({ note, startTick: outputCursor + (occurrenceIndex - 1) * regionLength + note.startTick - region.startTick, occurrenceIndex });
    }
    outputCursor += regionLength * region.times;
    sourceCursor = region.endTick;
  }
  for (const note of score.notes.filter((candidate) => candidate.sectionId === sectionId && candidate.startTick >= sourceCursor)) expanded.push({ note, startTick: outputCursor + note.startTick - sourceCursor, occurrenceIndex: 1 });
  const expandedLength = Math.max(sectionEnd, outputCursor + sectionEnd - sourceCursor);
  return { notes: expanded, length: expandedLength * Math.max(1, section.repeatCount) };
};

export const compilePerformanceProjection = (score: ScoreGraph): PerformanceNote[] => {
  const performance: PerformanceNote[] = [];
  const noteTiming = new Map<string, { startTick: number; durationTicks: number }>();
  for (const annotation of score.chordAnnotations) {
    const linked = score.notes.filter((note) => annotation.noteIds.includes(note.id));
    const sequence = new Set(linked.map((note) => note.startTick)).size > 1;
    for (const note of linked) noteTiming.set(note.id, sequence
      ? { startTick: annotation.startTick + note.startTick - Math.min(...linked.map((item) => item.startTick)), durationTicks: note.durationTicks }
      : { startTick: annotation.startTick, durationTicks: annotation.durationTicks });
  }
  let timelineTick = 0;
  for (const section of score.sections) {
    const expanded = expandSection(score, section.id);
    const sectionNotes = expanded.notes;
    const sectionLength = expanded.length / Math.max(1, section.repeatCount);
    for (let sectionOccurrence = 1; sectionOccurrence <= Math.max(1, section.repeatCount); sectionOccurrence += 1) {
      for (const item of sectionNotes) {
        const timing = noteTiming.get(item.note.id) ?? { startTick: item.note.startTick, durationTicks: item.note.durationTicks };
        const startTick = timelineTick + (sectionOccurrence - 1) * sectionLength + item.startTick + timing.startTick - item.note.startTick;
        const millisecondsPerTick = 60000 / (bpmAt(score, item.startTick) * SCORE_TICKS_PER_QUARTER);
        performance.push({ ...item.note, startTick, durationTicks: timing.durationTicks, occurrenceId: `${item.note.id}:${sectionOccurrence === 1 ? item.occurrenceIndex : `${sectionOccurrence}.${item.occurrenceIndex}`}`, occurrenceIndex: item.occurrenceIndex, sectionRepeatIndex: sectionOccurrence - 1, startMs: startTick * millisecondsPerTick, durationMs: timing.durationTicks * millisecondsPerTick });
      }
    }
    timelineTick += expanded.length;
  }
  return performance.sort((a, b) => a.startTick - b.startTick || a.id.localeCompare(b.id));
};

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
