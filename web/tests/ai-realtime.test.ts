import assert from 'node:assert/strict';
import test from 'node:test';
import { POST } from '../app/api/ai/realtime/route.ts';
import { REALTIME_SETUP_TIMEOUT_MS, withRealtimeSetupTimeout } from '../lib/realtime.ts';

void test('AI-REALTIME-007: setup timeout rejects and clears its timer', async () => {
  await assert.rejects(
    withRealtimeSetupTimeout(new Promise<never>(() => undefined), 0),
    /Real-time voice setup timed out/,
  );
  assert.equal(REALTIME_SETUP_TIMEOUT_MS, 10_000);
});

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
      'You are Breezy Piano\'s concise piano coach. Current app context:\n{"activeView":"chord-explorer"}',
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

void test('AI-PROVIDER-010: realtime route hides raw provider errors', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ error: { code: 'invalid_api_key', message: 'secret provider detail' } }), { status: 401 });
  try {
    const response = await POST(new Request('http://localhost/api/ai/realtime', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ apiKey: 'test-key', sdp: 'offer-sdp' }),
    }));
    const payload = await response.json() as { error: string };
    assert.equal(response.status, 401);
    assert.equal(payload.error, 'Your OpenAI key was rejected. Replace it in Settings, then try again.');
    assert.doesNotMatch(payload.error, /secret provider detail/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

void test('AI-REALTIME-008: realtime rejects malformed offer and key fields before provider access', async () => {
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => { requests += 1; return new Response('answer'); };
  try {
    for (const payload of [null, { sdp: {} }, { sdp: 'offer-sdp', apiKey: 42 }]) {
      const response = await POST(new Request('http://localhost/api/ai/realtime', {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
      }));
      assert.equal(response.status, 400);
    }
    assert.equal(requests, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
