import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const script = resolve(import.meta.dirname, '../scripts/capture-storybook.mjs');

void test('STORYBOOK-005: screenshot command requires named stories', async () => {
  const result = await new Promise((accept, reject) => {
    const child = spawn(process.execPath, [script], {
      cwd: resolve(import.meta.dirname, '..'),
    });
    let output = '';
    child.stdout.on('data', (chunk) => {
      output += chunk;
    });
    child.stderr.on('data', (chunk) => {
      output += chunk;
    });
    child.once('error', reject);
    child.once('close', (code) => accept({ code, output }));
  });
  assert.equal(result.code, 1);
  assert.match(result.output, /--stories/);
});
