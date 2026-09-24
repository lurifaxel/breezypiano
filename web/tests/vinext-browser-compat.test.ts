import assert from 'node:assert/strict';
import test from 'node:test';
import { fixVinextBrowserProcessAccess } from '../lib/vinext-browser-compat.ts';

void test('GLOBAL-RUNTIME-001: Vinext process feature check uses a browser-safe global', () => {
  const source = 'process?.features?.typescript';
  assert.equal(fixVinextBrowserProcessAccess(source), 'globalThis.process?.features?.typescript');
});
