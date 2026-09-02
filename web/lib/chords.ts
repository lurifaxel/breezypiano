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

const qualities: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  add9: [0, 4, 7, 14],
  madd9: [0, 3, 7, 14],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
  '9': [0, 4, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  m9: [0, 3, 7, 10, 14],
  sus4add9: [0, 5, 7, 14],
};

const qualityAliases: Record<string, string> = {
  maj: '',
  major: '',
  min: 'm',
  minor: 'm',
  M7: 'maj7',
  'Δ7': 'maj7',
  'Δ9': 'maj9',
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

const detectableQualities = Object.entries(qualities).map(([suffix, intervals]) => ({
  intervals,
  suffix,
}));

export function parseChord(value: string): ParsedChord | null {
  const compact = value.trim().replaceAll('♭', 'b').replaceAll('♯', '#').replaceAll(' ', '');
  const match = compact.match(/^([A-Ga-g])([#b]?)([^/]*)(?:\/([A-Ga-g])([#b]?))?$/);
  if (!match) return null;

  const root = `${match[1].toUpperCase()}${match[2]}`;
  const rawQuality = match[3] ?? '';
  const qualityKey = normalizeQuality(rawQuality);
  const bass = match[4] ? `${match[4].toUpperCase()}${match[5]}` : null;
  const rootPitch = pitchClasses[root];
  const intervals = qualities[qualityKey];
  const bassPitch = bass ? pitchClasses[bass] : null;
  if (rootPitch === undefined || !intervals || (bass && bassPitch === undefined)) return null;

  const names = root.includes('b') ? flatNames : sharpNames;
  const baseMidi = 60 + rootPitch;
  let midiNotes = intervals.map((interval) => baseMidi + interval);
  if (bass && bassPitch !== null) {
    const bassMidi = 48 + bassPitch;
    midiNotes = [bassMidi, ...midiNotes.filter((midi) => midi % 12 !== bassPitch)];
  }
  const noteNames = root.includes('b') || bass?.includes('b') ? flatNames : names;
  const notes = midiNotes.map((midi) => noteNames[midi % 12]);

  return {
    name: `${root}${qualityKey}${bass ? `/${bass}` : ''}`,
    notes,
    midiNotes,
  };
}

export function identifyChord(midiNotes: number[]): ParsedChord | null {
  const pitchSet = new Set(midiNotes.map((midi) => ((midi % 12) + 12) % 12));
  if (pitchSet.size < 3 || pitchSet.size > 5) return null;

  for (const rootPitch of pitchSet) {
    for (const quality of detectableQualities) {
      const expected = new Set(
        quality.intervals.map((interval) => (rootPitch + interval) % 12),
      );
      if (expected.size === pitchSet.size && [...expected].every((pitch) => pitchSet.has(pitch))) {
        return parseChord(`${sharpNames[rootPitch]}${quality.suffix}`);
      }
    }
  }
  return null;
}

function normalizeQuality(value: string): string {
  if (value in qualityAliases) return qualityAliases[value];
  const lower = value.toLowerCase();
  return qualityAliases[lower] ?? lower;
}

export function noteNames(midiNotes: number[]): string[] {
  return [...new Set(midiNotes.map((midi) => sharpNames[((midi % 12) + 12) % 12]))];
}
