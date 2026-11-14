import { Key } from 'tonal';

import { parseChord, type ParsedChord } from './chords.ts';

export type SongKey = { tonic: string; mode: 'major' | 'minor'; label: string };
export type SongChordOverviewItem = {
  name: string;
  midiNotes: number[];
  romanNumeral: string;
  root?: string;
  quality?: string;
  bass?: string;
  inversion?: number;
};
export type SongChordOverview = {
  chords: SongChordOverviewItem[];
  startMidi: number;
  endMidi: number;
  tonicMidi: number;
};

export const songChordOverviewKeyboardRange = (tonicMidi: number, midiNotes: number[]) => {
  const isBlackKey = (midi: number) => [1, 3, 6, 8, 10].includes(((midi % 12) + 12) % 12);
  let startMidi = Math.min(tonicMidi, ...midiNotes) - 2;
  let endMidi = Math.max(Math.max(tonicMidi, ...midiNotes) + 2, startMidi + 12);
  const startsOnBlackKey = isBlackKey(startMidi);
  while (isBlackKey(startMidi)) startMidi -= 1;
  if (startsOnBlackKey) {
    startMidi -= 2;
    while (isBlackKey(startMidi)) startMidi -= 1;
  }
  startMidi -= 1;
  while (isBlackKey(startMidi)) startMidi -= 1;
  while (isBlackKey(endMidi)) endMidi += 1;
  return { startMidi, endMidi };
};

const pitchClasses: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1, Cb: 11, 'B#': 0, D: 2, 'D#': 3, Eb: 3, E: 4, Fb: 4, 'E#': 5, F: 5,
  'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11,
};
const sharpNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const flatNames = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const romanDegrees = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const pitchClass = (note: string) => pitchClasses[note];
const normalizePitch = (pitch: number) => ((pitch % 12) + 12) % 12;

export const parseSongKey = (value: string): SongKey | null => {
  const compact = value.trim().replaceAll('♭', 'b').replaceAll('♯', '#');
  const match = compact.match(/^([A-Ga-g])([#b]?)(?:\s*(major|minor|maj|min|m))?$/i);
  if (!match) return null;
  const tonic = `${match[1]!.toUpperCase()}${match[2]}`;
  if (!(tonic in pitchClasses)) return null;
  const mode = /^(minor|min|m)$/i.test(match[3] ?? '') ? 'minor' : 'major';
  return { tonic, mode, label: `${tonic}${mode === 'minor' ? 'm' : ''}` };
};

export const songKeyFromSignature = (fifths: number, mode: 'major' | 'minor') => {
  const majorTonic = Key.majorTonicFromKeySignature(Math.max(-7, Math.min(7, fifths))) ?? 'C';
  if (mode === 'major') return majorTonic;
  return `${Key.majorKey(majorTonic).minorRelative ?? 'A'}m`;
};

export const transposeSongKey = (value: string, offset: number): string => {
  const key = parseSongKey(value);
  if (!key || !Number.isFinite(offset)) return value;
  if (!offset) return key.label;
  const names = key.tonic.includes('b') ? flatNames
    : key.tonic.includes('#') ? sharpNames
      : offset < 0 ? flatNames : sharpNames;
  const tonic = names[normalizePitch(pitchClass(key.tonic) + offset)]!;
  return `${tonic}${key.mode === 'minor' ? 'm' : ''}`;
};

export const songKeyForEdit = (displayedKey: string, transposeOffset: number): string | null =>
  parseSongKey(displayedKey) ? transposeSongKey(displayedKey, -transposeOffset) : null;

const nearestMidi = (pitch: number, reference: number) => {
  const octave = Math.round((reference - pitch) / 12);
  const candidates = [pitch + (octave - 1) * 12, pitch + octave * 12, pitch + (octave + 1) * 12];
  return candidates.reduce((closest, candidate) =>
    Math.abs(candidate - reference) < Math.abs(closest - reference) ? candidate : closest,
  );
};

const scaleFor = (key: SongKey) => key.mode === 'major'
  ? Key.majorKey(key.tonic).scale
  : Key.minorKey(key.tonic).natural.scale;

const romanNumeralForChord = (chord: ParsedChord, key: SongKey): string => {
  if (!chord?.root || chord.quality === undefined || !chord.intervals?.length) return '';
  const scale = scaleFor(key);
  const degreeIndex = scale.findIndex((note) => note[0] === chord.root![0]);
  if (degreeIndex < 0) return '';
  const scalePitch = pitchClass(scale[degreeIndex]!);
  const rootPitch = pitchClass(chord.root);
  if (scalePitch === undefined || rootPitch === undefined) return '';
  const difference = ((rootPitch - scalePitch + 18) % 12) - 6;
  const accidental = difference < 0 ? '♭'.repeat(-difference) : '♯'.repeat(difference);
  const quality = chord.quality;
  const minor = quality === 'm' || (quality.startsWith('m') && !quality.startsWith('maj')) || quality.startsWith('dim');
  const numeral = romanDegrees[degreeIndex]!;
  let suffix = '';
  if (quality.startsWith('dim')) suffix = quality.includes('7') ? '°7' : '°';
  else if (quality.startsWith('m7b5')) suffix = 'ø7';
  else if (quality.startsWith('aug')) suffix = `+${quality.slice(3)}`;
  else if (minor) suffix = quality.slice(1);
  else if (quality.startsWith('maj')) suffix = quality;
  else if (quality && quality !== 'm') suffix = quality;
  const chordNumeral = `${accidental}${minor ? numeral.toLowerCase() : numeral}${suffix}`;
  const bass = chord.bass;
  if (!bass) return chordNumeral;
  const bassPitch = pitchClass(bass);
  if (bassPitch === undefined) return chordNumeral;
  const intervalIndex = chord.inversion ?? -1;
  if (intervalIndex === 0) return chordNumeral;
  if (intervalIndex > 0) {
    const figures = chord.intervals.length === 3 ? ['', '⁶', '⁶⁴']
      : chord.intervals.length === 4 ? ['', '⁶⁵', '⁴³', '⁴²']
        : ['', '⁶', '⁶⁴', '⁶⁵', '⁴³', '⁴²'];
    return `${chordNumeral.replace(/7$/, '')}${figures[intervalIndex] ?? `⁄${intervalIndex + 1}`}`;
  }
  const bassDegreeIndex = scale.findIndex((note) => note[0] === bass[0]);
  if (bassDegreeIndex >= 0) {
    const bassScalePitch = pitchClass(scale[bassDegreeIndex]!);
    const bassDifference = ((bassPitch - bassScalePitch + 18) % 12) - 6;
    const bassAccidental = bassDifference < 0 ? '♭'.repeat(-bassDifference) : '♯'.repeat(bassDifference);
    return `${chordNumeral}/${bassAccidental}${romanDegrees[bassDegreeIndex]}`;
  }
  return chordNumeral;
};

export const buildSongChordOverview = (chordNames: string[], songKey: string, voicings = new Map<string, number[]>()): SongChordOverview => {
  const key = parseSongKey(songKey) ?? parseSongKey('C')!;
  const tonicPitch = pitchClass(key.tonic)!;
  const tonicMidi = 60 + tonicPitch;
  const seen = new Set<string>();
  const chords: SongChordOverviewItem[] = [];

  for (const rawName of chordNames) {
    if (rawName.endsWith('*')) continue;
    const chord = parseChord(rawName);
    if (!chord?.root || chord.quality === undefined || !chord.intervals?.length) continue;
    const name = chord.name;
    if (seen.has(name)) continue;
    seen.add(name);
    const rootPitch = pitchClass(chord.root);
    if (rootPitch === undefined) continue;
    const rootMidi = nearestMidi(rootPitch, tonicMidi);
    const midiNotes = voicings.get(name) ?? chord.intervals.map((interval) => rootMidi + interval);
    const bass = chord.bass;
    const bassPitch = bass ? pitchClass(bass) : undefined;
    if (!voicings.has(name) && bassPitch !== undefined && !chord.intervals.some((interval) => normalizePitch(rootPitch + interval) === bassPitch)) {
      midiNotes.push(nearestMidi(bassPitch, rootMidi));
    }
    chords.push({
      name,
      root: chord.root,
      quality: chord.quality,
      bass,
      inversion: chord.inversion,
      midiNotes: [...new Set(midiNotes)].sort((a, b) => a - b),
      romanNumeral: romanNumeralForChord(chord, key),
    });
  }

  const keyboardRanges = chords.map((chord) => songChordOverviewKeyboardRange(tonicMidi, chord.midiNotes));
  const overviewRange = keyboardRanges.length
    ? {
        startMidi: Math.min(...keyboardRanges.map(({ startMidi }) => startMidi)),
        endMidi: Math.max(...keyboardRanges.map(({ endMidi }) => endMidi)),
      }
    : { startMidi: tonicMidi - 2, endMidi: tonicMidi + 2 };
  return {
    chords,
    ...overviewRange,
    tonicMidi,
  };
};
