import { noteNames } from './chords.ts';

export type TimedMidiEvent = {
  type: 'noteon' | 'noteoff';
  note: number;
  time: number;
};

export type MidiSequenceNote = {
  pitch: number;
  start: number;
  duration: number;
};

/** Convert timestamped MIDI messages into notes with a zero-based timeline. */
export function captureMidiSequence(events: readonly TimedMidiEvent[]): MidiSequenceNote[] {
  const ordered = events.map((event, index) => ({ event, index })).sort((a, b) => a.event.time - b.event.time || a.index - b.index);
  const firstTime = ordered[0]?.event.time ?? 0;
  const active = new Map<number, { start: number; order: number }[]>();
  const notes: Array<MidiSequenceNote & { order: number }> = [];
  for (const { event, index } of ordered) {
    if (event.type === 'noteon') {
      const starts = active.get(event.note) ?? [];
      starts.push({ start: event.time - firstTime, order: index });
      active.set(event.note, starts);
    } else {
      const starts = active.get(event.note);
      const started = starts?.shift();
      if (!started) continue;
      notes.push({ pitch: event.note, start: started.start, duration: Math.max(0, event.time - firstTime - started.start), order: started.order });
      if (!starts?.length) active.delete(event.note);
    }
  }
  // Keep notes in played order, including notes whose note-off arrives later.
  return notes.sort((a, b) => a.order - b.order).map(({ pitch, start, duration }) => ({ pitch, start, duration }));
}

export function sequenceName(notes: readonly MidiSequenceNote[]): string {
  const first = notes[0];
  return first ? `${noteNames([first.pitch])[0] ?? 'Unknown'}*` : '*';
}

export async function playMidiSequence(
  notes: readonly MidiSequenceNote[],
  playNote: (pitch: number, duration: number, start: number) => void | Promise<void>,
  wait: (milliseconds: number) => Promise<void> = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
  shouldContinue: () => boolean = () => true,
  minimumEndMs = 0,
): Promise<void> {
  const started = Date.now();
  await Promise.all(notes.map(async (note) => {
    await wait(Math.max(0, note.start - (Date.now() - started)));
    if (shouldContinue()) await playNote(note.pitch, Math.max(note.duration, minimumEndMs - note.start), note.start);
  }));
  const end = Math.max(minimumEndMs, ...notes.map((note) => note.start + note.duration));
  await wait(Math.max(0, end - (Date.now() - started)));
}
