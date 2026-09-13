import assert from 'node:assert/strict';
import test from 'node:test';
import { POST } from '../app/api/ai/speech/route.ts';

void test('AI-VOICE-008: OpenAI speech uses double speed by default', async () => {
  const originalFetch = globalThis.fetch;
  let requestBody: Record<string, unknown> | undefined;
  globalThis.fetch = async (_input, init) => {
    if (!init || typeof init.body !== 'string') throw new Error('Expected a JSON request body.');
    requestBody = JSON.parse(init.body) as Record<string, unknown>;
    return new Response('audio', {
      status: 200,
      headers: { 'content-type': 'audio/mpeg' },
    });
  };
  try {
    const response = await POST(
      new Request('http://localhost/api/ai/speech', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ apiKey: 'test-key', text: 'Hello.' }),
      }),
    );
    assert.equal(response.status, 200);
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(requestBody?.speed, 2);
});
