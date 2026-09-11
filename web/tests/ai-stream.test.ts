import assert from 'node:assert/strict';
import test from 'node:test';
import { consumeSseBuffer, describeAiStreamFailure, getAiStreamFailure } from '../lib/ai-stream.ts';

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

void test('AI-CHAT-010/LOG-013: provider failure events expose safe diagnostic metadata', () => {
  assert.deepEqual(getAiStreamFailure({ type: 'error', error: { code: 'rate_limit_exceeded', type: 'invalid_request_error', message: 'private provider detail' } }), {
    code: 'rate_limit_exceeded',
    type: 'invalid_request_error',
  });
  assert.deepEqual(getAiStreamFailure({ type: 'response.failed', response: { status: 'failed', error: { code: 'model_error', type: 'server_error' } } }), {
    code: 'model_error',
    type: 'server_error',
    status: 'failed',
  });
  assert.equal(getAiStreamFailure({ type: 'response.completed' }), null);
  assert.equal(describeAiStreamFailure({ code: 'insufficient_quota' }), 'Your OpenAI key has no remaining quota. Replace it in Settings or resolve billing, then try again.');
});
