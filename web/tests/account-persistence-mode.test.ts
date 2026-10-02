import assert from 'node:assert/strict';
import test from 'node:test';
import { isBrowserPersistenceMode, setAccountPersistenceMode, updateAccountPersistenceMode } from '../lib/account-persistence-mode.ts';

void test('ACCOUNT-058: shared account persistence changes before applying account settings', () => {
  setAccountPersistenceMode('browser');
  let appliedMode: 'browser' | 'account' = 'browser';

  updateAccountPersistenceMode('account', (mode) => {
    assert.equal(isBrowserPersistenceMode(), false, 'ACCOUNT-058: remote settings must see account persistence immediately');
    appliedMode = mode;
  });

  assert.equal(appliedMode, 'account');
});
