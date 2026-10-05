import assert from 'node:assert/strict';
import { completedToolExchange, functionCalls, requestLiveAiResponse } from './ai-live-eval.mjs';

const apiKey = process.env.OPENAI_API_KEY?.trim();
if (!apiKey)
  throw new Error(
    'AI-EVAL-008: set OPENAI_API_KEY in .env to run this opt-in live model eval.',
  );

const song = {
  id: 'imagine-eval',
  title: 'Imagine',
  artist: 'John Lennon',
  sections: [
    { id: 'intro-eval', name: 'Intro', progression: 'C C C Cmaj7 F F F F' },
  ],
};
const context = {
  activeView: 'songs',
  selectedSongId: song.id,
  selectedSong: song,
  songs: [song],
  guidedResults: [],
};
const prompt =
  'The lesson explicitly asks for right hand A4–B♭4–B4–C5 as a gentle chromatic climb. Add those exact four notes to the Intro of Imagine as one sequence.';
let response = await requestLiveAiResponse(
  apiKey,
  [{ role: 'user', content: prompt }],
  prompt,
  undefined,
  context,
);
let calls = functionCalls(response);
const readCalls = calls.filter((item) => item.name === 'read_app');
if (readCalls.length) {
  response = await requestLiveAiResponse(
    apiKey,
    [{ role: 'user', content: prompt }],
    prompt,
    completedToolExchange(readCalls, readCalls.map((call) => {
      const request = JSON.parse(call.arguments);
      return request.query === 'song' && request.songId === song.id ? { song } : { error: 'Unexpected read request.' };
    })),
    context,
  );
  calls = [...calls, ...functionCalls(response)];
}
const call = calls.findLast((item) => item.name === 'add_sequence');
assert.ok(
  call,
  `AI-EVAL-008: model should use add_sequence; tool calls=${calls.map((item) => item.name).join(', ') || 'none'}`,
);
assert.equal(
  calls.some((item) => item.name === 'add_chord'),
  false,
  'AI-EVAL-008: do not split the flourish into separate chord entries',
);

let action;
try {
  action = JSON.parse(call.arguments);
} catch {
  assert.fail('AI-EVAL-008: add_sequence arguments should be valid JSON');
}
assert.equal(action.songId, song.id, 'AI-EVAL-008: targets Imagine');
assert.equal(action.sectionId, 'intro-eval', 'AI-EVAL-008: targets Intro');
assert.deepEqual(
  action.notes.map((note) => note.pitch),
  [69, 70, 71, 72],
  'AI-EVAL-008: preserves A4–B♭4–B4–C5',
);
assert.ok(
  action.notes.every(
    (note) =>
      Number.isFinite(note.start) &&
      note.start >= 0 &&
      Number.isFinite(note.duration) &&
      note.duration > 0,
  ),
  'AI-EVAL-008: supplies playable timing',
);
assert.ok(
  action.notes.every(
    (note, index) => index === 0 || note.start > action.notes[index - 1].start,
  ),
  'AI-EVAL-008: keeps the requested notes in an ordered climb',
);
console.log(
  'PASS: AI-EVAL-008 adds the exact lesson flourish as one timed sequence',
);
