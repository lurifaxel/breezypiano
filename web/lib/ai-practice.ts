import { parseChord } from './chords.ts';
import type { AiVisual } from './ai-visuals.ts';

export type AiPracticeEvent = { pitch: number; time: number };
export type AiPracticeResult = { status: 'none' | 'near' | 'progress' | 'exact'; progress: number };
export type RecentAiPractice = AiPracticeResult & { visualKey: string; time: number };

const SEQUENCE_TIMING_TOLERANCE_MS = 180;

const unique = (notes: number[]) => [...new Set(notes)].sort((a, b) => a - b);

const evaluateChord = (visual: Extract<AiVisual, { type: 'chord' }>, playedNotes: number[]): AiPracticeResult => {
  const expected = parseChord(visual.chord)?.midiNotes ?? [];
  const played = unique(playedNotes);
  const matched = expected.filter((note) => played.includes(note)).length;
  if (!matched) return { status: 'none', progress: 0 };
  if (matched === expected.length && played.length === expected.length) return { status: 'exact', progress: 1 };
  return { status: 'near', progress: matched / expected.length };
};

const evaluateSequence = (visual: Extract<AiVisual, { type: 'sequence' }>, events: AiPracticeEvent[]): AiPracticeResult => {
  if (!events.length || !visual.notes.length) return { status: 'none', progress: 0 };
  const firstTime = events[0]!.time;
  let matched = 0;
  for (const [index, event] of events.entries()) {
    const expected = visual.notes[index];
    if (!expected || event.pitch !== expected.pitch) break;
    const expectedStart = visual.notes[0]!.start === 0 ? expected.start : expected.start - visual.notes[0]!.start;
    if (Math.abs(event.time - firstTime - expectedStart) > SEQUENCE_TIMING_TOLERANCE_MS) break;
    matched += 1;
  }
  if (!matched) return { status: 'none', progress: 0 };
  const progress = matched / visual.notes.length;
  return matched === visual.notes.length ? { status: 'exact', progress: 1 } : { status: 'progress', progress };
};

export const evaluateAiPractice = (visual: AiVisual, playedNotes: number[], events: AiPracticeEvent[]): AiPracticeResult =>
  visual.type === 'chord' ? evaluateChord(visual, playedNotes) : evaluateSequence(visual, events);

export const addAiPracticeContext = (context: unknown, recentAiPractice: RecentAiPractice | null) =>
  context && typeof context === 'object'
    ? { ...(context as Record<string, unknown>), recentAiPractice }
    : { context, recentAiPractice };
