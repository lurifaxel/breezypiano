import assert from 'node:assert/strict';
import test from 'node:test';
import { addMemory, recallMemories, type AiMemory } from '../lib/ai-memory.ts';

void test('AI-MEMORY-005/006/007/009: stores safe memories, updates duplicates, and recalls relevant facts', () => {
  const existing: AiMemory[] = [{ id: '1', category: 'goal', content: 'Learn C major', createdAt: 1, updatedAt: 1 }];
  const updated = addMemory(existing, { category: 'goal', content: 'Learn C major chords faster', now: 2 });
  assert.equal(updated.length, 1);
  assert.equal(updated[0]?.content, 'Learn C major chords faster');
  assert.deepEqual(recallMemories(updated, { query: 'major chords', limit: 5 }).map((memory) => memory.content), ['Learn C major chords faster']);
  assert.equal(addMemory(updated, { category: 'goal', content: 'sk-test-key', now: 3 }).length, 1);
});
