import assert from 'node:assert/strict';
import test from 'node:test';
import { createAiActionRejection } from '../lib/ai-diagnostics.ts';

void test('LOG-014: AI action rejection diagnostics preserve safe structured details', () => {
  const diagnostic = createAiActionRejection({
    requestId: 'req-123',
    responseId: 'resp-456',
    actionType: 'create_song',
    validator: 'chord-groups-v2',
    violation: 'left_group_requires_at_least_two_chords',
    expectedResult: 'valid chord indexes grouped by hand',
    details: { chordCount: 3, leftGroupCount: 1, rightGroupCount: 0 },
    prompt: 'raw user prompt',
    arguments: { title: 'private title', lyrics: 'private lyrics' },
  });

  assert.deepEqual(diagnostic, {
    event: 'ai.action.rejected',
    requestId: 'req-123',
    responseId: 'resp-456',
    actionType: 'create_song',
    validator: 'chord-groups-v2',
    violation: 'left_group_requires_at_least_two_chords',
    expectedResult: 'valid chord indexes grouped by hand',
    details: { chordCount: 3, leftGroupCount: 1, rightGroupCount: 0 },
  });
  assert.doesNotMatch(JSON.stringify(diagnostic), /raw user prompt|private title|private lyrics/);
});
