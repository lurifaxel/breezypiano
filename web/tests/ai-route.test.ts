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

void test('AI-PROVIDER-010: managed chat failures do not ask users to replace a server key', async (t) => {
  const original = { url: process.env.NEXT_PUBLIC_SUPABASE_URL, anon: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, openAi: process.env.OPENAI_API_KEY, allowlist: process.env.BREEZYPIANO_AI_ALLOWLIST };
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://supabase.example.test';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-test-key';
  process.env.OPENAI_API_KEY = 'managed-test-key';
  process.env.BREEZYPIANO_AI_ALLOWLIST = 'user-1';
  t.after(() => {
    for (const [key, value] of Object.entries({ NEXT_PUBLIC_SUPABASE_URL: original.url, NEXT_PUBLIC_SUPABASE_ANON_KEY: original.anon, OPENAI_API_KEY: original.openAi, BREEZYPIANO_AI_ALLOWLIST: original.allowlist })) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  t.mock.method(globalThis, 'fetch', (input: string | URL | Request) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (url.includes('/auth/v1/user')) return Promise.resolve(Response.json({ user: { id: 'user-1' } }));
    return Promise.resolve(Response.json({ error: { code: 'invalid_api_key', message: 'private-key-detail' } }, { status: 401 }));
  });

  const response = await POST(new Request('https://app.example.test/api/ai', {
    method: 'POST',
    body: JSON.stringify({ messages: [{ role: 'user', content: 'Hello' }] }),
    headers: { 'content-type': 'application/json', authorization: 'Bearer user-token' },
  }));

  const body = await response.json() as { error: string };
  assert.equal(body.error, 'Breezy Piano managed AI access is temporarily unavailable. Please try again or contact support.');
  assert.doesNotMatch(JSON.stringify(body), /private-key-detail|replace.*key/i);
});

void test('AI-PROVIDER-010: chat route sanitizes provider failures inside successful streams', async (t) => {
  process.env.OPENAI_API_KEY = 'configured-test-key';
  t.after(() => delete process.env.OPENAI_API_KEY);
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(new Response(
    'data: {"type":"error","error":{"code":"invalid_api_key","message":"private-key-detail"}}\n\n',
    { status: 200, headers: { 'content-type': 'text/event-stream' } },
  )));

  const response = await POST(new Request('http://localhost/api/ai', {
    method: 'POST',
    body: JSON.stringify({ messages: [{ role: 'user', content: 'Hello' }] }),
    headers: { 'content-type': 'application/json' },
  }));

  const body = await response.text();
  assert.equal(response.status, 200);
  assert.match(body, /invalid_api_key/);
  assert.doesNotMatch(body, /private-key-detail/);
});

void test('AI-CHAT-106: HTTP image content filters preserve image-specific recovery', async (t) => {
  process.env.OPENAI_API_KEY = 'configured-test-key';
  t.after(() => delete process.env.OPENAI_API_KEY);
  t.mock.method(globalThis, 'fetch', () => Promise.resolve(Response.json({ error: { code: 'content_filter', type: 'invalid_request_error' } }, { status: 400 })));

  const response = await POST(new Request('http://localhost/api/ai', {
    method: 'POST',
    body: JSON.stringify({ messages: [{ role: 'user', content: [{ type: 'input_image', image_url: 'data:image/png;base64,AA==' }] }] }),
    headers: { 'content-type': 'application/json' },
  }));

  const body = await response.json() as { error: string };
  assert.match(body.error, /image request/i);
  assert.match(body.error, /chords only/i);
});
