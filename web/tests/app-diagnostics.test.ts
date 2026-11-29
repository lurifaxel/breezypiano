import assert from 'node:assert/strict';
import test from 'node:test';
import { createAppErrorReporter, createAppWarningReporter, createCapabilityGapReporter, createSentryDiagnosticTags, resolveSentryEnvironment, sanitizeSentryContext, sanitizeSentryEvent } from '../lib/app-diagnostics.ts';

void test('LOG-021: configured deployment environment takes precedence over the production build mode', () => {
  assert.equal(resolveSentryEnvironment('preview', 'production'), 'preview');
  assert.equal(resolveSentryEnvironment(undefined, 'production'), 'production');
});

void test('LOG-035: account conflict warnings keep safe correlation metadata and drop account content', () => {
  let reported: Record<string, unknown> | undefined;
  const report = createAppWarningReporter((context) => { reported = context; return 'warning-123'; });
  const reference = report({
    feature: 'account', operation: 'sync', stage: 'revision-conflict', saveType: 'chats', errorCode: '40001',
    writerId: 'b6f85a18-71c1-49c0-a9ad-69a30f24af06', currentWriterId: '4f10db51-2d20-4f02-9cf3-27a01d22aee5',
    writeId: 'b1b9b0ec-36ce-4d4e-9b26-1d814800ecf4', expectedRevision: '2026-11-20T21:22:29.900Z',
    currentRevision: '2026-11-20T21:22:30.650Z', writeDurationMs: 92, privateUserId: 'account-123', content: 'private chat',
  });

  assert.equal(reference, 'warning-123');
  assert.equal(reported?.writerId, 'b6f85a18-71c1-49c0-a9ad-69a30f24af06');
  assert.equal(reported?.currentWriterId, '4f10db51-2d20-4f02-9cf3-27a01d22aee5');
  assert.equal(reported?.expectedRevision, '2026-11-20T21:22:29.900Z');
  assert.equal('privateUserId' in (reported ?? {}), false);
  assert.equal('content' in (reported ?? {}), false);
  const event = sanitizeSentryEvent({ tags: { feature: 'account', operation: 'sync', stage: 'revision-conflict', saveType: 'chats' }, contexts: { diagnostics: reported } });
  assert.equal(event.tags?.saveType, 'chats');
  assert.equal(event.contexts?.diagnostics?.writerId, 'b6f85a18-71c1-49c0-a9ad-69a30f24af06');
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
  assert.match(String(first.context.errorMessage), /token \[redacted\]/);
  assert.doesNotMatch(String(first.context.errorMessage), /secret/);
  assert.equal('email' in first.context, false);
  assert.equal('userId' in first.context, false);
  assert.equal('token' in first.context, false);
  assert.equal('songs' in first.context, false);
  assert.doesNotMatch(first.error.message, /axel@example\.com|secret/);
  assert.match(first.error.stack ?? '', /at /);
});

void test('LOG-032: preserves safe OAuth error code and attempt availability without raw descriptions', () => {
  let reported: Record<string, unknown> | undefined;
  const report = createAppErrorReporter((_error, context) => { reported = context; return undefined; });
  report(new Error('Google sign-in failed for private@example.com'), {
    feature: 'account', operation: 'sign-in', stage: 'oauth-callback', provider: 'google',
    requestId: 'flow-123', errorCode: 'access_denied', oauthAttemptPresent: false,
  });

  assert.equal(reported?.errorCode, 'access_denied');
  assert.equal(reported?.oauthAttemptPresent, false);
  assert.equal('errorMessage' in (reported ?? {}), false);
  assert.doesNotMatch(JSON.stringify(reported), /private@example\.com|Google sign-in failed/);
});

void test('LOG-033: reports AI chat status and safe provider code without raw error text', () => {
  let reported: Record<string, unknown> | undefined;
  const report = createAppErrorReporter((_error, context) => { reported = context; return undefined; });
  const failure = Object.assign(new Error('private response body'), { status: 401, code: 'http_401' });
  report(failure, { feature: 'ai-coach', operation: 'chat', stage: 'response', requestId: 'request-401' });

  assert.equal(reported?.errorStatus, 401);
  assert.equal(reported?.errorCode, 'http_401');
  assert.equal(reported?.requestId, 'request-401');
  assert.equal('errorMessage' in (reported ?? {}), false);
  assert.doesNotMatch(JSON.stringify(reported), /private response body/);
});

void test('LOG-033: indexes only safe Sentry failure tags for diagnostic search', () => {
  assert.deepEqual(createSentryDiagnosticTags({
    feature: 'ai-coach', operation: 'chat', stage: 'response', provider: 'openai',
    requestId: 'request-401', errorCode: 'http_401', errorStatus: 401, oauthAttemptPresent: false,
    email: 'private@example.com', userId: 'private-account',
  }), {
    feature: 'ai-coach', operation: 'chat', stage: 'response', provider: 'openai',
    errorCode: 'http_401', errorStatus: '401', oauthAttemptPresent: 'false',
  });
});

void test('LOG-024: reports structured error details and nested causes with sensitive values redacted', () => {
  const captured: Array<{ context: Record<string, unknown> }> = [];
  const report = createAppErrorReporter((_error, context) => {
    captured.push({ context });
    return 'event-456';
  });
  const cause = Object.assign(new Error('permission denied for user private@example.com'), { code: '42501', status: 403 });
  const failure = Object.assign(new Error('request failed for private@example.com; token=secret-value'), {
    code: 'PGRST301', status: 401,
    details: 'JWT eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyIn0.signature rejected for 550e8400-e29b-41d4-a716-446655440000',
    hint: 'Check account_entitlements at https://db.example.test/table?apikey=secret',
    cause,
  });

  report(failure, { feature: 'account', operation: 'sync', stage: 'entitlement' });

  assert.deepEqual(captured[0]?.context, {
    feature: 'account', operation: 'sync', stage: 'entitlement',
    errorName: 'Error', errorCode: 'PGRST301', errorStatus: 401,
    errorMessage: 'request failed for [email]; token=[redacted]',
    errorDetails: 'JWT [redacted] rejected for [id]',
    errorHint: 'Check account_entitlements at [url]',
    errorCause: 'Error: permission denied for user [email] (42501, 403)',
  });

  report(new Error('private diagnostic text'), { feature: 'app', operation: 'client', stage: 'uncaught' });
  assert.equal('errorMessage' in (captured[1]?.context ?? {}), false);
});

void test('LOG-024: preserves PostgreSQL diagnostics while redacting common identifiers and credentials', () => {
  let reported: Record<string, unknown> | undefined;
  const report = createAppErrorReporter((_error, context) => { reported = context; return undefined; });

  report({
    code: '23514', status: 400,
    message: 'new row violates check constraint for axel@example.com; token=private-token',
    details: 'Failing row contains (550e8400-e29b-41d4-a716-446655440000, Moonlight, Axel, {"score":"private score"})',
    hint: 'See https://db.example.test/constraint?key=private',
  }, { feature: 'account', operation: 'sync', stage: 'save' });

  assert.deepEqual(reported, {
    feature: 'account', operation: 'sync', stage: 'save', errorName: 'Error',
    errorCode: '23514', errorStatus: 400,
    errorMessage: 'new row violates check constraint for [email]; token=[redacted]',
    errorDetails: 'Failing row contains ([id], Moonlight, Axel, {"score":"private score"})',
    errorHint: 'See [url]',
  });
  assert.doesNotMatch(JSON.stringify(reported), /axel@example.com|private-token|550e8400/);
});

void test('LOG-024: reports PostgreSQL constraint and row details', () => {
  let reported: Record<string, unknown> | undefined;
  const report = createAppErrorReporter((_error, context) => { reported = context; return undefined; });

  report({
    code: '23505', status: 409,
    message: 'duplicate key value violates unique constraint "chat_messages_pkey"',
    details: 'Key (user_id, id)=(private-user, private-message) already exists.',
  }, { feature: 'account', operation: 'sync', stage: 'save' });

  assert.deepEqual(reported, {
    feature: 'account', operation: 'sync', stage: 'save', errorName: 'Error',
    errorCode: '23505', errorStatus: 409, errorConstraint: 'chat_messages_pkey',
    errorMessage: 'duplicate key value violates unique constraint "chat_messages_pkey"',
    errorDetails: 'Key (user_id, id)=(private-user, private-message) already exists.',
  });
});

void test('LOG-024: preserves SQLSTATE messages, details, hints, and nested causes', () => {
  let reported: Record<string, unknown> | undefined;
  const report = createAppErrorReporter((_error, context) => { reported = context; return undefined; });

  report({
    code: '22P02', status: 400,
    message: 'invalid input syntax for type boolean: "private setting value"',
    details: 'Rejected value: private setting value',
    hint: 'Check private setting value before retrying',
    cause: { message: 'Rejected private setting value' },
  }, { feature: 'account', operation: 'sync', stage: 'save' });

  assert.deepEqual(reported, {
    feature: 'account', operation: 'sync', stage: 'save', errorName: 'Error',
    errorCode: '22P02', errorStatus: 400,
    errorMessage: 'invalid input syntax for type boolean: "private setting value"',
    errorDetails: 'Rejected value: private setting value',
    errorHint: 'Check private setting value before retrying',
    errorCause: 'Error: Rejected private setting value',
  });
});

void test('LOG-024: preserves the nested PostgreSQL error message under account sync wrappers', () => {
  let reported: Record<string, unknown> | undefined;
  const report = createAppErrorReporter((_error, context) => { reported = context; return undefined; });

  report({
    code: 'PGRST500', status: 500, message: 'database request failed',
    cause: { code: '22P02', status: 400, message: 'invalid boolean: "private setting value"' },
  }, { feature: 'account', operation: 'sync', stage: 'save' });

  assert.equal(reported?.errorCause, 'Error: invalid boolean: "private setting value" (22P02, 400)');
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
    tags: { feature: 'account', operation: 'sync', stage: 'save', errorCode: 'oauth_error', errorType: 'authentication_error', errorStatus: 401, oauthAttemptPresent: false, userId: 'account-123' },
  });

  assert.deepEqual(event.tags, {
    feature: 'account', operation: 'sync', stage: 'save', errorCode: 'oauth_error', errorType: 'authentication_error', errorStatus: 401, oauthAttemptPresent: false, errorName: 'TypeError',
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
    decisionLatencyMs: 125, providerLatencyMs: 45, inputTokens: 100, outputTokens: 10,
  }), { phase: 'load', status: 503, count: 2, requestId: 'request-1', decisionLatencyMs: 125, providerLatencyMs: 45, inputTokens: 100, outputTokens: 10 });
});

void test('LOG-023: capability-gap reports use stable fingerprints and only categorical data', () => {
  let captured: Record<string, unknown> | undefined;
  const report = createCapabilityGapReporter((event) => { captured = event; return 'gap-123'; });
  assert.equal(report({ issueKind: 'missing_capability', area: 'voice_navigation', transcript: 'private request' }), 'gap-123');
  assert.deepEqual(captured, {
    message: 'AI capability gap reported',
    tags: { feature: 'ai', operation: 'capability_gap', issueKind: 'missing_capability', area: 'voice_navigation' },
    fingerprint: ['ai-capability-gap', 'missing_capability', 'voice_navigation'],
    context: { feature: 'ai', operation: 'capability_gap', issueKind: 'missing_capability', area: 'voice_navigation' },
  });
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
