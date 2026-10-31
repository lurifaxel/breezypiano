import assert from 'node:assert/strict';
import { test } from 'node:test';
import { POST } from '../app/api/sentry-tunnel/route.ts';

void test('LOG-023: browser Sentry envelopes use a same-origin tunnel without forwarding credentials', async () => {
  const originalDsn = process.env.SENTRY_DSN;
  const originalFetch = globalThis.fetch;
  let forwardedUrl = '';
  let forwardedHeaders: Headers | undefined;
  let forwardedBody = '';
  let forwardingCount = 0;
  process.env.SENTRY_DSN = 'https://public-key@o123.ingest.de.sentry.io/prefix/456';
  globalThis.fetch = async (input, init) => {
    forwardingCount += 1;
    forwardedUrl = input instanceof Request ? input.url : input instanceof URL ? input.href : input;
    forwardedHeaders = new Headers(init?.headers);
    forwardedBody = new TextDecoder().decode(init?.body as ArrayBuffer);
    return new Response('accepted', {
      status: 200,
      headers: {
        'content-type': 'application/json',
        'x-sentry-rate-limits': 'error:60:organization',
        'retry-after': '60',
      },
    });
  };

  try {
    const response = await POST(new Request('https://app.example/api/sentry-tunnel', {
      method: 'POST',
      headers: {
        'content-type': 'text/plain;charset=UTF-8',
        cookie: 'session=private',
        authorization: 'Bearer private',
      },
      body: '{"event_id":"example","dsn":"https://public-key@o123.ingest.de.sentry.io/prefix/456"}\n{"type":"event","event_id":"example"}\n{"message":"example"}',
    }));

    assert.equal(response.status, 200);
    assert.equal(await response.text(), 'accepted');
    assert.equal(response.headers.get('x-sentry-rate-limits'), 'error:60:organization');
    assert.equal(response.headers.get('retry-after'), '60');
    assert.equal(forwardedUrl, 'https://o123.ingest.de.sentry.io/prefix/api/456/envelope/');
    assert.equal(forwardedHeaders?.get('content-type'), 'application/x-sentry-envelope');
    assert.equal(forwardedHeaders?.has('cookie'), false);
    assert.equal(forwardedHeaders?.has('authorization'), false);
    assert.equal(forwardedBody, '{"event_id":"example","dsn":"https://public-key@o123.ingest.de.sentry.io/prefix/456"}\n{"type":"event","event_id":"example"}\n{"message":"example"}');
  } finally {
    globalThis.fetch = originalFetch;
    if (originalDsn === undefined) delete process.env.SENTRY_DSN;
    else process.env.SENTRY_DSN = originalDsn;
  }
});

void test('LOG-023: tunnel rejects envelopes for an unconfigured Sentry project', async () => {
  const originalDsn = process.env.SENTRY_DSN;
  const originalFetch = globalThis.fetch;
  let forwardingCount = 0;
  process.env.SENTRY_DSN = 'https://public-key@o123.ingest.de.sentry.io/prefix/456';
  globalThis.fetch = async () => {
    forwardingCount += 1;
    return new Response(null, { status: 200 });
  };

  try {
    const response = await POST(new Request('https://app.example/api/sentry-tunnel', {
      method: 'POST',
      headers: { 'content-type': 'text/plain;charset=UTF-8' },
      body: '{"dsn":"https://attacker@other.ingest.sentry.io/999"}\n{"type":"event"}\n{}',
    }));

    assert.equal(response.status, 403);
    assert.equal(forwardingCount, 0);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalDsn === undefined) delete process.env.SENTRY_DSN;
    else process.env.SENTRY_DSN = originalDsn;
  }
});

void test('LOG-023: client Sentry initialization targets the same-origin tunnel', async () => {
  const { readFile } = await import('node:fs/promises');
  const client = await readFile(new URL('../instrumentation-client.ts', import.meta.url), 'utf8');
  assert.match(client, /tunnel:\s*'\/api\/sentry-tunnel'/);
});

void test('LOG-030: browser Sentry captures sampled session replays and all sessions with errors', async () => {
  const { readFile } = await import('node:fs/promises');
  const client = await readFile(new URL('../instrumentation-client.ts', import.meta.url), 'utf8');
  assert.match(client, /import \{ replayIntegration \} from '@sentry\/react'/);
  assert.match(client, /integrations:\s*\[replayIntegration\(\)\]/);
  assert.match(client, /replaysSessionSampleRate:\s*0\.1/);
  assert.match(client, /replaysOnErrorSampleRate:\s*1\.0/);
});
