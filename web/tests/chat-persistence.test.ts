import assert from 'node:assert/strict';
import test from 'node:test';

import { createCoalescingSaveQueue, createLatestSaveQueue } from '../lib/chat-persistence.ts';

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

void test('ACCOUNT-032: account and chat saves share serialization while coalescing their own kind', async () => {
  const started: string[] = [];
  const release: Array<() => void> = [];
  const queue = createCoalescingSaveQueue();
  const save = (label: string) => queue(label.startsWith('chat') ? 'chats' : 'data', async () => {
    started.push(label);
    await new Promise<void>((resolve) => release.push(resolve));
  });
  const first = save('data-1');
  const second = save('chat-1');
  const third = save('chat-2');
  assert.deepEqual(started, ['data-1']);
  release.shift()?.();
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(started, ['data-1', 'chat-2']);
  release.shift()?.();
  await Promise.all([first, second, third]);
});

void test('ACCOUNT-044: a failed coalesced chat snapshot remains retryable', async () => {
  const queue = createCoalescingSaveQueue();
  const calls: string[] = [];
  await assert.rejects(queue('chats', async () => { calls.push('failed'); throw new Error('offline'); }), /offline/);
  await queue('chats', async () => { calls.push('retried'); });
  assert.deepEqual(calls, ['failed', 'retried']);
});

void test('ACCOUNT-086: conflicted account snapshots can be discarded before loading the latest revision', async () => {
  const queue = createCoalescingSaveQueue();
  const calls: string[] = [];
  await assert.rejects(queue('data', async () => { calls.push('stale'); throw new Error('conflict'); }), /conflict/);
  queue.discard('data');
  await queue('chats', async () => { calls.push('latest chats'); });
  assert.deepEqual(calls, ['stale', 'latest chats']);
});

void test('ACCOUNT-082: discarding an in-flight failed account save prevents it from being retried', async () => {
  const queue = createCoalescingSaveQueue();
  const calls: string[] = [];
  let rejectSave!: (error: Error) => void;
  const pendingSave = queue('data', () => new Promise<void>((_resolve, reject) => { rejectSave = reject; }));
  queue.discard('data');
  rejectSave(new Error('offline'));
  await assert.rejects(pendingSave, /offline/);
  await queue('chats', async () => { calls.push('latest chats'); });
  assert.deepEqual(calls, ['latest chats']);
});
