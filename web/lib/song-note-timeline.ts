import { parseChord } from './chords.ts';
import { CHORD_SHARD_DURATION_MS } from './song-shards.ts';
import type { MidiSequenceNote } from './midi-sequence.ts';

const CHORD_GAP_MS = 1000;

export type NoteTimelineNote = {
  pitch: number;
  start: number;
  duration: number;
  sectionId: string;
  chordIndex: number;
};

export type NoteTimelineSection = {
  id: string;
  name?: string;
  progression: string;
  repeats?: number;
  chordVoicings?: number[][];
  midiSequences?: MidiSequenceNote[][];
  chordModes?: Array<'chord' | 'sequence'>;
};

export type NoteTimelineSong = {
  transposeOffset?: number;
  sections: NoteTimelineSection[];
};

export const noteTimelineClusters = (notes: readonly NoteTimelineNote[]) => {
  const clusters: NoteTimelineNote[][] = [];
  for (const note of notes) {
    const current = clusters.at(-1);
    if (current && current[0]?.start === note.start) current.push(note);
    else clusters.push([note]);
  }
  return clusters;
};

const shifted = (pitch: number, offset: number) => pitch + offset;

export const buildSongNoteTimeline = (song: NoteTimelineSong): NoteTimelineNote[] => {
  const notes: NoteTimelineNote[] = [];
  let cursor = 0;
  const offset = song.transposeOffset ?? 0;

  for (const section of song.sections) {
    const tokens = section.progression.replace(/[×✕]/g, 'x').split(/[\s,|]+/).filter(Boolean);
    const entries: Array<{ name: string; repeats: number }> = [];
    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index]!;
      if (token.toLowerCase() === 'x') {
        const repeats = Number(tokens[index + 1]);
        if (entries.length && Number.isFinite(repeats)) entries[entries.length - 1]!.repeats = repeats;
        index += 1;
        continue;
      }
      const compact = /^(.*?)x(\d+)$/i.exec(token);
      if (compact && !compact[1]) {
        if (entries.length) entries[entries.length - 1]!.repeats = Number(compact[2]);
        continue;
      }
      entries.push({ name: compact?.[1] ?? token, repeats: compact ? Number(compact[2]) : 1 });
    }
    const repeats = Math.max(1, section.repeats ?? 1);
    for (let sectionRepeat = 0; sectionRepeat < repeats; sectionRepeat += 1) {
      entries.forEach((entry, chordIndex) => {
        const chord = parseChord(entry.name.replace(/\*$/, ''));
        if (!chord) return;
        const sequence = section.midiSequences?.[chordIndex];
        const mode = section.chordModes?.[chordIndex] ?? (sequence?.length ? 'sequence' : 'chord');
        const storedPitches = section.chordVoicings?.[chordIndex]?.length ? section.chordVoicings[chordIndex] : chord.midiNotes;
        const arrangement = mode === 'sequence' && sequence?.length
          ? sequence
          : storedPitches.map((pitch) => ({ pitch, start: 0, duration: CHORD_SHARD_DURATION_MS }));
        for (let tokenRepeat = 0; tokenRepeat < entry.repeats; tokenRepeat += 1) {
          for (const note of arrangement) notes.push({ pitch: shifted(note.pitch, offset), start: cursor + note.start, duration: note.duration, sectionId: section.id, chordIndex });
          const end = Math.max(CHORD_SHARD_DURATION_MS, ...arrangement.map((note) => note.start + note.duration));
          cursor += end + CHORD_GAP_MS;
        }
      });
    }
  }
  return notes;
};
