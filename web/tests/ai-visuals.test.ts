import test from 'node:test';
import assert from 'node:assert/strict';
import { activeSequenceNotesAt, sequenceDuration, validateAiVisual } from '../lib/ai-visuals.ts';

void test('AI-CHAT-053/054: validates replayable chord and sequence visuals', () => {
  assert.deepEqual(validateAiVisual({ type: 'chord', chord: 'Cmaj7' }), { type: 'chord', chord: 'Cmaj7' });
  assert.deepEqual(validateAiVisual({ type: 'chord', chord: 'Cmaj7', description: 'A bright major chord.', benefit: 'It builds confident hand shape.' }), { type: 'chord', chord: 'Cmaj7', description: 'A bright major chord.', benefit: 'It builds confident hand shape.' });
  assert.deepEqual(validateAiVisual({ type: 'sequence', name: 'Warmup', notes: [{ pitch: 60, start: 0, duration: 300 }] }), {
    type: 'sequence', name: 'Warmup', notes: [{ pitch: 60, start: 0, duration: 300 }],
  });
  assert.equal(validateAiVisual({ type: 'chord', chord: 'not a chord' }), null);
  assert.equal(validateAiVisual({ type: 'sequence', notes: [{ pitch: 60, start: -1, duration: 100 }] }), null);
});

void test('AI-CHAT-106/108/109: derives active sequence notes from one timeline', () => {
  const notes = [
    { pitch: 60, start: 0, duration: 120 },
    { pitch: 64, start: 100, duration: 180 },
  ];
  assert.deepEqual(activeSequenceNotesAt(notes, 0), [60]);
  assert.deepEqual(activeSequenceNotesAt(notes, 110), [60, 64]);
  assert.deepEqual(activeSequenceNotesAt(notes, 120), [64]);
  assert.equal(sequenceDuration(notes), 280);
  assert.equal(validateAiVisual({ type: 'sequence', notes: [] }), null);
  assert.equal(validateAiVisual({ type: 'sequence', notes: [{ pitch: 109, start: 0, duration: 100 }] }), null);
  assert.equal(validateAiVisual({ type: 'sequence', notes: [{ pitch: 60, start: 0, duration: 0 }] }), null);
});

void test('AI-CHAT-110: compact AI sequence timings become playable beat timings', () => {
  const visual = validateAiVisual({ type: 'sequence', name: 'Warmup', notes: [{ pitch: 60, start: 0, duration: 1 }, { pitch: 62, start: 1, duration: 1 }] });
  assert.deepEqual(visual?.type === 'sequence' ? visual.notes : [], [{ pitch: 60, start: 0, duration: 600 }, { pitch: 62, start: 600, duration: 600 }]);
});

void test('AI-CHAT-137: compact AI sequence timings honor the supplied BPM', () => {
  const visual = validateAiVisual({ type: 'sequence', bpm: 72, name: 'Imagine intro', notes: [{ pitch: 60, start: 0, duration: 1 }, { pitch: 64, start: 1, duration: 1 }] });
  assert.deepEqual(visual?.type === 'sequence' ? visual.notes : [], [{ pitch: 60, start: 0, duration: 60000 / 72 }, { pitch: 64, start: 60000 / 72, duration: 60000 / 72 }]);
});
