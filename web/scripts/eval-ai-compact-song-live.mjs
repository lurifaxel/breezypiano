import assert from 'node:assert/strict';
import { readAiCapability, buildAiContextPulse } from '../lib/ai-capabilities.ts';
import { validateAiAction } from '../lib/ai-actions.ts';
import { evaluateCompactSong } from './ai-compact-song-eval.mjs';
import { completedToolExchange, functionCalls, requestLiveAiResponse } from './ai-live-eval.mjs';

const apiKey = process.env.OPENAI_API_KEY?.trim();
if (!apiKey) throw new Error('AI-EVAL-010: set OPENAI_API_KEY in .env to run this opt-in live eval.');

const group = { id: 'swedish-songs-eval', name: 'Svenska låtar', songIds: [] };
const state = { activeView: 'chord-explorer', selectedSongId: null, songs: [], songGroups: [group], pinnedChords: [], guidedResults: [], settings: {} };
const context = buildAiContextPulse(state);
const prompt = 'Skapa Sand av Molly Sandén i min mapp med Svenska låtar.';
const messages = [{ role: 'user', content: prompt }];
let history = [];
let groupRead = false;
let created;

for (let round = 0; round < 5; round += 1) {
  const response = await requestLiveAiResponse(apiKey, messages, prompt, history.length ? history : undefined, context);
  const calls = functionCalls(response);
  const creation = calls.find((call) => call.name === 'create_song');
  if (creation) {
    assert.ok(groupRead, 'AI-EVAL-010: read groups before creating the song');
    const draft = JSON.parse(creation.arguments);
    assert.notEqual(draft.arrangement, 'full', 'AI-EVAL-010: the default request must not select a full arrangement');
    created = validateAiAction({ type: 'create_song', ...draft });
    break;
  }
  const contextCalls = calls.filter((call) => ['read_app', 'remember_memory', 'recall_memory', 'report_capability_gap'].includes(call.name));
  assert.ok(contextCalls.length, 'AI-EVAL-010: model must look up the group and create the song');
  const outputs = contextCalls.map((call) => {
    if (call.name === 'remember_memory') return { ok: true };
    if (call.name === 'recall_memory') return { memories: [] };
    if (call.name === 'report_capability_gap') return { reported: true };
    const request = JSON.parse(call.arguments);
    if (request.query === 'groups') groupRead = true;
    return readAiCapability(state, request);
  });
  history = [...history, ...completedToolExchange(contextCalls, outputs)];
}

assert.ok(created, 'AI-EVAL-010: model must create Sand within four follow-up rounds');
const failures = evaluateCompactSong(created, group.id);
assert.deepEqual(failures, [], `AI-EVAL-010/011: ${failures.join('; ')}; sections=${JSON.stringify(created.sections)}`);
console.log(`PASS: AI-EVAL-010/011 Sand is compact and placed in Svenska låtar (${created.sections.length} sections)`);
