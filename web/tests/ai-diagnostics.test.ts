import assert from 'node:assert/strict';
import test from 'node:test';
import { createAiActionRejection, createAiChatFailureDiagnostic, createAiRequestFailureMetadata } from '../lib/ai-diagnostics.ts';

void test('LOG-014: AI action rejection diagnostics preserve safe structured details', () => {
  const diagnostic = createAiActionRejection({
    requestId: 'req-123',
    responseId: 'resp-456',
    actionType: 'create_song',
    validator: 'chord-groups-v2',
    violation: 'left_group_requires_at_least_two_chords',
    expectedResult: 'valid chord indexes grouped by hand',
    details: { chordCount: 3, leftGroupCount: 1, rightGroupCount: 0 },
    prompt: 'raw user prompt',
    arguments: { title: 'private title', lyrics: 'private lyrics' },
  });

  assert.deepEqual(diagnostic, {
    event: 'ai.action.rejected',
    requestId: 'req-123',
    responseId: 'resp-456',
    actionType: 'create_song',
    validator: 'chord-groups-v2',
    violation: 'left_group_requires_at_least_two_chords',
    expectedResult: 'valid chord indexes grouped by hand',
    details: { chordCount: 3, leftGroupCount: 1, rightGroupCount: 0 },
  });
  assert.doesNotMatch(JSON.stringify(diagnostic), /raw user prompt|private title|private lyrics/);
});

void test('LOG-033: AI failure metadata contains only validated status, code, and type', () => {
  const failure = Object.assign(new Error('private prompt and provider response'), {
    status: 401, code: 'invalid_api_key', type: 'authentication_error', body: 'private response body',
  });
  const diagnostic = createAiRequestFailureMetadata(failure);
  assert.deepEqual(diagnostic, { status: 401, errorCode: 'invalid_api_key', errorType: 'authentication_error' });
  assert.doesNotMatch(JSON.stringify(diagnostic), /private prompt|provider response|private response body/);

  const unsafe = Object.assign(new Error('ignore'), { status: 700, code: 'private@example.com', type: 'not safe!' });
  assert.deepEqual(createAiRequestFailureMetadata(unsafe), {});
});

void test('LOG-033: builds a correlated chat failure diagnostic without raw error text', () => {
  const failure = Object.assign(new Error('private prompt and raw provider body'), {
    status: 401, code: 'http_401', type: 'authentication_error',
  });
  const diagnostic = createAiChatFailureDiagnostic(failure, { requestId: 'request-401', phase: 'response' });
  assert.deepEqual(diagnostic, {
    context: {
      feature: 'ai-coach', operation: 'chat', stage: 'response', requestId: 'request-401',
      status: 401, errorCode: 'http_401', errorType: 'authentication_error',
    },
    event: {
      requestId: 'request-401', phase: 'response', errorName: 'Error',
      status: 401, errorCode: 'http_401', errorType: 'authentication_error',
    },
  });
  assert.doesNotMatch(JSON.stringify(diagnostic), /private prompt|raw provider body/);
});
