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
  assert.equal(typeof packageJson.scripts['test:components'], 'string');
  await access(resolve(root, '.storybook/main.ts'));
  await access(resolve(root, 'components/ui/button.stories.tsx'));
  await access(resolve(root, 'components/piano-keyboard.stories.tsx'));
});

void test('SONG-SPOTIFY-017: Spotify stories cover plan access and playback failures', async () => {
  const stories = await readFile(
    resolve(root, 'components/spotify-connection.stories.tsx'),
    'utf8',
  );
  for (const story of [
    'NotConnected',
    'PlanRestricted',
    'NoAvailableDevice',
    'ReconnectRequired',
    'PremiumRequired',
    'DeviceUnavailable',
    'RateLimited',
    'PlaybackUnavailable',
  ]) {
    assert.match(stories, new RegExp(`export const ${story}\\b`), `SONG-SPOTIFY-017: missing ${story} story`);
  }
  assert.match(stories, /Spotify playback is available for paid accounts\./, 'SONG-SPOTIFY-017: plan restriction message is shown');
});

void test('TEST-ARCH-002: component interactions run in jsdom instead of Storybook browser play tests', async () => {
  const tests = await readFile(
    resolve(root, 'tests/components.test.tsx'),
    'utf8',
  );
  assert.match(tests, /COMPONENT-001/);
  assert.match(tests, /COMPONENT-002/);
  assert.match(tests, /fireEvent\.click/);
});
