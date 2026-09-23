import assert from 'node:assert/strict';
import { addMemory } from '../lib/ai-memory.ts';
import { completedToolExchange, functionCalls, requestLiveAiResponse, responseText } from './ai-live-eval.mjs';

const apiKey = process.env.OPENAI_API_KEY?.trim();
if (!apiKey) throw new Error('AI-EVAL-002: set OPENAI_API_KEY in .env to run this opt-in live eval.');

const writePrompt = 'Remember this profile for future piano coaching: my name is Axel, I am a beginner pianist, and I like pop music. Confirm briefly.';
let messages = [{ role: 'user', content: writePrompt }];
const writeResponse = await requestLiveAiResponse(apiKey, messages, writePrompt);
const writes = functionCalls(writeResponse, 'remember_memory');
assert.ok(writes.length > 0, 'AI-EVAL-002: model should call remember_memory');

let memories = [];
for (const call of writes) {
  const input = JSON.parse(call.arguments);
  assert.ok(['preference', 'ability', 'goal'].includes(input.category), 'AI-EVAL-002: memory category is valid');
  assert.equal(typeof input.content, 'string', 'AI-EVAL-002: memory has content');
  memories = addMemory(memories, { ...input, now: 1 });
}
const rememberedFacts = memories.map((memory) => memory.content.toLowerCase()).join(' ');
assert.match(rememberedFacts, /axel/, 'AI-EVAL-002: model records the name');
assert.match(rememberedFacts, /beginner/, 'AI-EVAL-002: model records the piano level');

const writeFollowup = await requestLiveAiResponse(apiKey, messages, writePrompt, completedToolExchange(writes, writes.map(() => ({ ok: true }))));
const writeText = responseText(writeFollowup);
assert.ok(writeText.length > 10, 'AI-EVAL-002: model responds after the memory write');
messages = [...messages, { role: 'assistant', content: writeText }];

const recallPrompt = 'Recall my saved memory and tell me my name and piano skill level in one short sentence.';
const recallMessages = [{ role: 'user', content: recallPrompt }];
const recallResponse = await requestLiveAiResponse(apiKey, recallMessages, recallPrompt);
const reads = functionCalls(recallResponse, 'recall_memory');
assert.ok(reads.length > 0, 'AI-EVAL-002: model should call recall_memory');
const recallResults = reads.map((call) => {
  const query = JSON.parse(call.arguments);
  assert.ok(query.query?.trim(), 'AI-EVAL-002: recall request includes a query');
  return memories.filter((memory) => !query.category || memory.category === query.category).slice(0, query.limit ?? 5);
});
assert.ok(recallResults.flat().some((memory) => /axel/i.test(memory.content)), 'AI-EVAL-002: simulated memory tool returns the saved profile');

const recallFollowup = await requestLiveAiResponse(apiKey, recallMessages, recallPrompt, completedToolExchange(reads, recallResults.map((result) => ({ memories: result }))));
const answer = responseText(recallFollowup);
assert.match(answer, /axel/i, 'AI-EVAL-002: final answer recalls the name');
assert.match(answer, /beginner/i, 'AI-EVAL-002: final answer recalls the piano level');
console.log('PASS: AI-EVAL-002 live memory tool calls and contextual follow-up');
