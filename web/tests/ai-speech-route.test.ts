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

void test('AI-PROVIDER-010: speech route hides raw provider errors', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { code: 'invalid_api_key', message: 'secret provider detail' } }), { status: 401 });
  try {
    const response = await POST(new Request('http://localhost/api/ai/speech', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ apiKey: 'test-key', text: 'Hello.' }),
    }));
    const payload = await response.json() as { error: string };
    assert.equal(response.status, 401);
    assert.equal(payload.error, 'Your OpenAI key was rejected. Replace it in Settings, then try again.');
    assert.doesNotMatch(payload.error, /secret provider detail/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

void test('AI-VOICE-010: speech rejects malformed text and key fields before provider access', async () => {
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => { requests += 1; return new Response('audio'); };
  try {
    for (const payload of [null, { text: 1 }, { text: 'Hello.', apiKey: {} }]) {
      const response = await POST(new Request('http://localhost/api/ai/speech', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
      }));
      assert.equal(response.status, 400);
    }
    assert.equal(requests, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
