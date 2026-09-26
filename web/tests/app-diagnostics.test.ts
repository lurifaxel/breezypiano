import assert from 'node:assert/strict';
import test from 'node:test';
import { createAppErrorReporter, resolveSentryEnvironment, sanitizeSentryContext, sanitizeSentryEvent } from '../lib/app-diagnostics.ts';

void test('LOG-021: configured deployment environment takes precedence over the production build mode', () => {
  assert.equal(resolveSentryEnvironment('preview', 'production'), 'preview');
  assert.equal(resolveSentryEnvironment(undefined, 'production'), 'production');
});

void test('LOG-020: performance transactions do not receive synthetic error metadata', () => {
  const event = sanitizeSentryEvent({ type: 'transaction', transaction: '/settings', tags: {} });
  assert.equal('stage' in (event.tags ?? {}), false);
  assert.equal('errorName' in (event.tags ?? {}), false);
});

void test('LOG-016/017/019/020: reports safe failure metadata, preserves stack frames, and returns the Sentry reference', () => {
  const captured: Array<{ error: Error; context: Record<string, unknown> }> = [];
  const report = createAppErrorReporter((error, context) => {
    captured.push({ error, context });
    return 'event-123';
  });

  const failure = Object.assign(new TypeError('failed for axel@example.com with token secret'), { code: 'ECONNRESET' });
  const reference = report(failure, {
    feature: 'account', operation: 'sync', stage: 'entitlement', provider: 'google',
    email: 'axel@example.com', userId: 'user-123', token: 'secret', songs: [{ title: 'private' }],
  });

  assert.equal(reference, 'event-123');
  const first = captured[0];
  assert.ok(first);
  assert.equal(first.context.stage, 'entitlement');
  assert.equal(first.context.provider, 'google');
  assert.equal(first.context.errorName, 'TypeError');
  assert.equal(first.context.errorCode, 'ECONNRESET');
  assert.equal('email' in first.context, false);
  assert.equal('userId' in first.context, false);
  assert.equal('token' in first.context, false);
  assert.equal('songs' in first.context, false);
  assert.doesNotMatch(first.error.message, /axel@example\.com|secret/);
  assert.match(first.error.stack ?? '', /at /);
});

void test('LOG-020: normalizes every Sentry exception and preserves safe stack frames', () => {
  const event = sanitizeSentryEvent({
    exception: { values: [{
      type: 'TypeError', value: 'failed for axel@example.com',
      stacktrace: { frames: [{
        function: 'saveAccount', filename: 'account-settings.tsx',
        abs_path: 'https://app.breezypiano.com/_next/static/chunks/app.js?token=secret#fragment',
        context_line: 'email value', vars: { email: 'axel@example.com' },
      }] },
    }] },
    tags: { feature: 'account', operation: 'sync', stage: 'save', userId: 'account-123' },
  });

  assert.deepEqual(event.tags, {
    feature: 'account', operation: 'sync', stage: 'save', errorName: 'TypeError',
  });
  assert.equal(event.exception?.values?.[0]?.value, 'account.sync failed (TypeError)');
  assert.deepEqual(event.exception?.values?.[0]?.stacktrace?.frames?.[0], {
    function: 'saveAccount', filename: 'account-settings.tsx',
    abs_path: 'https://app.breezypiano.com/_next/static/chunks/app.js',
  });
});

void test('LOG-017: breadcrumb context only includes allowlisted scalar summaries', () => {
  assert.deepEqual(sanitizeSentryContext({
    phase: 'load', status: 503, count: 2, requestId: 'request-1',
    email: 'axel@example.com', userId: 'user-1', title: 'private song', nested: { status: 200 },
  }), { phase: 'load', status: 503, count: 2, requestId: 'request-1' });
});

void test('LOG-004/017: Sentry event scrubbing removes user data, query values, and unsafe breadcrumbs', () => {
  const event = sanitizeSentryEvent({
    message: 'private@example.com',
    logentry: { message: 'private@example.com', params: ['private song'] },
    server_name: 'private-machine',
    user: { email: 'private@example.com', id: 'user-1' },
    extra: { token: 'secret', content: 'private song' },
    tags: { userId: 'user-1' },
    threads: { values: [{ stacktrace: { vars: { content: 'private' } } }] },
    spans: [{ op: 'http.client', description: 'https://openai.test?token=secret', data: { 'http.method': 'POST', url: 'https://openai.test?token=secret', request_body: 'private' } }],
    request: { method: 'GET', url: 'https://example.test/api/ai/transcribe?code=secret' },
    exception: { values: [{ type: 'TypeError', value: 'private@example.com', stacktrace: { frames: [{ vars: { user: 'private' }, function: 'save' }] } }] },
    breadcrumbs: [{ category: 'app', message: 'private song title', data: { email: 'private@example.com', status: 503 } }],
  });

  assert.equal(event.user, undefined);
  assert.equal(event.extra, undefined);
  assert.equal(event.logentry, undefined);
  assert.equal(event.server_name, undefined);
  assert.equal(event.threads, undefined);
  assert.deepEqual(event.spans?.[0]?.data, { 'http.method': 'POST' });
  assert.equal(event.message, 'Application error details redacted');
  assert.equal(event.request?.url, 'https://example.test/api/ai/transcribe');
  assert.deepEqual(event.tags, { feature: 'ai', operation: 'transcribe', stage: 'uncaught', errorName: 'TypeError' });
  assert.equal(event.exception?.values?.[0]?.value, 'ai.transcribe failed (TypeError)');
  assert.deepEqual(event.exception?.values?.[0]?.stacktrace?.frames?.[0], { function: 'save' });
  assert.deepEqual(event.breadcrumbs?.[0], { category: 'app', message: 'event', timestamp: undefined, level: undefined, data: { status: 503 } });
});
