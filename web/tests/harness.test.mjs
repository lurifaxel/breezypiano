import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';

const webRoot = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, webRoot), 'utf8');

void test('browser scenarios do not depend on a developer checkout', async () => {
  for (const filename of await readdir(new URL('scripts/', webRoot))) {
    if (!/^(test-.*|capture-.*)\.mjs$/.test(filename)) continue;
    const source = await read('scripts/' + filename);
    assert.doesNotMatch(source, /\/Users\/[^/'"]+\//, filename);
  }
});

void test('completion runs browser scenarios once and exposes the documented proof command', async () => {
  const { scripts } = JSON.parse(await read('package.json'));
  assert.ok(scripts.proof, 'npm run proof must exist');
  assert.equal(scripts['verify:all'], 'npm run verify', 'one completion contract');
  assert.match(scripts.verify, /verify\.mjs/);
  assert.match(scripts['eval:ai-inline-keyboard-live'], /eval-ai-inline-keyboard-live\.mjs/);
});

void test('AI-EVAL-001: all opt-in live AI eval commands are direct-provider and browser-free', async () => {
  const { scripts } = JSON.parse(await read('package.json'));
  const commands = Object.keys(scripts).filter((name) => name.startsWith('eval:ai-')).sort();
  assert.deepEqual(commands, ['eval:ai-inline-keyboard-live', 'eval:ai-memory-live', 'eval:ai-song-source-live']);
  for (const command of commands) {
    const script = scripts[command].match(/scripts\/([^\s"]+\.mjs)/)?.[1];
    assert.ok(script, `${command} points to a script`);
    const source = await read('scripts/' + script);
    assert.match(source, /requestLiveAiResponse/, command);
    assert.doesNotMatch(source, /browser-harness|playwright|startBrowser|captureResponsive|\bpage\.|document\.|window\./i, command);
  }
  assert.match(await read('scripts/ai-live-eval.mjs'), /createOpenAiStream/);
});

void test('DEV-PORT-001: local dev starts from the standard port without disabling fallback allocation', async () => {
  const { scripts } = JSON.parse(await read('package.json'));
  assert.match(scripts.dev, /--port .*3000/, 'npm run dev should try port 3000 first');
  assert.doesNotMatch(scripts.dev, /--port 0(?:\s|$)/, 'npm run dev should not request an ephemeral port by default');
});

void test('registered product specs contain acceptance statements and verification guidance', async () => {
  for (const view of ['chord-explorer', 'pinned', 'songs', 'songs-create', 'settings']) {
    const spec = await read('app/views/' + view + '/SPEC.md');
    assert.match(spec, /^- .+/m, view + ' has no acceptance criteria');
    assert.match(spec, /^## Verification/m, view + ' has no verification guidance');
  }
});

void test('all browser entry points use the shared managed harness', async () => {
  for (const filename of await readdir(new URL('scripts/', webRoot))) {
    if (!/^(test-(?:e2e-|song-)|capture-).*\.mjs$/.test(filename)) continue;
    const source = await read('scripts/' + filename);
    assert.match(source, /browser-harness\.mjs/, filename);
    assert.doesNotMatch(source, /async function urlAvailable/, filename + ' must not reuse an arbitrary server');
  }
});
