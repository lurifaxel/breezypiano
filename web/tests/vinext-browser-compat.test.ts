import assert from 'node:assert/strict';
import test from 'node:test';
import { fixVinextBrowserProcessAccess } from '../lib/vinext-browser-compat.ts';

void test('GLOBAL-RUNTIME-001: Vinext process feature check uses a browser-safe global', () => {
  const source = 'const first = process?.features?.typescript; const second = process?.features?.typescript;';
  const result = fixVinextBrowserProcessAccess(source, 'vinext-runtime.js');
  assert.ok(result);
  assert.equal(result.code, 'const first = globalThis.process?.features?.typescript; const second = globalThis.process?.features?.typescript;');
  assert.equal(result.map.sourcesContent?.[0], source);
});
