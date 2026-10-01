import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { readFile } from 'node:fs/promises';

const script = resolve(import.meta.dirname, '../scripts/capture-storybook.mjs');
const stories = resolve(import.meta.dirname, '../components/chord-explorer.stories.tsx');

void test('STORYBOOK-007: screenshot command waits for stories with play functions', async () => {
  const source = await readFile(script, 'utf8');
  assert.match(source, /play-fn/);
  assert.match(source, /storyRenders/);
  assert.match(source, /'finished', 'errored'/);
});

void test('STORYBOOK-007: browser story assertion errors fail screenshot capture', async () => {
  const source = await readFile(script, 'utf8');
  assert.match(source, /storyErrors/);
  assert.match(source, /Storybook browser errors/);
});

void test('STORYBOOK-009: Storybook play assertions have a separate browser test command', async () => {
  const packageJson = JSON.parse(await readFile(resolve(import.meta.dirname, '../package.json'), 'utf8'));
  const runner = await readFile(resolve(import.meta.dirname, '../scripts/test-storybook.mjs'), 'utf8');
  const workflow = await readFile(resolve(import.meta.dirname, '../../.github/workflows/web-verify.yml'), 'utf8');
  assert.match(packageJson.scripts['test:storybook'], /test-storybook\.mjs/);
  assert.match(runner, /storyRenders/);
  assert.match(runner, /storyErrors/);
  assert.doesNotMatch(runner, /page\.screenshot/);
  assert.match(workflow, /storybook-tests:[\s\S]*?playwright install --with-deps chromium[\s\S]*?npm run test:storybook/);
  assert.match(workflow, /songs-chord-shard-drag-and-drop--mid-drag-move-shard-out-of-group/);
  assert.match(workflow, /songs-chord-shard-drag-and-drop--mid-drag-grouped-shard-onto-single-chord/);
  assert.match(workflow, /songs-chord-shard-drag-and-drop--mid-drag-grouped-shard-dropped-before-group-preview/);
  assert.match(workflow, /deploy-production:[\s\S]*?needs:\s*\[verify, storybook-tests\]/);
});

void test('STORYBOOK-010: browser launch failure still stops Storybook', async () => {
  const runner = await readFile(resolve(import.meta.dirname, '../scripts/test-storybook.mjs'), 'utf8');
  assert.match(runner, /let browser;\s*try \{\s*browser = await chromium\.launch/);
  assert.match(runner, /finally \{[\s\S]*?await browser\?\.close\(\);[\s\S]*?await service\.stop\(\);/);
});

void test('STORYBOOK-008: drag stories clear persisted browser state', async () => {
  const source = await readFile(stories, 'utf8');
  assert.match(source, /window\.localStorage\.clear\(\)/);
  assert.match(source, /window\.sessionStorage\.clear\(\)/);
});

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
