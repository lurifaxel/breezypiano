import assert from 'node:assert/strict';
import test from 'node:test';
import { createAppLogEntry, serializeAppLogs } from '../lib/app-logger.ts';

void test('LOG-002/004/005: app log entries preserve safe metadata and redact sensitive fields', () => {
  const entry = createAppLogEntry('ai.request.started', {
    provider: 'openai',
    requestId: 'request-1',
    messageLength: 12,
    apiKey: 'sk-secret',
    content: 'raw chat text',
    prompt: 'raw prompt',
  }, { timestamp: '2026-09-10T12:00:00.000Z', sessionId: 'session-1' });

  assert.equal(entry.namespace, 'breezypiano:app');
  assert.equal(entry.context.provider, 'openai');
  assert.equal(entry.context.messageLength, 12);
  assert.equal('apiKey' in entry.context, false);
  assert.equal('content' in entry.context, false);
  assert.equal('prompt' in entry.context, false);
  assert.equal(entry.timestamp, '2026-09-10T12:00:00.000Z');
  assert.equal(entry.sessionId, 'session-1');
});

void test('LOG-008/009: app logs serialize as JSON Lines without raw chat text', () => {
  const entry = createAppLogEntry('ai.response.completed', { textChars: 42 }, {
    timestamp: '2026-09-10T12:00:00.000Z',
    sessionId: 'session-1',
  });

  const serialized = serializeAppLogs([entry]);
  assert.equal(serialized.split('\n').length, 2);
  assert.match(serialized, /ai\.response\.completed/);
  assert.doesNotMatch(serialized, /raw chat text/);
});
