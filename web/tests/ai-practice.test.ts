import test from 'node:test';
import assert from 'node:assert/strict';
import { activeAiPracticeNotes, addAiPracticeContext, appendAiPracticeEvents, chooseAiPracticeMatch, describeAiPracticeFeedback, describeAiPracticeMiss, evaluateAiPractice, type AiPracticeEvent } from '../lib/ai-practice.ts';

const sequence = {
  type: 'sequence' as const,
  name: 'Warmup',
  notes: [
    { pitch: 60, start: 0, duration: 250 },
    { pitch: 64, start: 300, duration: 250 },
    { pitch: 67, start: 600, duration: 250 },
  ],
};

void test('AI-CHAT-124: recognizes an exact inline chord match', () => {
  assert.deepEqual(evaluateAiPractice({ type: 'chord', chord: 'C' }, [60, 64, 67], []), { status: 'exact', progress: 1 });
});

void test('AI-CHAT-125/126: reports sequence progress and completion', () => {
  const events: AiPracticeEvent[] = [
    { pitch: 60, time: 1000 },
    { pitch: 64, time: 1300 },
    { pitch: 67, time: 1600 },
  ];
  assert.deepEqual(evaluateAiPractice(sequence, [60], events.slice(0, 1)), { status: 'progress', progress: 1 / 3 });
  assert.deepEqual(evaluateAiPractice(sequence, [67], events), { status: 'exact', progress: 1 });
});

void test('AI-CHAT-126: accepts a near chord attempt without calling it exact', () => {
  assert.deepEqual(evaluateAiPractice({ type: 'chord', chord: 'C' }, [60, 65, 67], []), { status: 'near', progress: 2 / 3, missingNotes: [64] });
});

void test('AI-CHAT-127: adds the latest practice result to the next AI context', () => {
  assert.deepEqual(addAiPracticeContext({ activeView: 'chord-explorer' }, { status: 'exact', progress: 1, visualKey: 'message-0', time: 42 }), {
    activeView: 'chord-explorer',
    recentAiPractice: { status: 'exact', progress: 1, visualKey: 'message-0', time: 42 },
  });
});

void test('AI-CHAT-125: accepts a slower but correctly ordered sequence', () => {
  assert.deepEqual(evaluateAiPractice(sequence, [67], [
    { pitch: 60, time: 1000 },
    { pitch: 64, time: 1700 },
    { pitch: 67, time: 2400 },
  ]), { status: 'exact', progress: 1 });
});

void test('AI-CHAT-126: exact chord matches outrank partial sequence matches', () => {
  const match = chooseAiPracticeMatch([
    { visual: sequence, key: 'sequence', result: { status: 'progress', progress: 1 / 3 } },
    { visual: { type: 'chord', chord: 'C' }, key: 'chord', result: { status: 'exact', progress: 1 } },
  ]);
  assert.equal(match?.key, 'chord');
});

void test('AI-CHAT-125: sequence events survive releasing individual notes', () => {
  assert.deepEqual(appendAiPracticeEvents([{ pitch: 60, time: 1000 }], [], [64], 1300), [
    { pitch: 60, time: 1000 },
    { pitch: 64, time: 1300 },
  ]);
});

void test('AI-CHAT-130/132: describes a near miss with a useful correction', () => {
  const result = evaluateAiPractice({ type: 'chord', chord: 'C' }, [60, 67], []);
  assert.equal(describeAiPracticeFeedback({ type: 'chord', chord: 'C' }, result), 'Almost. Try adding E.');
});

void test('AI-CHAT-131: describes a celebratory exact match', () => {
  assert.equal(describeAiPracticeFeedback({ type: 'chord', chord: 'C' }, { status: 'exact', progress: 1 }), 'Nice! That chord landed.');
});

void test('AI-CHAT-132: describes a wrong attempt without harsh language', () => {
  assert.equal(describeAiPracticeMiss({ type: 'sequence', name: 'Warmup', notes: [{ pitch: 60, start: 0, duration: 250 }] }), 'Start with C and follow the keys.');
});

void test('AI-CHAT-135: full highlights follow only the current valid practice attempt', () => {
  assert.deepEqual(activeAiPracticeNotes({ type: 'chord', chord: 'C' }, [60, 65, 67], []), [60, 67]);
  assert.deepEqual(activeAiPracticeNotes(sequence, [60], [{ pitch: 60, time: 0 }]), [60]);
  assert.deepEqual(activeAiPracticeNotes(sequence, [65], [{ pitch: 65, time: 0 }]), []);
  assert.deepEqual(activeAiPracticeNotes(sequence, [60], [{ pitch: 60, time: 0 }], true), []);
});
