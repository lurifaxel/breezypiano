export const SCORE_SCHEMA_VERSION = 1;
export const SCORE_TICKS_PER_QUARTER = 960;
export const SCORE_BEATS_PER_MEASURE = 4;
export const SCORE_TICKS_PER_MEASURE = SCORE_TICKS_PER_QUARTER * SCORE_BEATS_PER_MEASURE;

export type ScoreHand = 'left' | 'right';
export type PitchStep = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
export type ScoreClef = 'treble' | 'bass';
export type ScoreProvenance = 'authored' | 'derived' | 'imported';

export type WrittenPitch = { step: PitchStep; alter: number; octave: number };
export type ScoreRational = { numerator: number; denominator: number };
export type ScoreTimeSignature = { beats: number; beatType: number };
export type ScoreKeySignature = { fifths: number; mode: 'major' | 'minor' };
export type ScoreEngravingHints = { stemDirection?: 'up' | 'down' | 'auto'; beam?: 'auto' | 'start' | 'continue' | 'end' };

export type ScoreNote = {
  id: string;
  sectionId: string;
  pitch: { midi: number; written: WrittenPitch };
  startTick: number;
  durationTicks: number;
  startTime?: ScoreRational;
  durationTime?: ScoreRational;
  hand?: ScoreHand;
  staffId: string;
  voiceId: string;
  attackGroupId?: string;
  velocity?: number;
  dots?: number;
  engraving?: ScoreEngravingHints;
};

export type ScoreRest = {
  id: string;
  sectionId: string;
  startTick: number;
  durationTicks: number;
  staffId: string;
  voiceId: string;
};

export type ScoreMeasure = {
  id: string;
  sectionId: string;
  index: number;
  startTick: number;
  durationTicks: number;
  timeSignature: ScoreTimeSignature;
  keySignature: ScoreKeySignature;
};

export type ScoreStaff = { id: string; sectionId: string; clef: ScoreClef; voiceIds: string[] };
export type ScoreVoice = { id: string; staffId: string; order: number };
export type ScoreChordAnnotation = {
  id: string;
  label: string;
  noteIds: string[];
  startTick: number;
  durationTicks: number;
  provenance: ScoreProvenance;
};
export type ScoreRelation = { id: string; type: 'beam' | 'tuplet' | 'tie' | 'slur'; noteIds: string[]; ratio?: [number, number] };
export type ScoreSection = { id: string; name: string; measureIds: string[]; repeatCount: number; lyrics?: string; lyricsByRow?: string[]; chordGroups?: { left: number[]; right: number[] }; chordRowBreaks?: number[] };
export type ScoreRepeat = { id: string; startMeasureId: string; endMeasureId: string; times: number };
export type ScoreDynamic = { id: string; noteId?: string; measureId?: string; value: 'pp' | 'p' | 'mp' | 'mf' | 'f' | 'ff' };

export type ScoreGraph = {
  schemaVersion: typeof SCORE_SCHEMA_VERSION;
  ticksPerQuarter: typeof SCORE_TICKS_PER_QUARTER;
  title: string;
  artist?: string;
  sections: ScoreSection[];
  measures: ScoreMeasure[];
  staves: ScoreStaff[];
  voices: ScoreVoice[];
  notes: ScoreNote[];
  rests: ScoreRest[];
  chordAnnotations: ScoreChordAnnotation[];
  relations: ScoreRelation[];
  tempoMap: Array<{ startTick: number; bpm: number }>;
  repeats: ScoreRepeat[];
  dynamics: ScoreDynamic[];
};

export type ScoreDraftNote = {
  id?: string;
  sectionId?: string;
  pitch: number;
  startTick?: number;
  durationTicks?: number;
  startRational?: ScoreRational;
  durationRational?: ScoreRational;
  hand?: ScoreHand;
  staffId?: string;
  voiceId?: string;
  attackGroupId?: string;
  velocity?: number;
};

export type ScoreGraphDraft = {
  title: string;
  artist?: string;
  sections: Array<{ id: string; name: string; notes?: ScoreDraftNote[]; repeatCount?: number; lyrics?: string; lyricsByRow?: string[]; chordGroups?: { left: number[]; right: number[] }; chordRowBreaks?: number[] }>;
  notes?: ScoreDraftNote[];
  rests?: ScoreRest[];
  chordAnnotations?: ScoreChordAnnotation[];
  relations?: ScoreRelation[];
  tempoMap?: Array<{ startTick: number; bpm: number }>;
  repeats?: ScoreRepeat[];
};

export type ScoreValidationError = { path: string; message: string };
export type NormalizedScoreResult = { ok: true; value: ScoreGraph } | { ok: false; errors: ScoreValidationError[] };

const pitchSteps: PitchStep[] = ['C', 'C', 'D', 'D', 'E', 'F', 'F', 'G', 'G', 'A', 'A', 'B'];
const pitchAlters = [0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0];
const writtenPitch = (midi: number): WrittenPitch => ({
  step: pitchSteps[midi % 12]!,
  alter: pitchAlters[midi % 12]!,
  octave: Math.floor(midi / 12) - 1,
});
const defaultStaff = (hand?: ScoreHand) => hand === 'left' ? 'staff-left' : 'staff-right';
const defaultVoice = (hand?: ScoreHand) => hand === 'left' ? 'voice-left' : 'voice-right';
const error = (path: string, message: string): ScoreValidationError => ({ path, message });
const rational = (value: ScoreRational): ScoreRational => {
  const divisor = (a: number, b: number): number => b === 0 ? Math.abs(a) : divisor(b, a % b);
  const divisorValue = divisor(Math.abs(value.numerator), Math.abs(value.denominator));
  return { numerator: value.numerator / divisorValue, denominator: value.denominator / divisorValue };
};
const rationalTicks = (value: ScoreRational) => Math.round((value.numerator / value.denominator) * SCORE_TICKS_PER_QUARTER);

export const validateScoreGraph = (score: ScoreGraph): ScoreValidationError[] => {
  const errors: ScoreValidationError[] = [];
  if (score.schemaVersion !== SCORE_SCHEMA_VERSION) errors.push(error('schemaVersion', 'unsupported score schema version'));
  if (score.ticksPerQuarter !== SCORE_TICKS_PER_QUARTER) errors.push(error('ticksPerQuarter', 'unsupported score tick resolution'));
  const ids = new Set<string>();
  const register = (id: string, path: string) => {
    if (ids.has(id)) errors.push(error(path, `duplicate id: ${id}`));
    ids.add(id);
  };
  score.sections.forEach((section, index) => {
    register(section.id, `sections[${index}].id`);
    if (!Number.isInteger(section.repeatCount) || section.repeatCount < 1) errors.push(error(`sections[${index}].repeatCount`, 'repeat count must be a positive integer'));
  });
  const sectionIds = new Set(score.sections.map((section) => section.id));
  const measureIds = new Set<string>();
  score.measures.forEach((measure, index) => {
    register(measure.id, `measures[${index}].id`);
    measureIds.add(measure.id);
    if (!sectionIds.has(measure.sectionId)) errors.push(error(`measures[${index}].sectionId`, 'unknown section reference'));
    if (!Number.isInteger(measure.index) || measure.index < 0) errors.push(error(`measures[${index}].index`, 'measure index must be a non-negative integer'));
    if (!Number.isInteger(measure.startTick) || measure.startTick < 0) errors.push(error(`measures[${index}].startTick`, 'measure start tick must be a non-negative integer'));
    if (!Number.isInteger(measure.durationTicks) || measure.durationTicks <= 0) errors.push(error(`measures[${index}].durationTicks`, 'measure duration must be a positive integer'));
    if (!Number.isInteger(measure.timeSignature.beats) || measure.timeSignature.beats <= 0 || !Number.isInteger(measure.timeSignature.beatType) || measure.timeSignature.beatType <= 0) errors.push(error(`measures[${index}].timeSignature`, 'time signature values must be positive integers'));
    if (!Number.isInteger(measure.keySignature.fifths) || measure.keySignature.fifths < -7 || measure.keySignature.fifths > 7) errors.push(error(`measures[${index}].keySignature.fifths`, 'key signature fifths must be between -7 and 7'));
  });
  score.sections.forEach((section, index) => section.measureIds.forEach((measureId, measureIndex) => {
    if (!measureIds.has(measureId)) errors.push(error(`sections[${index}].measureIds[${measureIndex}]`, 'unknown measure reference'));
  }));
  const staffIds = new Set<string>();
  score.staves.forEach((staff, index) => {
    register(staff.id, `staves[${index}].id`);
    staffIds.add(staff.id);
    if (!sectionIds.has(staff.sectionId)) errors.push(error(`staves[${index}].sectionId`, 'unknown section reference'));
  });
  const voiceIds = new Set<string>();
  score.voices.forEach((voice, index) => {
    register(voice.id, `voices[${index}].id`);
    voiceIds.add(voice.id);
    if (!staffIds.has(voice.staffId)) errors.push(error(`voices[${index}].staffId`, 'unknown staff reference'));
    if (!Number.isInteger(voice.order) || voice.order < 0) errors.push(error(`voices[${index}].order`, 'voice order must be a non-negative integer'));
  });
  score.staves.forEach((staff, index) => staff.voiceIds.forEach((voiceId, voiceIndex) => {
    if (!voiceIds.has(voiceId)) errors.push(error(`staves[${index}].voiceIds[${voiceIndex}]`, 'unknown voice reference'));
  }));
  score.notes.forEach((note, index) => {
    register(note.id, `notes[${index}].id`);
    if (!Number.isInteger(note.pitch.midi) || note.pitch.midi < 0 || note.pitch.midi > 127) errors.push(error(`notes[${index}].pitch.midi`, 'MIDI pitch must be an integer from 0 through 127'));
    if (!Number.isInteger(note.startTick) || note.startTick < 0) errors.push(error(`notes[${index}].startTick`, 'start tick must be a non-negative integer'));
    if (!Number.isInteger(note.durationTicks) || note.durationTicks <= 0) errors.push(error(`notes[${index}].durationTicks`, 'duration ticks must be a positive integer'));
    if (note.startTime && (!Number.isInteger(note.startTime.numerator) || !Number.isInteger(note.startTime.denominator) || note.startTime.denominator <= 0 || note.startTime.numerator < 0)) errors.push(error(`notes[${index}].startTime`, 'start rational must have a non-negative integer numerator and positive denominator'));
    if (note.durationTime && (!Number.isInteger(note.durationTime.numerator) || !Number.isInteger(note.durationTime.denominator) || note.durationTime.denominator <= 0 || note.durationTime.numerator <= 0)) errors.push(error(`notes[${index}].durationTime`, 'duration rational must have a positive integer numerator and denominator'));
    if (note.dots !== undefined && (!Number.isInteger(note.dots) || note.dots < 0 || note.dots > 3)) errors.push(error(`notes[${index}].dots`, 'dots must be an integer from 0 through 3'));
    if (!sectionIds.has(note.sectionId)) errors.push(error(`notes[${index}].sectionId`, 'unknown section reference'));
    if (!staffIds.has(note.staffId)) errors.push(error(`notes[${index}].staffId`, 'unknown staff reference'));
    if (!voiceIds.has(note.voiceId)) errors.push(error(`notes[${index}].voiceId`, 'unknown voice reference'));
    const staff = score.staves.find((candidate) => candidate.id === note.staffId);
    if (staff && staff.sectionId !== note.sectionId) errors.push(error(`notes[${index}].staffId`, 'staff belongs to another section'));
    const voice = score.voices.find((candidate) => candidate.id === note.voiceId);
    if (voice && voice.staffId !== note.staffId) errors.push(error(`notes[${index}].voiceId`, 'voice belongs to another staff'));
  });
  score.rests.forEach((rest, index) => {
    register(rest.id, `rests[${index}].id`);
    if (!sectionIds.has(rest.sectionId)) errors.push(error(`rests[${index}].sectionId`, 'unknown section reference'));
    if (!Number.isInteger(rest.startTick) || rest.startTick < 0) errors.push(error(`rests[${index}].startTick`, 'start tick must be a non-negative integer'));
    if (!Number.isInteger(rest.durationTicks) || rest.durationTicks <= 0) errors.push(error(`rests[${index}].durationTicks`, 'duration ticks must be a positive integer'));
    if (!staffIds.has(rest.staffId)) errors.push(error(`rests[${index}].staffId`, 'unknown staff reference'));
    if (!voiceIds.has(rest.voiceId)) errors.push(error(`rests[${index}].voiceId`, 'unknown voice reference'));
  });
  score.chordAnnotations.forEach((annotation, index) => {
    register(annotation.id, `chordAnnotations[${index}].id`);
    annotation.noteIds.forEach((noteId, noteIndex) => {
      if (!score.notes.some((note) => note.id === noteId)) errors.push(error(`chordAnnotations[${index}].noteIds[${noteIndex}]`, `unknown note reference: ${noteId}`));
    });
    if (!Number.isInteger(annotation.startTick) || annotation.startTick < 0) errors.push(error(`chordAnnotations[${index}].startTick`, 'start tick must be a non-negative integer'));
    if (!Number.isInteger(annotation.durationTicks) || annotation.durationTicks <= 0) errors.push(error(`chordAnnotations[${index}].durationTicks`, 'duration ticks must be a positive integer'));
  });
  for (const section of score.sections) {
    const spans = score.chordAnnotations
      .filter((annotation) => annotation.noteIds.some((id) => score.notes.some((note) => note.id === id && note.sectionId === section.id)))
      .sort((a, b) => a.startTick - b.startTick);
    spans.slice(1).forEach((span, index) => {
      const previous = spans[index]!;
      if (span.startTick < previous.startTick + previous.durationTicks) errors.push(error(`chordAnnotations.${span.id}.startTick`, 'chord annotations in a section cannot overlap'));
    });
  }
  score.relations.forEach((relation, index) => {
    register(relation.id, `relations[${index}].id`);
    relation.noteIds.forEach((noteId, noteIndex) => {
      if (!score.notes.some((note) => note.id === noteId)) errors.push(error(`relations[${index}].noteIds[${noteIndex}]`, `unknown note reference: ${noteId}`));
    });
    if (relation.type === 'tuplet' && (!relation.ratio || relation.ratio.some((value) => !Number.isInteger(value) || value <= 0))) errors.push(error(`relations[${index}].ratio`, 'tuplets require a positive integer ratio'));
  });
  score.tempoMap.forEach((tempo, index) => {
    if (!Number.isInteger(tempo.startTick) || tempo.startTick < 0) errors.push(error(`tempoMap[${index}].startTick`, 'tempo start tick must be a non-negative integer'));
    if (!Number.isFinite(tempo.bpm) || tempo.bpm < 20 || tempo.bpm > 300) errors.push(error(`tempoMap[${index}].bpm`, 'BPM must be between 20 and 300'));
    if (index > 0 && tempo.startTick <= score.tempoMap[index - 1]!.startTick) errors.push(error(`tempoMap[${index}].startTick`, 'tempo map must be strictly ordered'));
  });
  score.repeats.forEach((repeat, index) => {
    register(repeat.id, `repeats[${index}].id`);
    const startMeasure = score.measures.find((measure) => measure.id === repeat.startMeasureId);
    const endMeasure = score.measures.find((measure) => measure.id === repeat.endMeasureId);
    if (!startMeasure) errors.push(error(`repeats[${index}].startMeasureId`, 'unknown measure reference'));
    if (!endMeasure) errors.push(error(`repeats[${index}].endMeasureId`, 'unknown measure reference'));
    if (startMeasure && endMeasure && startMeasure.sectionId !== endMeasure.sectionId) errors.push(error(`repeats[${index}]`, 'repeat measures must belong to the same section'));
    if (startMeasure && endMeasure && startMeasure.index > endMeasure.index) errors.push(error(`repeats[${index}]`, 'repeat start must not follow repeat end'));
    if (!Number.isInteger(repeat.times) || repeat.times < 2) errors.push(error(`repeats[${index}].times`, 'repeat times must be an integer of at least 2'));
  });
  score.dynamics.forEach((dynamic, index) => {
    register(dynamic.id, `dynamics[${index}].id`);
    if (dynamic.noteId && !score.notes.some((note) => note.id === dynamic.noteId)) errors.push(error(`dynamics[${index}].noteId`, 'unknown note reference'));
    if (dynamic.measureId && !measureIds.has(dynamic.measureId)) errors.push(error(`dynamics[${index}].measureId`, 'unknown measure reference'));
  });
  return errors;
};

export const normalizeScoreDraft = (draft: ScoreGraphDraft): NormalizedScoreResult => {
  const errors: ScoreValidationError[] = [];
  const sections: ScoreSection[] = draft.sections.map((section) => ({ id: section.id, name: section.name, measureIds: [], repeatCount: Math.max(1, section.repeatCount ?? 1), lyrics: section.lyrics, lyricsByRow: section.lyricsByRow, chordGroups: section.chordGroups, chordRowBreaks: section.chordRowBreaks }));
  const sectionIds = new Set(sections.map((section) => section.id));
  let generatedId = 1;
  const sourceNotes = [...(draft.notes ?? []), ...draft.sections.flatMap((section) => (section.notes ?? []).map((note) => ({ ...note, sectionId: note.sectionId ?? section.id })))]
    .map((note) => ({ ...note, id: note.id ?? `note-${generatedId++}` }));
  const notes: ScoreNote[] = sourceNotes.map((note) => {
    const hand = note.hand;
    const sectionId = note.sectionId ?? sections[0]?.id ?? '';
    const startTime = note.startRational ? rational(note.startRational) : undefined;
    const durationTime = note.durationRational ? rational(note.durationRational) : undefined;
    return { id: note.id!, sectionId, pitch: { midi: note.pitch, written: writtenPitch(note.pitch) }, startTick: startTime ? rationalTicks(startTime) : note.startTick ?? 0, durationTicks: durationTime ? Math.max(1, rationalTicks(durationTime)) : Math.max(1, note.durationTicks ?? 1), startTime, durationTime, hand, staffId: note.staffId ?? defaultStaff(hand), voiceId: note.voiceId ?? defaultVoice(hand), attackGroupId: note.attackGroupId, velocity: note.velocity };
  });
  sections.forEach((section) => {
    const sectionNotes = notes.filter((note) => note.sectionId === section.id);
    const end = Math.max(SCORE_TICKS_PER_MEASURE, ...sectionNotes.map((note) => note.startTick + note.durationTicks));
    const measureCount = Math.ceil(end / SCORE_TICKS_PER_MEASURE);
    for (let index = 0; index < measureCount; index += 1) section.measureIds.push(`${section.id}-measure-${index + 1}`);
  });
  const measures = sections.flatMap((section) => section.measureIds.map((id, index) => ({ id, sectionId: section.id, index, startTick: index * SCORE_TICKS_PER_MEASURE, durationTicks: SCORE_TICKS_PER_MEASURE, timeSignature: { beats: 4, beatType: 4 }, keySignature: { fifths: 0, mode: 'major' as const } })));
  const staves = sections.flatMap((section) => [{ id: `staff-right-${section.id}`, sectionId: section.id, clef: 'treble' as const, voiceIds: [`voice-right-${section.id}`] }, { id: `staff-left-${section.id}`, sectionId: section.id, clef: 'bass' as const, voiceIds: [`voice-left-${section.id}`] }]);
  const voices = staves.flatMap((staff) => staff.voiceIds.map((id) => ({ id, staffId: staff.id, order: 0 })));
  for (const note of notes) {
    const section = sections.find((candidate) => candidate.id === note.sectionId);
    if (section) {
      note.staffId = note.staffId.replace('staff-right', `staff-right-${section.id}`).replace('staff-left', `staff-left-${section.id}`);
      note.voiceId = note.voiceId.replace('voice-right', `voice-right-${section.id}`).replace('voice-left', `voice-left-${section.id}`);
    } else errors.push(error(`notes.${note.id}.sectionId`, 'unknown section reference'));
  }
  const score: ScoreGraph = { schemaVersion: SCORE_SCHEMA_VERSION, ticksPerQuarter: SCORE_TICKS_PER_QUARTER, title: draft.title, artist: draft.artist, sections, measures, staves, voices, notes, rests: draft.rests ?? [], chordAnnotations: draft.chordAnnotations ?? [], relations: draft.relations ?? [], tempoMap: draft.tempoMap ?? [{ startTick: 0, bpm: 100 }], repeats: draft.repeats ?? [], dynamics: [] };
  errors.push(...validateScoreGraph(score));
  if (!sectionIds.has(notes[0]?.sectionId ?? '') && notes.length) errors.push(error('notes[0].sectionId', 'unknown section reference'));
  return errors.length ? { ok: false, errors } : { ok: true, value: score };
};

export const createEmptyScoreGraph = (title: string, artist?: string): ScoreGraph => {
  const result = normalizeScoreDraft({ title, artist, sections: [] });
  if (!result.ok) throw new Error(result.errors.map((item) => `${item.path}: ${item.message}`).join('; '));
  return result.value;
};
