import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { parseEvalCases } from '../evals/runner.mjs';

void test('AI-EVAL-001 through AI-EVAL-004: live fixtures describe critical AI workflows', async () => {
  const fixturePath = resolve(import.meta.dirname, '../evals/fixtures/core.jsonl');
  const cases = parseEvalCases(await readFile(fixturePath, 'utf8'));
  assert.deepEqual(cases.map((item: { id: string; mode: string }) => ({ id: item.id, mode: item.mode })), [
    { id: 'create-song-single-hand-items', mode: 'live' },
    { id: 'edit-song-lyrics-and-mode', mode: 'live' },
    { id: 'show-note-sequence', mode: 'live' },
    { id: 'delete-song-requires-confirmation', mode: 'live' },
  ]);
  assert.equal(cases[1].expected.actions.sort().join(','), 'set_section_lyrics,set_song_visual_mode');
  assert.equal(cases[2].expected.visual.type, 'sequence');
  assert.equal(cases[3].expected.confirmationRequired, true);
});
