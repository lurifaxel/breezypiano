import assert from 'node:assert/strict';
import test from 'node:test';
import { POST } from '../app/api/ai/transcription/route.ts';

void test('AI-TRANSCRIBE-003: forwards recorded audio to OpenAI transcription', async () => {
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
    const response = await POST(new Request('http://localhost/api/ai/transcription', { method: 'POST', body: form }));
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
