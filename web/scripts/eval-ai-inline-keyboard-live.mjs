import assert from 'node:assert/strict';
import { functionCalls, requestLiveAiResponse } from './ai-live-eval.mjs';
import { evaluateInlineSequence } from './ai-inline-keyboard-eval.mjs';

const apiKey = process.env.OPENAI_API_KEY?.trim();
if (!apiKey) throw new Error('AI-EVAL-001: set OPENAI_API_KEY in .env to run opt-in live model evals.');

const scenarios = [
  {
    id: 'AI-EVAL-004',
    prompt: 'Show me a four-note piano phrase at 72 BPM. Use beat-based start and duration values. Let every note overlap the next so the phrase feels connected and flowing.',
    expectations: { bpmRange: [68, 76], articulation: 'flowing', even: true },
  },
  {
    id: 'AI-EVAL-005',
    prompt: 'Show me a slow, relaxed four-note piano phrase that flows instead of sounding like separate taps. Choose a suitably slow tempo yourself, use beat-based timings, and overlap each note with the next.',
    expectations: { bpmRange: [50, 85], articulation: 'flowing', even: true },
  },
  {
    id: 'AI-EVAL-006',
    prompt: 'Show me a five-note piano exercise at 90 BPM. Use beat-based timings and an even pulse. Keep every note detached, ending before the next note starts.',
    expectations: { bpmRange: [85, 100], articulation: 'detached', even: true },
  },
];

for (const scenario of scenarios) {
  const response = await requestLiveAiResponse(apiKey, [{ role: 'user', content: scenario.prompt }], scenario.prompt);
  const call = functionCalls(response, 'show_sequence').at(-1);
  assert.ok(call, `${scenario.id}: live model should call show_sequence`);

  let visual;
  try { visual = JSON.parse(call.arguments); } catch {
    assert.fail(`${scenario.id}: show_sequence arguments should be valid JSON`);
  }
  const result = evaluateInlineSequence(visual, scenario.expectations);
  assert.deepEqual(result.failures, [], `${scenario.id}: ${JSON.stringify(result.failures)}; tempo=${visual.bpm}; notes=${JSON.stringify(visual.notes)}`);
  const intervals = visual.notes.slice(1).map((note, index) => note.start - visual.notes[index].start);
  const overlaps = visual.notes.slice(0, -1).filter((note, index) => note.start + note.duration > visual.notes[index + 1].start).length;
  console.log(`PASS: ${scenario.id} bpm=${visual.bpm}, notes=${visual.notes.length}, overlaps=${overlaps}, pulse=${intervals.join(',')}`);
}
