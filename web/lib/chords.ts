import { Chord, ChordType, Interval } from 'tonal';

import { logAppEvent } from './app-logger.ts';

export type ParsedChord = {
  name: string;
  displayName?: string;
  notes: string[];
  midiNotes: number[];
  root?: string;
  quality?: string;
  bass?: string;
  inversion?: number;
  intervals?: number[];
};

export type ChordTheory = {
  formula: string;
  character: string;
  voicing: string;
  history: string;
  commonUse: string;
};

export type ChordAnalysis = {
  chord: ParsedChord;
  confidence: 'exact' | 'likely';
  inversion: number;
  omittedNotes: string[];
};

export type ParsedTone = {
  name: string;
  midi: number;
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

const normalizeMidiPitch = (midi: number) => ((midi % 12) + 12) % 12;
const loggedMissingTheoryQualities = new Set<string>();
const intervalLabels = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♯5', '6', '♭7', '7', '8', '♭9', '9', '♯9', '10', '11', '♯11', '12', '♭13', '13'];

export function parseTone(value: string): ParsedTone | null {
  const compact = value
    .trim()
    .replaceAll('♭', 'b')
    .replaceAll('♯', '#')
    .replaceAll(' ', '');
  const match = compact.match(/^([A-Ga-g])([#b]?)(-?\d+)$/);
  if (!match) return null;
  const pitchName = `${match[1].toUpperCase()}${match[2]}`;
  const pitch = pitchClasses[pitchName];
  const octave = Number(match[3]);
  if (pitch === undefined || !Number.isInteger(octave)) return null;
  const midi = (octave + 1) * 12 + pitch;
  if (midi < 21 || midi > 108) return null;
  return { name: `${pitchName.toLowerCase()}${octave}`, midi };
}

export function parseToneAsChord(value: string): ParsedChord | null {
  const tone = parseTone(value);
  if (!tone) return null;
  return { name: tone.name, notes: [tone.name], midiNotes: [tone.midi], quality: 'tone' };
}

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
  const displayName = friendlyChordName(root, qualityKey);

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
    bass: { value: bass ?? undefined, enumerable: false },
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

/** Return short, plain-language theory pointers for an identified voicing. */
export function chordTheory(chord: ParsedChord): ChordTheory {
  const quality = chord.quality ?? '';
  const formulas: Record<string, string> = {
    '': '1–3–5',
    5: '1–5',
    m: '1–♭3–5',
    dim: '1–♭3–♭5',
    dim7: '1–♭3–♭5–♭♭7',
    m7b5: '1–♭3–♭5–♭7',
    aug: '1–3–♯5',
    aug7: '1–3–♯5–♭7',
    7: '1–3–5–♭7',
    maj7: '1–3–5–7',
    m7: '1–♭3–5–♭7',
    sus2: '1–2–5',
    sus4: '1–4–5',
    add9: '1–3–5–9',
    madd9: '1–♭3–5–9',
    6: '1–3–5–6',
    m6: '1–♭3–5–6',
    9: '1–3–5–♭7–9',
    m9: '1–♭3–5–♭7–9',
    maj9: '1–3–5–7–9',
    11: '1–3–5–♭7–9–11',
    m11: '1–♭3–5–♭7–9–11',
    13: '1–3–5–♭7–9–13',
    m13: '1–♭3–5–♭7–9–13',
    '7#9': '1–3–5–♭7–♯9',
  };
  const characters: Record<string, string> = {
    '': 'Bright and stable. Major chords often feel resolved or at rest.',
    5: 'Open and powerful. The missing third leaves the harmony neither major nor minor.',
    m: 'Warm and darker. Minor chords often sound reflective or inward.',
    dim: 'Tense and unstable. It naturally wants to move somewhere else.',
    dim7: 'Highly tense and symmetrical, with several possible resolutions.',
    m7b5: 'Tense but softer than a fully diminished chord, common in minor keys.',
    aug: 'Bright but unsettled, with an upward pull in the fifth.',
    aug7: 'Bright and tense, combining the augmented fifth with dominant pull.',
    7: 'Strong dominant pull. It often resolves down a fifth to a new tonic.',
    maj7: 'Open and colorful, with a gentle pull from the major seventh.',
    m7: 'Relaxed and soulful, common in modal, jazz, and pop progressions.',
    sus2: 'Open and ambiguous because the third is replaced by the second.',
    sus4: 'Suspended and expectant because the third is replaced by the fourth.',
    '7#9': 'Raw and tense, with dominant pull sharpened by the altered ninth.',
  };
  const histories: Record<string, string> = {
    '': 'Major triads are foundational in Western tonal music, from classical harmony to modern songwriting.',
    5: 'Power chords became central to rock guitar and other amplified styles because their open fifths stay clear under distortion.',
    m: 'Minor triads are foundational in Western tonal music, often used to shade familiar progressions darker.',
    dim: 'Diminished harmony became important in common-practice harmony as a way to intensify motion between chords.',
    dim7: 'Fully diminished sevenths became especially useful in classical and Romantic harmony because their symmetry allows flexible resolution.',
    m7b5: 'Half-diminished sevenths became a familiar color in late Romantic harmony, jazz, and minor-key progressions.',
    aug: 'Augmented harmony became a distinctive color in Romantic, impressionist, and twentieth-century music.',
    aug7: 'Augmented sevenths became a vivid dominant color in jazz, blues, and modern popular harmony.',
    7: 'The dominant seventh became central to tonal harmony because of its strong pull toward the tonic.',
    maj7: 'Major sevenths became especially prominent in late Romantic harmony, jazz, and twentieth-century popular music.',
    m7: 'Minor sevenths became a defining sound in jazz, blues, funk, soul, and modal music.',
    sus2: 'Suspended sonorities appear across folk, pop, rock, and twentieth-century harmony as open alternatives to triads.',
    sus4: 'Suspended fourths have long supported melodic motion between the fourth and third in many musical styles.',
    '7#9': 'Altered dominant colors became especially prominent in jazz and later blues, funk, and rock harmony.',
  };
  const commonUses: Record<string, string> = {
    '': 'Often serves as a tonic or other stable point, and commonly moves to a related minor or dominant chord.',
    5: 'Often supports rock, pop, and accompaniment patterns when a strong open root-and-fifth sound is wanted.',
    m: 'Often serves as a tonic in a minor key or as a contrasting color inside a major-key progression.',
    dim: 'Often connects neighboring chords or leads upward by semitone into a more stable harmony.',
    dim7: 'Often acts as a passing chord or dominant substitute, resolving to several possible destinations.',
    m7b5: 'Often appears on the second scale degree of a minor key and moves toward a dominant seventh.',
    aug: 'Often prolongs a dominant or tonic area, creating a sense of lift before the harmony changes.',
    aug7: 'Often intensifies a dominant passage or leads chromatically into a new chord.',
    7: 'Usually functions as a dominant and resolves down a fifth, or up a fourth, to a tonic.',
    maj7: 'Often functions as a tonic, adding color without losing the feeling of stability.',
    m7: 'Often supports the tonic or subdominant in jazz, pop, soul, and modal progressions.',
    sus2: 'Often replaces a major or minor triad when an open, unresolved texture is wanted.',
    sus4: 'Often delays the third, then resolves downward into a major or minor triad.',
    '7#9': 'Often heightens a dominant chord before a strong resolution or blues-colored cadence.',
  };
  const bass = chord.notes[0] ?? chord.root ?? 'the lowest note';
  const root = chord.root ?? 'the root';
  const inversion = chord.inversion ?? 0;
  const theoryIntervals = chord.intervals ?? (chord.root && chord.quality !== undefined
    ? parseChord(`${chord.root}${chord.quality}`)?.intervals
    : undefined);
  const hasAlternateBass =
    chord.name.includes('/') && chord.inversion === undefined;
  const hasKnownTheory = quality in formulas && quality in characters && quality in histories && quality in commonUses;
  if (!hasAlternateBass && !hasKnownTheory && !loggedMissingTheoryQualities.has(quality)) {
    loggedMissingTheoryQualities.add(quality);
    logAppEvent('chord.theory.missing', { chordName: chord.name, quality }, 'warn', 'breezypiano:chords');
  }
  const formula = hasAlternateBass
    ? `${chord.notes.slice(1).join('–')} over ${bass}`
    : formulas[quality] ?? theoryIntervals?.map((interval) => intervalLabels[interval] ?? `+${interval}`).join('–') ?? 'Chord tones built from the root and its extensions.';
  const character = hasAlternateBass
    ? `The ${root} chord stays recognizable, while the alternate ${bass} bass adds openness and harmonic tension.`
    : characters[quality] ?? 'Its character comes from the intervals above the root.';
  const voicing = hasAlternateBass
    ? `${bass} is in the bass beneath the ${root} chord, so this is an alternate-bass slash chord.`
    : inversion === 0
      ? `${root} is in the bass, so this is root position.`
      : `${bass} is in the bass, making this the ${inversionName(inversion).toLowerCase()}. The chord quality stays the same; only the voicing changes.`;
  const history = hasAlternateBass
    ? 'Slash-chord notation developed through lead-sheet practice, becoming especially common in jazz and later popular music charts.'
    : histories[quality] ?? 'This chord type appears across many periods and styles, with its role shaped by the surrounding harmony.';
  const commonUse = hasAlternateBass
    ? 'Often used to shape bass motion, add suspended color, or support a specific melodic bass line.'
    : commonUses[quality] ?? 'Its typical role depends on the key, melody, and chords around it.';
  return {
    formula,
    character,
    voicing,
    history,
    commonUse,
  };
}

export function chordTheoryEntries(theory: ChordTheory): [string, string][] {
  return [
    ['Structure', theory.formula],
    ['Character', theory.character],
    ['Voicing', theory.voicing],
    ['History', theory.history],
    ['Common use', theory.commonUse],
  ];
}

export function identifyChord(midiNotes: number[]): ParsedChord | null {
  return identifyChordCandidates(midiNotes)[0] ?? null;
}

/** Identify a complete chord, or a likely major/minor triad with omitted tones. */
export function analyzeChord(midiNotes: number[]): ChordAnalysis | null {
  const exactChord = identifyChord(midiNotes);
  if (exactChord) {
    return {
      chord: exactChord,
      confidence: 'exact',
      inversion: inversionForNotes(exactChord, midiNotes),
      omittedNotes: [],
    };
  }

  const pitchSet = new Set(midiNotes.map((midi) => ((midi % 12) + 12) % 12));
  if (pitchSet.size !== 2) return null;
  const [first, second] = [...pitchSet];
  if (first === undefined || second === undefined) return null;

  const majorRoot = [first, second].find(
    (root) => (root + 4) % 12 === (root === first ? second : first),
  );
  const minorRoot = [first, second].find(
    (root) => (root + 3) % 12 === (root === first ? second : first),
  );
  const rootPitch = majorRoot ?? minorRoot;
  if (rootPitch === undefined) return null;
  const quality = majorRoot !== undefined ? '' : 'm';
  const chord = parseChord(`${sharpNames[rootPitch]}${quality}`);
  if (!chord) return null;

  return {
    chord,
    confidence: 'likely',
    inversion: inversionForNotes(chord, midiNotes),
    omittedNotes: chord.notes.filter(
      (note) => !pitchSet.has(pitchClasses[note]),
    ),
  };
}

export function identifyChordCandidates(midiNotes: number[]): ParsedChord[] {
  const pitchSet = new Set(midiNotes.map((midi) => ((midi % 12) + 12) % 12));
  if (pitchSet.size < 2 || pitchSet.size > 7) return [];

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
    5: 'power chord',
    m: 'minor',
    6: 'sixth',
    7: 'dominant seventh',
    9: 'dominant ninth',
    11: 'dominant eleventh',
    13: 'dominant thirteenth',
    maj7: 'major seventh',
    maj9: 'major ninth',
    maj11: 'major eleventh',
    maj13: 'major thirteenth',
    m6: 'minor sixth',
    m7: 'minor seventh',
    m9: 'minor ninth',
    m11: 'minor eleventh',
    m13: 'minor thirteenth',
    dim: 'diminished',
    dim7: 'diminished seventh',
    m7b5: 'half-diminished seventh',
    aug: 'augmented',
    aug7: 'augmented seventh',
    add9: 'added ninth',
    madd9: 'minor added ninth',
    sus2: 'suspended second',
    sus4: 'suspended fourth',
  };
  return `${root} ${names[quality] ?? (quality || 'chord')}`;
}

function intervalSemitones(interval: string): number | undefined {
  return Interval.semitones(interval);
}

function inversionForNotes(chord: ParsedChord, midiNotes: number[]): number {
  const bass = [...midiNotes].sort((a, b) => a - b)[0];
  if (bass === undefined || !chord.root || !chord.intervals) return 0;
  const rootPitch = pitchClasses[chord.root];
  return rootPitch === undefined
    ? 0
    : inversionForBass(chord.intervals, rootPitch, bass % 12) ?? 0;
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

/** Return whether a saved voicing contains exactly the named chord's tones. */
export function chordVoicingMatches(chord: ParsedChord, voicing: number[]): boolean {
  if (!voicing.length || !chord.midiNotes.length) return false;
  const expected = new Set(chord.midiNotes.map(normalizeMidiPitch));
  const actual = new Set(voicing.map(normalizeMidiPitch));
  return actual.size === expected.size && [...expected].every((pitch) => actual.has(pitch));
}

/** Place guide notes in the same octaves as the notes currently being played. */
export function projectChordNotesToVoicing(
  chordNotes: number[],
  voicingNotes: number[],
): number[] {
  const uniqueChordNotes = [...new Set(chordNotes)].sort((a, b) => a - b);
  if (!voicingNotes.length) return uniqueChordNotes;
  return [...new Set(uniqueChordNotes.map((chordNote) => {
    const pitch = ((chordNote % 12) + 12) % 12;
    const matchingVoicingNotes = voicingNotes.filter(
      (voicingNote) => ((voicingNote % 12) + 12) % 12 === pitch,
    );
    if (!matchingVoicingNotes.length) return chordNote;
    return matchingVoicingNotes.reduce((closest, voicingNote) =>
      Math.abs(voicingNote - chordNote) < Math.abs(closest - chordNote)
        ? voicingNote
        : closest,
    );
  }))].sort((a, b) => a - b);
}

/** Return only held notes that belong to the expected chord voicing. */
export function notesInExpectedChord(
  heldNotes: number[],
  expectedNotes: number[],
  lenient = false,
): number[] {
  const expected = new Set(
    expectedNotes.map((note) => (lenient ? ((note % 12) + 12) % 12 : note)),
  );
  return [...new Set(heldNotes)].filter((note) =>
    expected.has(lenient ? ((note % 12) + 12) % 12 : note),
  );
}
