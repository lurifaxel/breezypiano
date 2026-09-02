export type ParsedChord = {
  name: string;
  notes: string[];
  midiNotes: number[];
};

const pitchClasses: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
};

const qualities: Record<string, { label: string; intervals: number[] }> = {
  '': { label: 'major', intervals: [0, 4, 7] },
  maj: { label: 'major', intervals: [0, 4, 7] },
  m: { label: 'minor', intervals: [0, 3, 7] },
  min: { label: 'minor', intervals: [0, 3, 7] },
  dim: { label: 'diminished', intervals: [0, 3, 6] },
  aug: { label: 'augmented', intervals: [0, 4, 8] },
  sus2: { label: 'suspended second', intervals: [0, 2, 7] },
  sus4: { label: 'suspended fourth', intervals: [0, 5, 7] },
};

const sharpNames = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
];

const flatNames = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
];

const detectableQualities = [
  { suffix: '', intervals: [0, 4, 7] },
  { suffix: 'm', intervals: [0, 3, 7] },
  { suffix: 'dim', intervals: [0, 3, 6] },
  { suffix: 'aug', intervals: [0, 4, 8] },
  { suffix: 'sus2', intervals: [0, 2, 7] },
  { suffix: 'sus4', intervals: [0, 5, 7] },
];

export function parseChord(value: string): ParsedChord | null {
  const match = value.trim().match(/^([A-Ga-g])([#b]?)(maj|min|m|dim|aug|sus2|sus4)?$/);
  if (!match) return null;

  const root = `${match[1].toUpperCase()}${match[2]}`;
  const qualityKey = match[3] ?? '';
  const rootPitch = pitchClasses[root];
  const quality = qualities[qualityKey];
  if (rootPitch === undefined || !quality) return null;

  const names = root.includes('b') ? flatNames : sharpNames;
  const baseMidi = 60 + rootPitch;
  const midiNotes = quality.intervals.map((interval) => baseMidi + interval);
  const notes = midiNotes.map((midi) => names[midi % 12]);
  const symbol = qualityKey === 'min' ? 'm' : qualityKey;

  return {
    name: `${root}${symbol}`,
    notes,
    midiNotes,
  };
}

export function identifyChord(midiNotes: number[]): ParsedChord | null {
  const pitchSet = new Set(midiNotes.map((midi) => ((midi % 12) + 12) % 12));
  if (pitchSet.size !== 3) return null;

  for (const rootPitch of pitchSet) {
    for (const quality of detectableQualities) {
      const expected = quality.intervals.map((interval) => (rootPitch + interval) % 12);
      if (expected.every((pitch) => pitchSet.has(pitch))) {
        return parseChord(`${sharpNames[rootPitch]}${quality.suffix}`);
      }
    }
  }
  return null;
}

export function noteNames(midiNotes: number[]): string[] {
  return [...new Set(midiNotes.map((midi) => sharpNames[((midi % 12) + 12) % 12]))];
}
