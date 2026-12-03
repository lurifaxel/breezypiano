export type MidiNoteMessage = {
  type: 'noteon' | 'noteoff';
  note: number;
  velocity: number;
};

export type MidiOutputLike = {
  send: (data: number[]) => void;
  state?: 'connected' | 'disconnected';
  connection?: 'open' | 'closed' | 'pending';
};

export const heldKeyboardNotes = (heldNotes: number[]) => heldNotes;

/** Decide whether app playback should use the connected MIDI output. */
export function shouldUseMidiPlayback(
  preferMidi: boolean,
  output: MidiOutputLike | null | undefined,
): output is MidiOutputLike {
  return preferMidi
    && output != null
    && output.state !== 'disconnected'
    && output.connection !== 'closed';
}

/** Send one channel voice note message to a MIDI output. */
export function sendMidiNote(
  output: MidiOutputLike,
  note: number,
  velocity: number,
  type: 'noteon' | 'noteoff',
  channel = 0,
): void {
  if (!Number.isInteger(note) || note < 0 || note > 127) return;
  if (!Number.isInteger(velocity) || velocity < 0 || velocity > 127) return;
  if (!Number.isInteger(channel) || channel < 0 || channel > 15) return;
  output.send([(type === 'noteon' ? 0x90 : 0x80) | channel, note, velocity]);
}

/** Play a chord through MIDI and release it after the requested duration. */
export function sendMidiChord(
  output: MidiOutputLike,
  notes: number[],
  durationMs: number,
  schedule: (callback: () => void, delayMs: number) => void = (callback, delayMs) => { window.setTimeout(callback, delayMs); },
): void {
  for (const note of notes) sendMidiNote(output, note, 100, 'noteon');
  schedule(() => {
    for (const note of notes) sendMidiNote(output, note, 0, 'noteoff');
  }, Math.max(1, durationMs));
}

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

/** Observe a deliberate, held MIDI interval without consuming its note events. */
export class MidiNoteHoldShortcut {
  private readonly heldNotes = new Set<number>();

  private timerId: number | null = null;

  private activated = false;

  private readonly onActivate: () => void;

  private readonly holdMs: number;

  private readonly schedule: (callback: () => void, delayMs: number) => number;

  private readonly cancel: (timerId: number) => void;

  constructor(
    onActivate: () => void,
    holdMs = 1000,
    schedule: (callback: () => void, delayMs: number) => number = (callback, delayMs) => window.setTimeout(callback, delayMs),
    cancel: (timerId: number) => void = (timerId) => window.clearTimeout(timerId),
  ) {
    this.onActivate = onActivate;
    this.holdMs = holdMs;
    this.schedule = schedule;
    this.cancel = cancel;
  }

  handle(message: MidiNoteMessage): void {
    if (message.type === 'noteoff') this.heldNotes.delete(message.note);
    else this.heldNotes.add(message.note);

    const bothHeld = this.heldNotes.has(49) && this.heldNotes.has(71);
    if (!bothHeld) {
      if (this.timerId !== null) this.cancel(this.timerId);
      this.timerId = null;
      this.activated = false;
      return;
    }
    if (this.activated || this.timerId !== null) return;

    this.timerId = this.schedule(() => {
      this.timerId = null;
      if (!this.heldNotes.has(49) || !this.heldNotes.has(71) || this.activated) return;
      this.activated = true;
      this.onActivate();
    }, this.holdMs);
  }

  reset(): void {
    if (this.timerId !== null) this.cancel(this.timerId);
    this.timerId = null;
    this.heldNotes.clear();
    this.activated = false;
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
