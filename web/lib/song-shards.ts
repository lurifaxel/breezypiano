import type { MidiSequenceNote } from './midi-sequence.ts';

export type ChordShardMode = 'chord' | 'sequence';

export const CHORD_SHARD_DURATION_MS = 1200;

export function defaultChordShardMode(
  mode: ChordShardMode | undefined,
  sequence: readonly MidiSequenceNote[] = [],
): ChordShardMode {
  return mode ?? (sequence.length ? 'sequence' : 'chord');
}

export function chordShardSequence(
  pitches: readonly number[],
  mode: ChordShardMode = 'chord',
  sequence: readonly MidiSequenceNote[] = [],
): MidiSequenceNote[] {
  if (mode === 'sequence' && sequence.length) return sequence.map((note) => ({ ...note }));
  return pitches.map((pitch) => ({ pitch, start: 0, duration: CHORD_SHARD_DURATION_MS }));
}
