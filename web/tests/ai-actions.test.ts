import test from 'node:test';
import assert from 'node:assert/strict';
import { describeAiAction, isDestructiveAiAction, validateAiAction } from '../lib/ai-actions.ts';

void test('AI-SAFETY-001/003/004: classifies and describes actions', () => {
  const edit = { type: 'edit_song_chord', songId: 'song-1', sectionId: 'verse', chordIndex: 0, chord: 'Am' } as const;
  const deletion = { type: 'delete_song', songId: 'song-1' } as const;
  assert.equal(isDestructiveAiAction(edit), false);
  assert.equal(isDestructiveAiAction(deletion), true);
  assert.match(describeAiAction(deletion), /Delete song song-1/);
  assert.deepEqual(validateAiAction(edit), edit);
});

void test('AI-SAFETY-005: rejects incomplete or unknown actions', () => {
  assert.equal(validateAiAction({ type: 'delete_song' }), null);
  assert.equal(validateAiAction({ type: 'launch_rocket' }), null);
  assert.equal(validateAiAction({ type: 'edit_song_chord', songId: 's', sectionId: 'x', chordIndex: '0', chord: 'C' }), null);
});
