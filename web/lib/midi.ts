export type MidiNoteMessage = {
  type: 'noteon' | 'noteoff';
  note: number;
  velocity: number;
};

/** Preserve a chord until every physical key has been released. */
export class MidiChordLatch {
  private readonly heldNotes = new Set<number>();

  private readonly activeNotes = new Set<number>();

  reset(): void {
    this.heldNotes.clear();
    this.activeNotes.clear();
  }

  handle(message: MidiNoteMessage): number[] | null {
    if (message.type === 'noteoff') {
      this.heldNotes.delete(message.note);
      return null;
    }

    if (this.heldNotes.size === 0) this.activeNotes.clear();
    this.heldNotes.add(message.note);
    this.activeNotes.add(message.note);
    return [...this.activeNotes].sort((a, b) => a - b);
  }
}

/** Decode a three-byte channel MIDI message into a note event. */
export function parseMidiNoteMessage(
  data: Uint8Array | readonly number[],
): MidiNoteMessage | null {
  if (data.length < 3) return null;
  const status = data[0] & 0xf0;
  const note = data[1];
  const velocity = data[2];
  if (note > 127 || velocity > 127) return null;
  if (status === 0x90) {
    return {
      type: velocity === 0 ? 'noteoff' : 'noteon',
      note,
      velocity,
    };
  }
  if (status === 0x80) return { type: 'noteoff', note, velocity };
  return null;
}
