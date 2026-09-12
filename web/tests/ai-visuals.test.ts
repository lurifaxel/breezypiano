import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAiVisual } from '../lib/ai-visuals.ts';

void test('AI-CHAT-053/054: validates replayable chord and sequence visuals', () => {
  assert.deepEqual(validateAiVisual({ type: 'chord', chord: 'Cmaj7' }), { type: 'chord', chord: 'Cmaj7' });
  assert.deepEqual(validateAiVisual({ type: 'sequence', name: 'Warmup', notes: [{ pitch: 60, start: 0, duration: 300 }] }), {
    type: 'sequence', name: 'Warmup', notes: [{ pitch: 60, start: 0, duration: 300 }],
  });
  assert.equal(validateAiVisual({ type: 'chord', chord: 'not a chord' }), null);
  assert.equal(validateAiVisual({ type: 'sequence', notes: [{ pitch: 60, start: -1, duration: 100 }] }), null);
});
