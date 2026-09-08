import { parseChord } from './chords.ts';
import type { MidiSequenceNote } from './midi-sequence.ts';

const sharpNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const flatNames = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const pitchClasses: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5,
  'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
};

const normalizePitchClass = (pitch: number) => ((pitch % 12) + 12) % 12;

const transposedName = (name: string, offset: number, preferFlats: boolean) => {
  const pitch = pitchClasses[name];
  if (pitch === undefined) return name;
  return (preferFlats ? flatNames : sharpNames)[normalizePitchClass(pitch + offset)]!;
};

export const transposeChordName = (name: string, offset: number): string => {
  const compact = name.trim().replaceAll('♭', 'b').replaceAll('♯', '#').replaceAll(' ', '');
  const parsed = parseChord(compact.replace(/\*$/, ''));
  if (!parsed || !parsed.root || parsed.quality === undefined) return name;
  const match = compact.match(/^([A-Ga-g][#b]?)([^/]*)(?:\/([A-Ga-g][#b]?))?$/);
  const bass = match?.[3] ? `${match[3][0]!.toUpperCase()}${match[3].slice(1)}` : null;
  const preferFlats = offset < 0;
  const root = transposedName(parsed.root, offset, preferFlats);
  const transposedBass = bass ? transposedName(bass, offset, preferFlats) : null;
  return `${root}${parsed.quality}${transposedBass ? `/${transposedBass}` : ''}${name.trim().endsWith('*') ? '*' : ''}`;
};

export const transposeMidiNotes = (notes: readonly number[], offset: number) =>
  notes.map((note) => note + offset);

export const transposeMidiSequence = (
  sequence: readonly MidiSequenceNote[],
  offset: number,
): MidiSequenceNote[] => sequence.map((note) => ({ ...note, pitch: note.pitch + offset }));

export const transposeOffsetDisplay = (offset: number) => ({
  pitchClass: normalizePitchClass(offset),
  octaves: offset >= 0 ? Math.floor(offset / 12) : Math.ceil(offset / 12),
});
