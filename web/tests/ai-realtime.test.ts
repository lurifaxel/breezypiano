import assert from 'node:assert/strict';
import test from 'node:test';
import { POST } from '../app/api/ai/realtime/route.ts';

void test('AI-REALTIME-003: forwards a WebRTC offer through the server route', async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl = '';
  let requestInit: RequestInit | undefined;
  globalThis.fetch = async (input, init) => {
    requestUrl =
      input instanceof Request
        ? input.url
        : input instanceof URL
          ? input.href
          : input;
    requestInit = init;
    return new Response('answer-sdp', {
      status: 201,
      headers: { 'content-type': 'application/sdp' },
    });
  };
  try {
    const response = await POST(
      new Request('http://localhost/api/ai/realtime', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          apiKey: 'test-key',
          sdp: 'offer-sdp',
          context: { activeView: 'chord-explorer' },
        }),
      }),
    );
    assert.equal(response.status, 200);
    assert.equal(await response.text(), 'answer-sdp');
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(requestUrl, 'https://api.openai.com/v1/realtime/calls');
  assert.equal(
    new Headers(requestInit?.headers).get('authorization'),
    'Bearer test-key',
  );
  assert.ok(requestInit?.body instanceof FormData);
  assert.equal(await (requestInit.body.get('sdp') as File).text(), 'offer-sdp');
  const session = JSON.parse(
    await (requestInit.body.get('session') as File).text(),
  ) as Record<string, unknown>;
  assert.deepEqual(session, {
    type: 'realtime',
    model: 'gpt-realtime',
    instructions:
      'You are Pianopal\'s concise piano coach. Current app context:\n{"activeView":"chord-explorer"}',
    audio: {
      input: {
        turn_detection: {
          type: 'semantic_vad',
          eagerness: 'auto',
          interrupt_response: true,
        },
      },
      output: { voice: 'marin' },
    },
  });
});
