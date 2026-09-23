import assert from 'node:assert/strict';
import { createOpenAiStream } from '../lib/ai-provider.ts';

export async function requestLiveAiResponse(apiKey, messages, latestUserText, toolOutputs, context = {}) {
  const response = await createOpenAiStream({ apiKey, messages, latestUserText, context, ...(toolOutputs ? { toolOutputs } : {}) });
  const body = await response.text();
  assert.ok(response.ok, `OpenAI returned ${response.status}: ${body.slice(0, 500)}`);

  const events = body.split(/\r?\n/).flatMap((line) => {
    if (!line.startsWith('data: ')) return [];
    try { return [JSON.parse(line.slice(6))]; } catch { return []; }
  });
  const failure = events.findLast((event) => event.type === 'error' || event.type === 'response.failed' || event.type === 'response.incomplete');
  assert.ok(!failure, `OpenAI stream failed: ${JSON.stringify(failure)}`);
  const completed = events.findLast((event) => event.type === 'response.completed');
  assert.ok(completed?.response, 'OpenAI stream should complete with a response');
  return { ...completed.response, events };
}

export const functionCalls = (response, name) => response.output?.filter((item) => item.type === 'function_call' && (!name || item.name === name)) ?? [];

export const responseText = (response) => response.output
  ?.filter((item) => item.type === 'message')
  .flatMap((item) => item.content ?? [])
  .filter((part) => part.type === 'output_text')
  .map((part) => part.text)
  .join('\n') ?? '';

export const completedToolExchange = (calls, outputs) => calls.flatMap((call, index) => [
  { type: 'function_call', call_id: call.call_id, name: call.name, arguments: call.arguments },
  { type: 'function_call_output', call_id: call.call_id, output: JSON.stringify(outputs[index]) },
]);
