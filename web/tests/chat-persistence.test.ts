import assert from 'node:assert/strict';
import test from 'node:test';

import { createLatestSaveQueue } from '../lib/chat-persistence.ts';

void test('ACCOUNT-029: chat saves serialize and retain the latest pending snapshot', async () => {
  const started: string[] = [];
  const release: Array<() => void> = [];
  const saved: string[] = [];
  const save = (value: string) => {
    started.push(value);
    return new Promise<void>((resolve) => release.push(() => { saved.push(value); resolve(); }));
  };
  const queue = createLatestSaveQueue(save);
  const first = queue('first');
  const second = queue('second');
  const third = queue('third');
  assert.deepEqual(started, ['first']);
  release.shift()?.();
  await Promise.resolve();
  assert.deepEqual(started, ['first', 'third']);
  release.shift()?.();
  await Promise.all([first, second, third]);
  assert.deepEqual(saved, ['first', 'third']);
});
