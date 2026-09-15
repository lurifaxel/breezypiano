import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { withDirectoryLock } from '../scripts/verification-lock.mjs';

void test('directory lock serializes concurrent verification work', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'breezypiano-lock-'));
  const lockPath = resolve(root, 'build.lock');
  let active = 0;
  let maximum = 0;
  try {
    await Promise.all([
      withDirectoryLock(lockPath, async () => {
        active += 1;
        maximum = Math.max(maximum, active);
        await new Promise((accept) => setTimeout(accept, 20));
        active -= 1;
      }),
      withDirectoryLock(lockPath, async () => {
        active += 1;
        maximum = Math.max(maximum, active);
        active -= 1;
      }),
    ]);
    assert.equal(maximum, 1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
