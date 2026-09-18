import { validateScoreGraph, type ScoreGraph, type ScoreNote, type ScoreValidationError, type WrittenPitch } from './score-graph.ts';

export type ScoreCommand =
  | { type: 'add_note'; note: Omit<ScoreNote, 'pitch'> & { pitch: { midi: number; written?: WrittenPitch } } }
  | { type: 'remove_note'; noteId: string }
  | { type: 'add_chord_annotation'; annotation: ScoreGraph['chordAnnotations'][number] }
  | { type: 'set_repeat_region'; repeat: ScoreGraph['repeats'][number] }
  | { type: 'set_tempo'; startTick: number; bpm: number };

export type ScoreCommandResult = { ok: true; value: ScoreGraph } | { ok: false; errors: ScoreValidationError[] };

const pitchSteps = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B'] as const;
const pitchAlters = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
const writtenPitch = (midi: number): WrittenPitch => ({ step: pitchSteps[midi % 12]!, alter: pitchAlters[midi % 12]!, octave: Math.floor(midi / 12) - 1 });
const commandError = (path: string, message: string): ScoreCommandResult => ({ ok: false, errors: [{ path, message }] });

export const applyScoreCommand = (score: ScoreGraph, command: ScoreCommand): ScoreCommandResult => {
  if (command.type === 'add_note') {
    if (score.notes.some((note) => note.id === command.note.id)) return commandError('note.id', `duplicate id: ${command.note.id}`);
    const note: ScoreNote = { ...command.note, pitch: { midi: command.note.pitch.midi, written: command.note.pitch.written ?? writtenPitch(command.note.pitch.midi) } };
    const next = { ...score, notes: [...score.notes, note] };
    const errors = validateScoreGraph(next);
    return errors.length ? { ok: false, errors } : { ok: true, value: next };
  }
  if (command.type === 'remove_note') {
    if (!score.notes.some((note) => note.id === command.noteId)) return commandError('noteId', `unknown note reference: ${command.noteId}`);
    if (score.chordAnnotations.some((annotation) => annotation.noteIds.includes(command.noteId)) || score.relations.some((relation) => relation.noteIds.includes(command.noteId))) return commandError('noteId', 'cannot remove a referenced note');
    return { ok: true, value: { ...score, notes: score.notes.filter((note) => note.id !== command.noteId) } };
  }
  if (command.type === 'add_chord_annotation') {
    const next = { ...score, chordAnnotations: [...score.chordAnnotations, command.annotation] };
    const errors = validateScoreGraph(next);
    return errors.length ? { ok: false, errors } : { ok: true, value: next };
  }
  if (command.type === 'set_repeat_region') {
    const next = { ...score, repeats: [...score.repeats.filter((repeat) => repeat.id !== command.repeat.id), command.repeat] };
    const errors = validateScoreGraph(next);
    return errors.length ? { ok: false, errors } : { ok: true, value: next };
  }
  if (!Number.isFinite(command.bpm) || command.bpm < 20 || command.bpm > 300 || !Number.isInteger(command.startTick) || command.startTick < 0) return commandError('tempo', 'tempo entries require a valid tick and BPM');
  const next = { ...score, tempoMap: [...score.tempoMap.filter((tempo) => tempo.startTick !== command.startTick), { startTick: command.startTick, bpm: command.bpm }].sort((a, b) => a.startTick - b.startTick) };
  const errors = validateScoreGraph(next);
  return errors.length ? { ok: false, errors } : { ok: true, value: next };
};
