import { parseChord } from './chords.ts';
import type { AiVisual } from './ai-visuals.ts';

export type AiPracticeEvent = { pitch: number; time: number };
export type AiPracticeResult = { status: 'none' | 'near' | 'progress' | 'exact'; progress: number; missingNotes?: number[] };
export type RecentAiPractice = AiPracticeResult & { visualKey: string; time: number };
export type AiPracticeFeedback = { kind: 'success' | 'progress' | 'near'; text: string; token: string };

export const appendAiPracticeEvents = (
  events: AiPracticeEvent[],
  previousNotes: number[],
  currentNotes: number[],
  time: number,
) => [
  ...events,
  ...currentNotes
    .filter((note) => !previousNotes.includes(note))
    .map((pitch) => ({ pitch, time })),
];

const unique = (notes: number[]) => [...new Set(notes)].sort((a, b) => a - b);

const evaluateChord = (visual: Extract<AiVisual, { type: 'chord' }>, playedNotes: number[]): AiPracticeResult => {
  const expected = parseChord(visual.chord)?.midiNotes ?? [];
  const played = unique(playedNotes);
  const matched = expected.filter((note) => played.includes(note)).length;
  if (!matched) return { status: 'none', progress: 0 };
  if (matched === expected.length && played.length === expected.length) return { status: 'exact', progress: 1 };
  return { status: 'near', progress: matched / expected.length, missingNotes: expected.filter((note) => !played.includes(note)) };
};

const evaluateSequence = (visual: Extract<AiVisual, { type: 'sequence' }>, events: AiPracticeEvent[]): AiPracticeResult => {
  if (!events.length || !visual.notes.length) return { status: 'none', progress: 0 };
  let matched = 0;
  for (const [index, event] of events.entries()) {
    const expected = visual.notes[index];
    if (!expected || event.pitch !== expected.pitch) break;
    if (index > 0) {
      const previousExpected = visual.notes[index - 1]!;
      const expectedGap = expected.start - previousExpected.start;
      const actualGap = event.time - events[index - 1]!.time;
      if (actualGap < Math.max(40, expectedGap * 0.25) || actualGap > expectedGap * 4) break;
    }
    matched += 1;
  }
  if (!matched) return { status: 'none', progress: 0 };
  const progress = matched / visual.notes.length;
  return matched === visual.notes.length ? { status: 'exact', progress: 1 } : { status: 'progress', progress };
};

export const evaluateAiPractice = (visual: AiVisual, playedNotes: number[], events: AiPracticeEvent[]): AiPracticeResult =>
  visual.type === 'chord' ? evaluateChord(visual, playedNotes) : evaluateSequence(visual, events);

export const activeAiPracticeNotes = (visual: AiVisual, playedNotes: number[], events: AiPracticeEvent[], failed = false) => {
  if (failed) return [];
  if (visual.type === 'chord') {
    const expected = parseChord(visual.chord)?.midiNotes ?? [];
    return unique(playedNotes.filter((note) => expected.includes(note)));
  }
  const result = evaluateSequence(visual, events);
  return result.status === 'none' ? [] : unique(playedNotes.filter((note) => visual.notes.some((item) => item.pitch === note)));
};

export type AiPracticeMatch = { visual: AiVisual; key: string; result: AiPracticeResult };

const matchPriority = (match: AiPracticeMatch) =>
  match.result.status === 'exact' ? 3 : match.visual.type === 'chord' && match.result.status === 'near' ? 2 : 1;

export const chooseAiPracticeMatch = (matches: AiPracticeMatch[]) =>
  matches.filter((match) => match.result.status !== 'none').reduce<AiPracticeMatch | undefined>((best, match) =>
    !best || matchPriority(match) > matchPriority(best) ? match : best, undefined);

export const addAiPracticeContext = (context: unknown, recentAiPractice: RecentAiPractice | null) =>
  context && typeof context === 'object'
    ? { ...(context as Record<string, unknown>), recentAiPractice }
    : { context, recentAiPractice };

const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const noteName = (pitch: number) => noteNames[pitch % 12] ?? 'the next note';

export const describeAiPracticeFeedback = (visual: AiVisual, result: AiPracticeResult) => {
  if (result.status === 'exact') return visual.type === 'chord' ? 'Nice! That chord landed.' : 'Great run! You played the whole exercise.';
  if (visual.type === 'chord' && result.missingNotes?.length) return `Almost. Try adding ${noteName(result.missingNotes[0]!)}.`;
  if (visual.type === 'sequence' && result.progress > 0) {
    const count = Math.round(result.progress * visual.notes.length);
    const next = visual.notes[count];
    return `Nice start. You have ${count} ${count === 1 ? 'note' : 'notes'} in a row.${next ? ` Next, try ${noteName(next.pitch)}.` : ''}`;
  }
  return 'Almost. Let’s try that again.';
};

export const describeAiPracticeMiss = (visual: AiVisual) =>
  visual.type === 'chord' ? 'Let’s try that chord again.' : `Start with ${noteName(visual.notes[0]?.pitch ?? 60)} and follow the keys.`;
