import { Chord, ChordType, Interval } from 'tonal';

export type ParsedChord = {
  name: string;
  displayName?: string;
  notes: string[];
  midiNotes: number[];
  root?: string;
  quality?: string;
  inversion?: number;
  intervals?: number[];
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

const qualityAliases: Record<string, string> = {
  maj: '',
  major: '',
  min: 'm',
  minor: 'm',
  '-': 'm',
  add2: 'add9',
  M7: 'maj7',
  Δ7: 'maj7',
  Δ9: 'maj9',
  M: '',
  '^': '',
  M9: 'maj9',
  M11: 'maj11',
  M13: 'maj13',
  min7: 'm7',
  min9: 'm9',
  min11: 'm11',
  min13: 'm13',
  o: 'dim',
  o7: 'dim7',
  '+7': 'aug7',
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

export function parseChord(value: string): ParsedChord | null {
  const compact = value
    .trim()
    .replaceAll('♭', 'b')
    .replaceAll('♯', '#')
    .replaceAll(' ', '');
  const match = compact.match(
    /^([A-Ga-g])([#b]?)([^/]*)(?:\/([A-Ga-g])([#b]?))?$/,
  );
  if (!match) return null;

  const root = `${match[1].toUpperCase()}${match[2]}`;
  const rawQuality = match[3] ?? '';
  const qualityKey = normalizeQuality(rawQuality);
  const bass = match[4] ? `${match[4].toUpperCase()}${match[5]}` : null;
  const rootPitch = pitchClasses[root];
  const tonalChord = Chord.get(`${root}${qualityKey}`);
  const bassPitch = bass ? pitchClasses[bass] : null;
  if (
    rootPitch === undefined ||
    tonalChord.empty ||
    (bass && bassPitch === undefined)
  )
    return null;

  const intervals = tonalChord.intervals
    .map(intervalSemitones)
    .filter((interval): interval is number => interval !== undefined);
  if (!intervals.length) return null;
  const names = root.includes('b') ? flatNames : sharpNames;
  const baseMidi = 60 + rootPitch;
  const baseNoteNames = tonalChord.notes;
  let midiNotes = intervals.map((interval) => baseMidi + interval);
  let chordNotes = baseNoteNames;
  if (bass && bassPitch !== null) {
    const bassMidi = 48 + bassPitch;
    midiNotes = [
      bassMidi,
      ...midiNotes.filter((midi) => midi % 12 !== bassPitch),
    ];
    const bassName = bass.includes('b') ? bass : baseNoteNames.find((note) => pitchClasses[note] === bassPitch) ?? bass;
    chordNotes = [bassName, ...baseNoteNames.filter((note) => pitchClasses[note] !== bassPitch)];
  }
  const notes = chordNotes.length === midiNotes.length
    ? chordNotes
    : midiNotes.map((midi) => names[midi % 12]);
  const displayName = tonalChord.name.trim() || friendlyChordName(root, qualityKey);

  const parsed: ParsedChord = {
    name: `${root}${qualityKey}${bass ? `/${bass}` : ''}`,
    notes,
    midiNotes,
  };
  Object.defineProperties(parsed, {
    displayName: {
      value: bass ? `${displayName} over ${bass}` : displayName,
      enumerable: false,
    },
    root: { value: root, enumerable: false },
    quality: { value: qualityKey, enumerable: false },
    intervals: { value: intervals, enumerable: false },
    inversion: {
      value:
        bass && bassPitch !== null
          ? inversionForBass(intervals, rootPitch, bassPitch)
          : 0,
      enumerable: false,
    },
  });
  return parsed;
}

/** Return each chord-tone inversion, with notes arranged in ascending MIDI order. */
export function chordInversions(chord: ParsedChord): ParsedChord[] {
  if (!chord.root || chord.quality === undefined) return [chord];
  const intervals = chord.intervals;
  const rootPitch = pitchClasses[chord.root];
  if (!intervals || rootPitch === undefined) return [chord];
  const baseMidi = 60 + rootPitch;
  const names = chord.root.includes('b') ? flatNames : sharpNames;
  const baseNames = chord.notes;
  return intervals.map((_, inversion) => {
    const midiNotes = intervals.map((_, index) => {
      const rotatedIndex = (index + inversion) % intervals.length;
      const octave = index + inversion >= intervals.length ? 12 : 0;
      return baseMidi + intervals[rotatedIndex] + octave;
    });
    const inverted: ParsedChord = {
      name: `${chord.root}${chord.quality}${inversion ? `/${names[midiNotes[0] % 12]}` : ''}`,
      notes: intervals.map((_, index) => {
        const rotatedIndex = (index + inversion) % intervals.length;
        return baseNames[rotatedIndex] ?? names[midiNotes[index] % 12];
      }),
      midiNotes,
      root: chord.root,
      quality: chord.quality,
      inversion,
    };
    Object.defineProperty(inverted, 'displayName', {
      value: chord.displayName,
      enumerable: false,
    });
    return inverted;
  });
}

export function inversionName(inversion: number): string {
  if (inversion === 0) return 'Root position';
  const suffix = inversion === 1 ? 'st' : inversion === 2 ? 'nd' : inversion === 3 ? 'rd' : 'th';
  return `${inversion}${suffix} inversion`;
}

export function identifyChord(midiNotes: number[]): ParsedChord | null {
  return identifyChordCandidates(midiNotes)[0] ?? null;
}

export function identifyChordCandidates(midiNotes: number[]): ParsedChord[] {
  const pitchSet = new Set(midiNotes.map((midi) => ((midi % 12) + 12) % 12));
  if (pitchSet.size < 3 || pitchSet.size > 7) return [];

  const candidates: { chord: ParsedChord; score: number }[] = [];
  for (const rootPitch of pitchSet) {
    for (const type of ChordType.all()) {
      const intervals = type.intervals
        .map(intervalSemitones)
        .filter((interval): interval is number => interval !== undefined);
      const expected = new Set(intervals.map((interval) => (rootPitch + interval) % 12));
      if (expected.size !== pitchSet.size || [...expected].some((pitch) => !pitchSet.has(pitch))) continue;
      for (const alias of type.aliases) {
        const chord = parseChord(`${sharpNames[rootPitch]}${alias}`);
        if (chord) {
          const numericAlias = /^\d+$/.test(alias);
          candidates.push({
            chord,
            score:
              alias.length +
              (alias.includes('#') ? 1 : 0) +
              (numericAlias ? 10 : 0),
          });
        }
      }
    }
  }
  candidates.sort((a, b) => a.score - b.score || a.chord.name.localeCompare(b.chord.name));
  const seen = new Set<string>();
  return candidates
    .map(({ chord }) => chord)
    .filter((chord) => {
      const identity = `${chord.displayName ?? chord.name}|${chord.notes.join(',')}`;
      return !seen.has(identity) && seen.add(identity);
    });
}

function normalizeQuality(value: string): string {
  if (value in qualityAliases) return qualityAliases[value];
  const lower = value.toLowerCase();
  return qualityAliases[lower] ?? lower;
}

function friendlyChordName(root: string, quality: string): string {
  const names: Record<string, string> = {
    '': 'major',
    m: 'minor',
    dim: 'diminished',
    dim7: 'fully diminished seventh',
    m7b5: 'half-diminished seventh',
    aug: 'augmented',
    aug7: 'augmented seventh',
    add9: 'added ninth',
    madd9: 'minor added ninth',
  };
  return `${root} ${names[quality] ?? (quality || 'chord')}`;
}

function intervalSemitones(interval: string): number | undefined {
  return Interval.semitones(interval);
}

function inversionForBass(
  intervals: number[],
  rootPitch: number,
  bassPitch: number,
): number | undefined {
  const index = intervals.findIndex(
    (interval) => (rootPitch + interval) % 12 === bassPitch,
  );
  return index < 0 ? undefined : index;
}

export function noteNames(midiNotes: number[]): string[] {
  return [
    ...new Set(midiNotes.map((midi) => sharpNames[((midi % 12) + 12) % 12])),
  ];
}
