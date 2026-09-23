import assert from 'node:assert/strict';
import { functionCalls, requestLiveAiResponse } from './ai-live-eval.mjs';

const apiKey = process.env.OPENAI_API_KEY?.trim();
if (!apiKey) throw new Error('AI-EVAL-003: set OPENAI_API_KEY in .env to run this opt-in live eval.');

const expectedSections = {
  intro: ['C', 'G', 'Am', 'F'],
  'verse 1': ['Am', 'F', 'C', 'G'],
  'chorus 1': ['F', 'C', 'G', 'Am'],
};
const progression = (value) => value.replace(/[×✕]/g, 'x').split(/[\s,|]+/).filter(Boolean).map((token) => token.toLowerCase().replace(/^a#/, 'bb').replace(/\/a#$/, '/bb'));
const sectionKey = (name) => name.trim().toLowerCase();

const prompt = `Create a song titled exactly "Source snapshot eval" by Eval Artist. Use this verified source snapshot as the sole source of truth, preserving exact chord spellings and order. Intro: C | G | Am | F. Verse 1: Am | F | C | G. Chorus 1: F | C | G | Am.`;
const response = await requestLiveAiResponse(apiKey, [{ role: 'user', content: prompt }], prompt);
const call = functionCalls(response, 'create_song').at(-1);
assert.ok(call, `AI-EVAL-003: model returns a create_song call; output=${response.output?.map((item) => `${item.type}:${item.name ?? item.content?.map((part) => part.text ?? '').join(' ').slice(0, 200) ?? ''}`).join(' | ')}`);

const song = JSON.parse(call.arguments);
assert.equal(song.title, 'Source snapshot eval', 'AI-EVAL-003: song title is preserved');
for (const [name, expected] of Object.entries(expectedSections)) {
  const section = song.sections?.find((candidate) => sectionKey(candidate.name) === name);
  assert.ok(section, `AI-EVAL-003: create_song includes ${name}`);
  assert.deepEqual(progression(section.progression ?? ''), expected.map((chord) => chord.toLowerCase()), `AI-EVAL-003: ${name} matches the pinned source progression`);
}
console.log('PASS: AI-EVAL-003 source snapshot and exact chord progressions');
