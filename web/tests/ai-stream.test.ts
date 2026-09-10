import assert from 'node:assert/strict';
import test from 'node:test';
import { consumeSseBuffer } from '../lib/ai-stream.ts';

void test('AI-CHAT-008/LOG-011: consumes split SSE frames and preserves event metadata', () => {
  const first = consumeSseBuffer('data: {"type":"response.output_text.de', false);
  assert.deepEqual(first.events, []);
  const second = consumeSseBuffer(`${first.remainder}lta","delta":"Hi"}\r\n\r\ndata: {"type":"response.completed","response":{"id":"resp-1"}}`, true);
  assert.deepEqual(second.events, [
    { type: 'response.output_text.delta', delta: 'Hi' },
    { type: 'response.completed', response: { id: 'resp-1' } },
  ]);
  assert.equal(second.remainder, '');
});

void test('AI-CHAT-009/LOG-012: empty streams are distinguishable from parser leftovers', () => {
  const result = consumeSseBuffer('data: [DONE]\r\n\r\n', true);
  assert.deepEqual(result.events, [{ type: '__done__' }]);
  assert.equal(result.remainder, '');
});
