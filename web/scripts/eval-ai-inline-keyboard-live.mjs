import assert from 'node:assert/strict';
import { functionCalls, requestLiveAiResponse } from './ai-live-eval.mjs';
import {
  evaluateInlineSequence,
  parseJudgeResult,
} from './ai-inline-keyboard-eval.mjs';

const apiKey = process.env.OPENAI_API_KEY?.trim();
if (!apiKey)
  throw new Error(
    'AI-EVAL-001: set OPENAI_API_KEY in .env to run opt-in live model evals.',
  );

const scenarios = [
  {
    id: 'AI-EVAL-004',
    prompt:
      'Show me a four-note piano phrase at 72 BPM. Use beat-based start and duration values. Let every note overlap the next so the phrase feels connected and flowing.',
    expectations: { bpmRange: [68, 76], articulation: 'flowing', even: true },
  },
  {
    id: 'AI-EVAL-005',
    prompt:
      'Show me a slow, relaxed four-note piano phrase that flows instead of sounding like separate taps. Choose a suitably slow tempo yourself, use beat-based timings, and overlap each note with the next.',
    expectations: { bpmRange: [50, 85], articulation: 'flowing', even: true },
  },
  {
    id: 'AI-EVAL-006',
    prompt:
      'Show me a five-note piano exercise at 90 BPM. Use beat-based timings and an even pulse. Keep every note detached, ending before the next note starts.',
    expectations: { bpmRange: [85, 100], articulation: 'detached', even: true },
  },
];

const judgeSchema = {
  type: 'object',
  properties: {
    pass: { type: 'boolean' },
    score: { type: 'integer' },
    rationale: { type: 'string' },
    failures: { type: 'array', items: { type: 'string' } },
  },
  required: ['pass', 'score', 'rationale', 'failures'],
  additionalProperties: false,
};

async function judgeSequence(scenario, visual) {
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model:
        process.env.OPENAI_EVAL_MODEL ??
        process.env.OPENAI_MODEL ??
        'gpt-5.6-luna',
      store: false,
      text: {
        format: {
          type: 'json_schema',
          name: 'piano_sequence_judgement',
          strict: true,
          schema: judgeSchema,
        },
      },
      input: [
        {
          role: 'developer',
          content:
            'Act as an independent piano-practice quality evaluator. Judge whether the generated sequence follows the user request and sounds musically coherent. Apply the supplied expectations. Do not reward superficial wording. A pass requires a score of at least 4 out of 5 and no material failures. Return the requested structured verdict.',
        },
        {
          role: 'user',
          content: JSON.stringify({
            prompt: scenario.prompt,
            expectations: scenario.expectations,
            sequence: visual,
          }),
        },
      ],
    }),
  });
  if (!response.ok)
    throw new Error(
      `${scenario.id}: judge returned ${response.status}: ${(await response.text()).slice(0, 500)}`,
    );
  return parseJudgeResult(await response.json());
}

for (const scenario of scenarios) {
  const response = await requestLiveAiResponse(
    apiKey,
    [{ role: 'user', content: scenario.prompt }],
    scenario.prompt,
  );
  const call = functionCalls(response, 'show_sequence').at(-1);
  assert.ok(call, `${scenario.id}: live model should call show_sequence`);

  let visual;
  try {
    visual = JSON.parse(call.arguments);
  } catch {
    assert.fail(`${scenario.id}: show_sequence arguments should be valid JSON`);
  }
  const result = evaluateInlineSequence(visual, scenario.expectations);
  assert.deepEqual(
    result.failures,
    [],
    `${scenario.id}: ${JSON.stringify(result.failures)}; tempo=${visual.bpm}; notes=${JSON.stringify(visual.notes)}`,
  );
  const judgement = await judgeSequence(scenario, visual);
  assert.ok(
    judgement.pass && judgement.score >= 4 && judgement.failures.length === 0,
    `${scenario.id}: LLM judge scored ${judgement.score}/5: ${judgement.rationale}; ${judgement.failures.join('; ')}`,
  );
  const intervals = visual.notes
    .slice(1)
    .map((note, index) => note.start - visual.notes[index].start);
  const overlaps = visual.notes
    .slice(0, -1)
    .filter(
      (note, index) =>
        note.start + note.duration > visual.notes[index + 1].start,
    ).length;
  console.log(
    `PASS: ${scenario.id} judge=${judgement.score}/5 (${judgement.rationale}); bpm=${visual.bpm}, notes=${visual.notes.length}, overlaps=${overlaps}, pulse=${intervals.join(',')}`,
  );
}
