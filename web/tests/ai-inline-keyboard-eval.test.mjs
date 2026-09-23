import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateInlineSequence,
  parseJudgeResult,
} from '../scripts/ai-inline-keyboard-eval.mjs';

const expectations = {
  bpmRange: [68, 76],
  articulation: 'flowing',
  even: true,
};
const flowingSequence = {
  bpm: 72,
  notes: [60, 64, 67, 72].map((pitch, index) => ({
    pitch,
    start: index,
    duration: 1.4,
  })),
};

void test('AI-EVAL-004: sequence evaluator accepts slow tempo with connected notes', () => {
  assert.deepEqual(
    evaluateInlineSequence(flowingSequence, expectations).failures,
    [],
  );
  assert.deepEqual(
    evaluateInlineSequence(
      {
        bpm: 72,
        notes: [60, 64, 67, 72].map((pitch, index) => ({
          pitch,
          start: index * 833.33,
          duration: 1.4 * 833.33,
        })),
      },
      expectations,
    ).failures,
    [],
  );
});

void test('AI-EVAL-004: sequence evaluator catches tempo and articulation mismatches', () => {
  const result = evaluateInlineSequence(
    {
      bpm: 100,
      notes: [60, 64, 67, 72].map((pitch, index) => ({
        pitch,
        start: index,
        duration: 0.7,
      })),
    },
    expectations,
  );
  assert.ok(result.failures.some((failure) => failure.includes('tempo')));
  assert.ok(result.failures.some((failure) => failure.includes('overlap')));
});

void test('AI-EVAL-005: sequence evaluator accepts relaxed tempo when no BPM is prescribed', () => {
  assert.deepEqual(
    evaluateInlineSequence(flowingSequence, {
      bpmRange: [50, 85],
      articulation: 'flowing',
      even: true,
    }).failures,
    [],
  );
});

void test('AI-EVAL-006: sequence evaluator requires an even, detached phrase', () => {
  const result = evaluateInlineSequence(
    {
      bpm: 90,
      notes: [60, 62, 64, 65, 67].map((pitch, index) => ({
        pitch,
        start: index,
        duration: 0.75,
      })),
    },
    { bpmRange: [85, 100], articulation: 'detached', even: true },
  );
  assert.deepEqual(result.failures, []);
  assert.ok(
    evaluateInlineSequence(
      {
        bpm: 90,
        notes: [60, 62, 64, 65, 67].map((pitch, index) => ({
          pitch,
          start: index,
          duration: 1.2,
        })),
      },
      { bpmRange: [85, 100], articulation: 'detached', even: true },
    ).failures.some((failure) => failure.includes('overlap')),
  );
});

void test('AI-EVAL-004/005/006: sequence evaluator rejects invalid note data', () => {
  assert.ok(
    evaluateInlineSequence(
      { bpm: 72, notes: [{ pitch: 200, start: 0, duration: 1 }] },
      expectations,
    ).failures.length > 0,
  );
  assert.ok(
    evaluateInlineSequence(
      { bpm: 72, notes: [null, ...flowingSequence.notes.slice(1)] },
      expectations,
    ).failures.length > 0,
  );
});

void test('AI-EVAL-007: parses the structured LLM judge verdict', () => {
  assert.deepEqual(
    parseJudgeResult({
      status: 'completed',
      output: [
        {
          type: 'message',
          content: [
            {
              type: 'output_text',
              text: JSON.stringify({
                pass: true,
                score: 5,
                rationale: 'The notes meet the requested tempo and phrasing.',
                failures: [],
              }),
            },
          ],
        },
      ],
    }),
    {
      pass: true,
      score: 5,
      rationale: 'The notes meet the requested tempo and phrasing.',
      failures: [],
    },
  );
});

void test('AI-EVAL-007: rejects incomplete or malformed judge responses', () => {
  assert.throws(
    () => parseJudgeResult({ status: 'incomplete', output: [] }),
    /AI-EVAL-007/,
  );
  assert.throws(
    () =>
      parseJudgeResult({
        status: 'completed',
        output: [
          { type: 'message', content: [{ type: 'output_text', text: '{bad' }] },
        ],
      }),
    /AI-EVAL-007/,
  );
});
