import test from 'node:test';
import assert from 'node:assert/strict';
import { POST } from '../app/api/ai/transcribe/route.ts';

function request(audio = new File(['audio'], 'voice.webm', { type: 'audio/webm' }), key = 'test-key', language = 'en', provider?: string) {
  const body = new FormData();
  body.set('file', audio);
  body.set('apiKey', key);
  body.set('language', language);
  if (provider) body.set('provider', provider);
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
    assert.equal(init.body.get('language'), 'en');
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

void test('AI-TRANSCRIBE-055/056: Voxtral uses the Mistral transcription endpoint and a local Mistral key', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, 'https://api.mistral.ai/v1/audio/transcriptions');
    assert.equal(new Headers(init.headers).get('authorization'), 'Bearer mistral-test-key');
    assert.ok(init.body instanceof FormData);
    assert.equal(init.body.get('model'), 'voxtral-mini-transcribe-3-0');
    assert.equal(init.body.get('language'), 'sv');
    assert.equal(init.body.has('apiKey'), false);
    return Response.json({ text: 'Spela C-dur' });
  });
  const response = await POST(request(undefined, 'mistral-test-key', 'sv', 'voxtral'));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { text: 'Spela C-dur' });
});

void test('AI-TRANSCRIBE-056: Voxtral requests require a Mistral key and reject unknown providers before fetch', async (t) => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', () => { calls += 1; return Response.json({ text: 'unexpected' }); });
  const missingKey = await POST(request(undefined, '', 'en', 'voxtral'));
  assert.equal(missingKey.status, 401);
  const invalid = await POST(request(undefined, 'test-key', 'en', 'other'));
  assert.equal(invalid.status, 400);
  assert.equal(calls, 0);
});

void test('AI-VOICE-006/AI-TRANSCRIBE-030: accepts locally segmented PCM WAV speech clips', async (t) => {
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    const uploaded = (init.body as FormData).get('file') as File;
    assert.equal(uploaded.name, 'dictation.wav');
    assert.equal(uploaded.type, 'audio/wav');
    return Response.json({ text: 'Play C major' });
  });
  const wav = new File([new Uint8Array(48)], 'dictation.wav', { type: 'audio/wav' });
  const response = await POST(request(wav));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { text: 'Play C major' });
});

void test('AI-TRANSCRIBE-024: rejects malformed transcription language hints', async (t) => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected provider call'); });
  assert.equal((await POST(request(undefined, 'test-key', 'en-US'))).status, 400);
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
