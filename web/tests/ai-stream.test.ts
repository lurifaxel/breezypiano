import assert from 'node:assert/strict';
import test from 'node:test';
import { addFunctionCallAlias, canonicalFunctionCallId, consumeSseBuffer, createAiHttpError, describeAiEmptyResponse, describeAiHttpError, describeAiHttpFailure, describeAiStreamFailure, getAiHttpErrorUserMessage, getAiResponseText, getAiStreamFailure, sanitizeAiStream } from '../lib/ai-stream.ts';

void test('AI-TRANSCRIBE-021: streamed tool arguments resolve both item and call identifiers', () => {
  const aliases = new Map<string, string>();
  addFunctionCallAlias(aliases, { id: 'item-dictation', call_id: 'call-dictation' });
  assert.equal(canonicalFunctionCallId('item-dictation', aliases), 'call-dictation');
});

void test('AI-CHAT-008/LOG-011: consumes split SSE frames and preserves event metadata', () => {
  const first = consumeSseBuffer('data: {"type":"response.output_text.de', false);
  assert.deepEqual(first.events, []);
  const second = consumeSseBuffer(`${first.remainder}lta","delta":"Hi"}\r\n\r\ndata: {"type":"response.completed","response":{"id":"resp-1"}}`, true);
  assert.deepEqual(second.events, [
    { type: 'response.output_text.delta', delta: 'Hi' },
    { type: 'response.completed', response: { id: 'resp-1' } },
  ]);
  assert.equal(second.remainder, '');
});

void test('AI-CHAT-009/LOG-012: empty streams are distinguishable from parser leftovers', () => {
  const result = consumeSseBuffer('data: [DONE]\r\n\r\n', true);
  assert.deepEqual(result.events, [{ type: '__done__' }]);
  assert.equal(result.remainder, '');
});

void test('AI-CHAT-010/LOG-013: provider failure events expose safe diagnostic metadata', () => {
  assert.deepEqual(getAiStreamFailure({ type: 'error', error: { code: 'rate_limit_exceeded', type: 'invalid_request_error', message: 'private provider detail' } }), {
    code: 'rate_limit_exceeded',
    type: 'invalid_request_error',
  });
  assert.deepEqual(getAiStreamFailure({ type: 'response.failed', response: { status: 'failed', error: { code: 'model_error', type: 'server_error' } } }), {
    code: 'model_error',
    type: 'server_error',
    status: 'failed',
  });
  assert.deepEqual(getAiStreamFailure({ type: 'response.incomplete', response: { incomplete_details: { reason: 'content_filter' } } }), { code: 'content_filter', type: 'incomplete' });
  assert.equal(getAiStreamFailure({ type: 'response.completed' }), null);
  assert.equal(describeAiStreamFailure({ code: 'insufficient_quota' }), 'Your OpenAI key has no remaining quota. Replace it in Settings or resolve billing, then try again.');
  assert.match(describeAiStreamFailure({ code: 'content_filter' }, { hasImage: true }), /chords only/i);
  assert.doesNotMatch(describeAiStreamFailure({ code: 'content_filter' }), /image|chords/i);
});

void test('AI-CHAT-014/LOG-014: context follow-up errors expose safe HTTP/provider metadata', () => {
  assert.deepEqual(describeAiHttpFailure(422, '{"error":"{\\"error\\":{\\"type\\":\\"invalid_request_error\\",\\"code\\":\\"invalid_function_parameters\\",\\"param\\":\\"tools[1].parameters\\",\\"message\\":\\"private detail\\"}}"}'), {
    status: 422,
    type: 'invalid_request_error',
    code: 'invalid_function_parameters',
    param: 'tools[1].parameters',
  });
  assert.deepEqual(describeAiHttpFailure(502, 'not json'), { status: 502 });
  assert.equal(describeAiHttpError(401, '{"error":{"code":"invalid_api_key","message":"private detail"}}'), 'Your OpenAI key was rejected. Replace it in Settings, then try again.');
  assert.equal(describeAiHttpError(401, '{"error":{"code":"invalid_api_key"}}', { managed: true }), 'Breezy Piano managed AI access is temporarily unavailable. Please try again or contact support.');
});

void test('LOG-033: HTTP errors retain safe status/provider code without retaining raw response bodies', () => {
  const routeError = createAiHttpError(401, '{"error":"Sign in to use Breezy Piano AI access."}');
  assert.equal(routeError.message, 'The AI request failed.');
  assert.equal(routeError.status, 401);
  assert.equal(routeError.code, 'http_401');
  assert.equal(getAiHttpErrorUserMessage(routeError), 'Sign in to use Breezy Piano AI access.');
  assert.doesNotMatch(routeError.stack ?? '', /Sign in to use Breezy Piano AI access/);
  assert.doesNotMatch(JSON.stringify(routeError), /Sign in to use Breezy Piano AI access/);

  const providerError = createAiHttpError(429, '{"error":{"type":"server_error","code":"rate_limit_exceeded","message":"private provider response"}}');
  assert.equal(providerError.status, 429);
  assert.equal(providerError.type, 'server_error');
  assert.equal(providerError.code, 'rate_limit_exceeded');
  assert.equal(providerError.message, 'The AI request failed.');
  assert.doesNotMatch(JSON.stringify(providerError), /private provider response/);
});

void test('AI-CHAT-024: completed Responses API events expose assistant text', () => {
  assert.equal(getAiResponseText({ type: 'response.completed', response: { output: [{ content: [{ type: 'output_text', text: 'Read result.' }] }] } }), 'Read result.');
  assert.equal(getAiResponseText({ type: 'response.completed', response: { output: [{ content: [{ type: 'function_call', text: 'not assistant text' }] }] } }), '');
  assert.equal(getAiResponseText({ type: 'response.output_text.done', text: 'Done.' }), 'Done.');
  assert.equal(getAiResponseText({ type: 'response.completed' }, 'Already streamed.'), 'Already streamed.');
});

void test('AI-PROVIDER-010: streamed provider failures are sanitized before reaching the browser', async () => {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('data: {"type":"error","error":{"code":"invalid_api_key","message":"private detail"}}\n\n'));
      controller.close();
    },
  });
  const body = await new Response(sanitizeAiStream(stream)).text();
  assert.match(body, /invalid_api_key/);
  assert.doesNotMatch(body, /private detail/);
});

void test('LOG-023: streamed capability reports are captured from categorical tool arguments', async () => {
  const report: unknown[] = [];
  const events = [
    { type: 'response.output_item.added', item: { type: 'function_call', id: 'item-1', call_id: 'call-1', name: 'report_capability_gap' } },
    { type: 'response.function_call_arguments.done', item_id: 'item-1', arguments: '{"issueKind":"user_frustration","area":"dialog","transcript":"private"}' },
  ];
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('')));
      controller.close();
    },
  });
  await new Response(sanitizeAiStream(stream, (value) => report.push(value))).text();
  assert.deepEqual(report, [{ issueKind: 'user_frustration', area: 'dialog', transcript: 'private' }]);
});

void test('AI-CHAT-087: empty responses explain image recovery', () => {
  assert.match(describeAiEmptyResponse(true), /clearer image/i);
  assert.match(describeAiEmptyResponse(true), /exactly what you want/i);
  assert.match(describeAiEmptyResponse(false), /rephrasing/i);
});
