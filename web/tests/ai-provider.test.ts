import test from 'node:test';
import assert from 'node:assert/strict';
import { createOpenAiStream } from '../lib/ai-provider.ts';

void test('AI-PROVIDER-004: uses the valid Luna model ID with medium reasoning', async () => {
  const originalFetch = globalThis.fetch;
  const originalModel = process.env.OPENAI_MODEL;
  let requestBody: { model?: string; reasoning?: { effort?: string } } = {};
  delete process.env.OPENAI_MODEL;
  globalThis.fetch = async (_input, init) => {
    if (typeof init?.body !== 'string') throw new Error('Expected JSON request body.');
    requestBody = JSON.parse(init.body) as typeof requestBody;
    return new Response(null, { status: 200 });
  };
  try {
    await createOpenAiStream({ apiKey: 'test-key', messages: [], context: {} });
  } finally {
    globalThis.fetch = originalFetch;
    if (originalModel === undefined) delete process.env.OPENAI_MODEL;
    else process.env.OPENAI_MODEL = originalModel;
  }
  assert.equal(requestBody.model, 'gpt-5.6-luna');
  assert.equal(requestBody.reasoning?.effort, 'medium');
});
