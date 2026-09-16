import test from 'node:test';
import assert from 'node:assert/strict';
import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

void test('STORYBOOK-001: Storybook pilot is configured with component stories', async () => {
  const packageJson = JSON.parse(
    await readFile(resolve(root, 'package.json'), 'utf8'),
  );
  assert.equal(typeof packageJson.scripts.storybook, 'string');
  assert.equal(typeof packageJson.scripts['test:storybook'], 'string');
  await access(resolve(root, '.storybook/main.ts'));
  await access(resolve(root, 'components/ui/button.stories.tsx'));
  await access(resolve(root, 'components/piano-keyboard.stories.tsx'));
  await access(resolve(root, 'components/song-display-modes.stories.tsx'));
});

void test('STORYBOOK-004: pilot stories include interaction and accessibility coverage', async () => {
  const storyPaths = [
    resolve(root, 'components/ui/button.stories.tsx'),
    resolve(root, 'components/piano-keyboard.stories.tsx'),
    resolve(root, 'components/song-display-modes.stories.tsx'),
  ];
  const stories = await Promise.all(
    storyPaths.map((path) => readFile(path, 'utf8')),
  );
  for (const story of stories) {
    assert.match(story, /play:/);
    assert.match(story, /a11y/);
  }
});
