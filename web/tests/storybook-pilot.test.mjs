import test from 'node:test';
import assert from 'node:assert/strict';
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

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

void test('STORYBOOK-002: Storybook exposes its MCP server and component manifest', async () => {
  const [packageJson, config] = await Promise.all([
    readFile(resolve(root, 'package.json'), 'utf8').then(JSON.parse),
    readFile(resolve(root, '.storybook/main.ts'), 'utf8'),
  ]);
  assert.equal(
    typeof packageJson.devDependencies['@storybook/addon-mcp'],
    'string',
  );
  assert.match(config, /@storybook\/addon-mcp/);
  assert.match(config, /componentsManifest:\s*true/);
});

void test('STORYBOOK-006: each checkout gets a fresh Storybook port and matching local MCP URL', async () => {
  const [environment, gitignore, packageJson] = await Promise.all([
    readFile(resolve(root, '../.codex/environments/environment.toml'), 'utf8'),
    readFile(resolve(root, '../.gitignore'), 'utf8'),
    readFile(resolve(root, 'package.json'), 'utf8').then(JSON.parse),
  ]);
  assert.match(environment, /setup-storybook-mcp\.mjs/);
  assert.match(environment, /name = "Run Storybook"[\s\S]*STORYBOOK_PORT/);
  assert.match(environment, /Run Storybook[\s\S]*nvm use/);
  assert.match(gitignore, /^\/.codex\/config\.toml$/m);
  assert.match(packageJson.scripts.storybook, /\$\{STORYBOOK_PORT:-6006\}/);
  assert.match(packageJson.scripts.storybook, /--exact-port/);

  const checkout = await mkdtemp(join(tmpdir(), 'storybook-mcp-'));
  try {
    await mkdir(resolve(checkout, 'web'), { recursive: true });
    await mkdir(resolve(checkout, '.codex'), { recursive: true });
    await writeFile(
      resolve(checkout, 'web/.env'),
      'EXISTING=value\nSTORYBOOK_PORT=6006\n',
    );
    await writeFile(
      resolve(checkout, '.codex/config.toml'),
      '[mcp_servers.storybook]\nurl = "http://localhost:6006/mcp"\n\n[other]\nvalue = "preserved"\n',
    );

    const runSetup = () =>
      new Promise((accept, reject) => {
        const child = spawn(
          process.execPath,
          [resolve(root, '../scripts/setup-storybook-mcp.mjs')],
          {
            cwd: checkout,
            env: { ...process.env, CODEX_WORKTREE_PATH: checkout },
          },
        );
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

    const first = await runSetup();
    assert.equal(first.code, 0, first.output);
    const firstEnv = await readFile(resolve(checkout, 'web/.env'), 'utf8');
    const firstPort = Number(firstEnv.match(/^STORYBOOK_PORT=(\d+)$/m)?.[1]);
    assert.ok(
      firstPort >= 49152 && firstPort <= 65535,
      'STORYBOOK-006: port is dynamically allocated',
    );
    assert.match(
      firstEnv,
      /^EXISTING=value$/m,
      'STORYBOOK-006: existing env values are preserved',
    );

    const second = await runSetup();
    assert.equal(second.code, 0, second.output);
    const secondEnv = await readFile(resolve(checkout, 'web/.env'), 'utf8');
    const secondPort = Number(secondEnv.match(/^STORYBOOK_PORT=(\d+)$/m)?.[1]);
    assert.ok(
      secondPort >= 49152 && secondPort <= 65535,
      'STORYBOOK-006: a fresh port is selected',
    );
    assert.notEqual(
      secondPort,
      firstPort,
      'STORYBOOK-006: setup rotates the port',
    );

    const config = await readFile(
      resolve(checkout, '.codex/config.toml'),
      'utf8',
    );
    assert.match(
      config,
      new RegExp(`url = "http://localhost:${secondPort}/mcp"`),
    );
    assert.match(
      config,
      /value = "preserved"/,
      'STORYBOOK-006: other Codex settings are preserved',
    );
  } finally {
    await rm(checkout, { recursive: true, force: true });
  }
});

void test('SONG-SPOTIFY-017: Spotify stories cover plan access and playback failures', async () => {
  const stories = await readFile(
    resolve(root, 'components/spotify-connection.stories.tsx'),
    'utf8',
  );
  for (const story of [
    'Disconnected',
    'BreezyPlanRestricted',
    'NoAvailableDevice',
    'DeviceUnavailable',
    'RateLimited',
    'PlaybackUnavailable',
  ]) {
    assert.match(
      stories,
      new RegExp(`export const ${story}\\b`),
      `SONG-SPOTIFY-017: missing ${story} story`,
    );
  }
  for (const duplicate of [
    'NotConnected',
    'ReconnectRequired',
    'UnconfiguredPlayback',
  ]) {
    assert.doesNotMatch(
      stories,
      new RegExp(`export const ${duplicate}\\b`),
      `SONG-SPOTIFY-020: remove duplicate ${duplicate} story`,
    );
  }
  assert.match(
    stories,
    /Spotify playback requires a paid Breezy Piano plan/,
    'SONG-SPOTIFY-017: plan restriction message is shown',
  );
  assert.match(stories, /export const SpotifyPremiumRequired\b/);
});

void test('SONG-SPOTIFY-018: Spotify playback states render in the Songs app frame', async () => {
  const stories = await readFile(
    resolve(root, 'components/spotify-connection.stories.tsx'),
    'utf8',
  );
  assert.match(stories, /function SpotifySongView/);
  assert.match(stories, /render:\s*\(args\)\s*=>\s*<SpotifyPlaybackStory/);
  assert.match(stories, /<SidebarBrand collapsed=\{false\}/);
  assert.match(stories, /<CardHeader/);
  assert.match(stories, /<CardContent/);
  assert.match(stories, /<SongPlaybackSettings/);
});

void test('SONG-NOTES-STORY-001: sheet music stories cover empty, notation, guidance, and repeats', async () => {
  const stories = await readFile(
    resolve(root, 'components/song-note-timeline.stories.tsx'),
    'utf8',
  );
  assert.match(stories, /export const EmptySection:[\s\S]*?noteEvents: \[\]/);
  assert.match(stories, /args: \{ song, section: song\.sections\[0\] \}/);
  assert.match(stories, /export const ClassicalScore: Story = \{[\s\S]*?play:/);
  assert.match(stories, /export const GuidedPlayback:[\s\S]*?guided: true, playedNotes: \[72, 48\]/);
  assert.match(stories, /export const RepeatPassage:[\s\S]*?times: 4/);
  assert.match(stories, /export const SimultaneousChord:/);
  assert.match(stories, /const simultaneousChordSection = \{[\s\S]*?pitch: 67,[\s\S]*?start: 0/);
  assert.match(stories, /SongsViewFrame/);
  assert.match(stories, /max-w-4xl/);
  assert.match(stories, /Songs sidebar/);
  assert.match(stories, /Bottom piano keyboard/);
  assert.match(stories, /<h1 className="font-heading text-lg font-semibold tracking-tight">Notation sample<\/h1>/);
  assert.match(stories, /<SongPlaybackSettings[\s\S]*waitForNotes[\s\S]*onToggleWaitForNotes[\s\S]*visualModes/);
  assert.doesNotMatch(stories, /<CardHeader className="pb-3">[\s\S]*<SongPlaybackSettings/);
  assert.match(stories, /SONG-SPOTIFY-018: The notation story must use the cardless production song shell/);
  assert.match(stories, /SongsViewFrame bpm=\{args\.song\.bpm \?\? 100\} sectionName=\{args\.section\.name/);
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
