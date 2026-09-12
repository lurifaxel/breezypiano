import { parseChord } from './chords.ts';
import type { MidiSequenceNote } from './midi-sequence.ts';

export type AiVisual =
  | { type: 'chord'; chord: string }
  | { type: 'sequence'; name?: string; notes: MidiSequenceNote[] };

export function validateAiVisual(value: unknown): AiVisual | null {
  if (!value || typeof value !== 'object') return null;
  const candidate = value as Record<string, unknown>;
  if (candidate.type === 'chord' && typeof candidate.chord === 'string' && parseChord(candidate.chord)) {
    return { type: 'chord', chord: candidate.chord };
  }
  if (candidate.type === 'sequence' && Array.isArray(candidate.notes) && candidate.notes.every((note) => {
    if (!note || typeof note !== 'object') return false;
    const item = note as Record<string, unknown>;
    return typeof item.pitch === 'number' && Number.isFinite(item.pitch)
      && typeof item.start === 'number' && Number.isFinite(item.start) && item.start >= 0
      && typeof item.duration === 'number' && Number.isFinite(item.duration) && item.duration >= 0;
  })) {
    return { type: 'sequence', name: typeof candidate.name === 'string' ? candidate.name : undefined, notes: candidate.notes as MidiSequenceNote[] };
  }
  return null;
}
