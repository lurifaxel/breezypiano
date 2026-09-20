import assert from 'node:assert/strict';
import test from 'node:test';
import { POST } from '../app/api/ai/route.ts';

void test('AI-PROVIDER-010: chat route hides raw provider credential errors', async (t) => {
  const originalKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'configured-test-key';
  t.after(() => {
    if (originalKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = originalKey;
  });
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json({
    error: {
      message: 'Incorrect API key provided: private-key-detail',
      type: 'invalid_request_error',
      code: 'invalid_api_key',
    },
  }, { status: 401 })));

  const response = await POST(new Request('http://localhost/api/ai', {
    method: 'POST',
    body: JSON.stringify({ messages: [{ role: 'user', content: 'Find this song on Spotify.' }] }),
    headers: { 'content-type': 'application/json' },
  }));

  assert.equal(response.status, 401);
  const body = await response.json() as { error: string };
  assert.equal(body.error, 'Your OpenAI key was rejected. Replace it in Settings, then try again.');
  assert.doesNotMatch(JSON.stringify(body), /private-key-detail|Incorrect API key/);
});
