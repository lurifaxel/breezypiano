import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { runCached } from '../scripts/verification-cache.mjs';

void test('cached verification stages reuse only successful results', async () => {
  const root = await mkdtemp(resolve(tmpdir(), 'breezypiano-cache-'));
  const cachePath = resolve(root, 'stage.json');
  let runs = 0;
  try {
    assert.deepEqual(await runCached(cachePath, async () => { runs += 1; return 0; }), { cached: false, exitCode: 0 });
    assert.deepEqual(await runCached(cachePath, async () => { runs += 1; return 0; }), { cached: true, exitCode: 0 });
    assert.equal(runs, 1);
    assert.deepEqual(await runCached(resolve(root, 'failed.json'), async () => { runs += 1; return 1; }), { cached: false, exitCode: 1 });
    assert.deepEqual(await runCached(resolve(root, 'failed.json'), async () => { runs += 1; return 0; }), { cached: false, exitCode: 0 });
    assert.equal(runs, 3);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
