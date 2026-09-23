import { parseChord } from './chords.ts';
import type { MidiSequenceNote } from './midi-sequence.ts';

export type AiVisual =
  | { type: 'chord'; chord: string; description?: string; benefit?: string }
  | { type: 'sequence'; name?: string; bpm?: number; notes: MidiSequenceNote[]; description?: string; benefit?: string };

const MIN_PITCH = 21;
const MAX_PITCH = 108;
const DEFAULT_BPM = 100;

const normalizeSequenceNotes = (notes: MidiSequenceNote[], bpm = DEFAULT_BPM) => {
  const compactTiming = Math.max(...notes.map((note) => note.start + note.duration)) <= 32;
  return compactTiming
    ? notes.map((note) => ({ ...note, start: note.start * (60000 / bpm), duration: note.duration * (60000 / bpm) }))
    : notes;
};

export const sequenceDuration = (notes: readonly MidiSequenceNote[]) =>
  Math.max(0, ...notes.map((note) => note.start + note.duration));

export const activeSequenceNotesAt = (notes: readonly MidiSequenceNote[], elapsed: number) =>
  [...new Set(notes.filter((note) => elapsed >= note.start && elapsed < note.start + note.duration).map((note) => note.pitch))];

export function validateAiVisual(value: unknown): AiVisual | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Record<string, unknown>;
  if (candidate.type === 'chord' && typeof candidate.chord === 'string' && parseChord(candidate.chord)) {
    return {
      type: 'chord',
      chord: candidate.chord,
      ...(typeof candidate.description === 'string' ? { description: candidate.description } : {}),
      ...(typeof candidate.benefit === 'string' ? { benefit: candidate.benefit } : {}),
    };
  }
  if (candidate.type === 'sequence' && Array.isArray(candidate.notes) && candidate.notes.length > 0 && candidate.notes.length <= 128 && candidate.notes.every((note) => {
    if (!note || typeof note !== 'object') return false;
    const item = note as Record<string, unknown>;
    return typeof item.pitch === 'number' && Number.isInteger(item.pitch) && item.pitch >= MIN_PITCH && item.pitch <= MAX_PITCH
      && typeof item.start === 'number' && Number.isFinite(item.start) && item.start >= 0
      && typeof item.duration === 'number' && Number.isFinite(item.duration) && item.duration > 0;
  })) {
    const bpm = candidate.bpm === undefined || candidate.bpm === null ? DEFAULT_BPM : typeof candidate.bpm === 'number' ? candidate.bpm : null;
    if (bpm === null || !Number.isInteger(bpm) || bpm < 40 || bpm > 240) return null;
    return {
      type: 'sequence',
      ...(typeof candidate.name === 'string' ? { name: candidate.name } : {}),
      ...(typeof candidate.bpm === 'number' ? { bpm } : {}),
      notes: normalizeSequenceNotes(candidate.notes as MidiSequenceNote[], bpm),
      ...(typeof candidate.description === 'string' ? { description: candidate.description } : {}),
      ...(typeof candidate.benefit === 'string' ? { benefit: candidate.benefit } : {}),
    };
  }
  return null;
}
