import type { MidiSequenceNote } from './midi-sequence.ts';

type SequenceSectionData = {
  chordVoicings?: number[][];
  midiSequences?: MidiSequenceNote[][];
  chordModes?: Array<'chord' | 'sequence'>;
};

export function appendSequenceShardData(
  section: SequenceSectionData,
  chordCount: number,
  progression: string,
  name: string,
  notes: readonly MidiSequenceNote[],
) {
  const chordVoicings = Array.from(
    { length: chordCount },
    (_, chordIndex) => section.chordVoicings?.[chordIndex] ?? [],
  );
  const midiSequences = Array.from(
    { length: chordCount },
    (_, chordIndex) => section.midiSequences?.[chordIndex] ?? [],
  );
  const chordModes: Array<'chord' | 'sequence'> = Array.from(
    { length: chordCount },
    (_, chordIndex) =>
      section.chordModes?.[chordIndex] ??
      (midiSequences[chordIndex]?.length ? 'sequence' : 'chord'),
  );
  chordVoicings.push([]);
  midiSequences.push(notes.map((note) => ({ ...note })));
  chordModes.push('sequence');
  return { progression: [progression.trim(), name].filter(Boolean).join(' '), chordVoicings, midiSequences, chordModes };
}
