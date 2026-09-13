import test from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../app/api/ai/transcribe/route.ts';
import { POST as POST_LEGACY } from '../app/api/ai/transcription/route.ts';

function request(audio = new File(['audio'], 'voice.webm', { type: 'audio/webm' }), key = 'test-key') {
  const body = new FormData();
  body.set('file', audio);
  body.set('apiKey', key);
  return new Request('http://localhost/api/ai/transcribe', { method: 'POST', body });
}

void test('AI-VOICE-001/007: forwards audio and BYOK through the server without leaking provider details', async (t) => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    calls++;
    assert.equal(url, 'https://api.openai.com/v1/audio/transcriptions');
    assert.equal(new Headers(init.headers).get('authorization'), 'Bearer test-key');
    assert.ok(init.body instanceof FormData);
    assert.equal(init.body.get('model'), 'gpt-4o-mini-transcribe');
    assert.equal(await (init.body.get('file') as File).text(), 'audio');
    assert.equal(init.body.has('apiKey'), false);
    return Response.json({ text: 'Play C major', private: 'not returned' });
  });
  const response = await POST(request());
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { text: 'Play C major' });
  assert.equal(calls, 1);
});

void test('AI-VOICE-006: invalid uploads never reach the provider', async (t) => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected provider call'); });
  assert.equal((await POST(request(undefined, ''))).status, 401);
  assert.equal((await POST(request(new File([], 'empty.webm', { type: 'audio/webm' })))).status, 400);
  assert.equal((await POST(request(new File(['text'], 'x.txt', { type: 'text/plain' })))).status, 400);
  assert.equal((await POST(request(new File([new Uint8Array(25_000_001)], 'large.webm', { type: 'audio/webm' })))).status, 413);
  assert.equal((await POST(new Request('http://localhost', { method: 'POST', body: 'bad' }))).status, 400);
});

void test('AI-VOICE-004/007: provider failures are safe and actionable', async (t) => {
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json({ error: 'secret provider detail' }, { status: 401 })));
  const response = await POST(request());
  assert.equal(response.status, 401);
  assert.match(await response.text(), /Settings/);
  t.mock.method(globalThis, 'fetch', () => Promise.reject(new Error('secret network detail')));
  const failure = await POST(request());
  assert.equal(failure.status, 502);
  assert.doesNotMatch(await failure.text(), /secret/);
});

void test('AI-TRANSCRIBE-003: legacy transcription route forwards recorded audio to OpenAI', async () => {
  const originalFetch = globalThis.fetch;
  let requestUrl = '';
  let requestInit: RequestInit | undefined;
  globalThis.fetch = async (input, init) => {
    requestUrl = input instanceof Request ? input.url : input instanceof URL ? input.href : input;
    requestInit = init;
    return Response.json({ text: 'Play C major' });
  };
  try {
    const form = new FormData();
    form.set('apiKey', 'test-key');
    form.set('file', new File(['audio'], 'dictation.webm', { type: 'audio/webm' }));
    const response = await POST_LEGACY(new Request('http://localhost/api/ai/transcription', { method: 'POST', body: form }));
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { text: 'Play C major' });
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(requestUrl, 'https://api.openai.com/v1/audio/transcriptions');
  assert.equal(new Headers(requestInit?.headers).get('authorization'), 'Bearer test-key');
  assert.ok(requestInit?.body instanceof FormData);
  assert.equal(requestInit.body.get('model'), 'gpt-4o-mini-transcribe');
  assert.equal((requestInit.body.get('file') as File).name, 'dictation.webm');
});
