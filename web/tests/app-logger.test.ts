import assert from 'node:assert/strict';
import test from 'node:test';
import { createAppLogEntry, createLocalAppLogEntry, serializeAppLogs } from '../lib/app-logger.ts';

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

void test('LOG-015: local AI traces preserve prompts and tool data but redact credentials', () => {
  const entry = createLocalAppLogEntry('ai.trace', {
    request: { messages: [{ role: 'user', content: 'Create Imagine by John Lennon.' }], context: { selectedSong: null } },
    tool: { name: 'create_song', arguments: { title: 'Imagine' }, output: { ok: true } },
    memories: [{ content: 'private saved preference' }],
    memoryTrace: { name: 'recall_memory', arguments: '{"query":"private saved preference"}' },
    toolOutput: { type: 'function_call_output', output: '{"memories":[{"content":"private saved preference"}]}' },
    note: 'Bearer super-secret-token and access_token=another-secret',
    openAiKey: 'sk-example-secret',
    apiKey: 'sk-secret',
    authorization: 'Bearer secret',
  }, { timestamp: '2026-09-18T12:00:00.000Z', sessionId: 'session-1' });
  const context = entry.context as {
    request: { messages: Array<{ content: string }> };
    tool: { output: { ok: boolean } };
    memories: Array<{ content: string }>;
    memoryTrace: { arguments: string };
    toolOutput: { output: string };
  };

  assert.equal(context.request.messages[0].content, 'Create Imagine by John Lennon.');
  assert.equal(context.tool.output.ok, true);
  assert.equal('apiKey' in entry.context, false);
  assert.equal('openAiKey' in entry.context, false);
  assert.equal('authorization' in entry.context, false);
  assert.equal(context.memories[0].content, 'private saved preference');
  assert.equal(context.memoryTrace.arguments, '{"query":"private saved preference"}');
  assert.match(context.toolOutput.output, /private saved preference/);
  assert.equal((entry.context.note as string).includes('super-secret-token'), false);
  assert.equal((entry.context.note as string).includes('another-secret'), false);
});
