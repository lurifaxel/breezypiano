import assert from 'node:assert/strict';
import test from 'node:test';

import { cleanupBrowserBackends } from '../lib/browser-persistence.ts';

void test('ACCOUNT-030: browser cleanup attempts legacy storage after IndexedDB failure', async () => {
  let legacyCleanup = false;
  await assert.rejects(
    cleanupBrowserBackends(
      async () => { throw new Error('IndexedDB unavailable'); },
      async () => { legacyCleanup = true; },
    ),
    /IndexedDB unavailable/,
  );
  assert.equal(legacyCleanup, true);
});
