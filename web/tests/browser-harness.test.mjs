import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';
import {
  availablePort,
  createHarnessDevServerEnv,
  managedService,
} from '../scripts/browser-harness.mjs';

void test('harness dev servers disable Vinext dev locking without dropping caller environment', () => {
  assert.deepEqual(
    createHarnessDevServerEnv({
      BREEZYPIANO_HARNESS_ID: 'run-1',
      VINEXT_NO_DEV_LOCK: '0',
    }),
    {
      BREEZYPIANO_HARNESS_ID: 'run-1',
      VINEXT_NO_DEV_LOCK: '1',
    },
  );
});

void test('harness dev servers isolate Wrangler state per verification stage', () => {
  const env = createHarnessDevServerEnv({
    BREEZYPIANO_STATE_DIR: '/tmp/breezypiano-stage',
  });
  assert.equal(env.WRANGLER_LOG_PATH, '/tmp/breezypiano-stage/wrangler-logs');
  assert.equal(
    env.MINIFLARE_REGISTRY_PATH,
    '/tmp/breezypiano-stage/miniflare-registry',
  );
});

void test('harness dev servers disable Cloudflare inspector allocation', async () => {
  const config = await readFile(
    new URL('../vite.config.ts', import.meta.url),
    'utf8',
  );
  assert.match(config, /inspectorPort:\s*false/);
  assert.match(config, /persistState:\s*\{\s*path:/);
});

void test('LOG-022: Vercel server bundles generate, upload, and use source maps', async () => {
  const config = await readFile(new URL('../vite.config.ts', import.meta.url), 'utf8');
  assert.match(config, /nitro\(\{\s*sourcemap:\s*true,[\s\S]*?vercel:/);
  assert.match(config, /assets:\s*\[[\s\S]*?\.\/\.vercel\/output\/functions\/\*\*\/\*\.mjs[\s\S]*?\.\/\.vercel\/output\/functions\/\*\*\/\*\.mjs\.map/);
  assert.match(config, /\.\/node_modules\/\.nitro\/vite\/services\/rsc\/\*\*\/\*\.js\.map/);
  assert.match(config, /\.\/node_modules\/\.nitro\/vite\/services\/ssr\/\*\*\/\*\.js\.map/);
  assert.match(config, /experimental:\s*\{\s*sourcemapMinify:\s*false\s*\}/);
  assert.match(config, /build:\s*\{\s*sourcemap:\s*'hidden'\s*\}[\s\S]*?environments:\s*\{\s*rsc:\s*\{\s*build:\s*\{\s*sourcemap:\s*true/);
});

void test('LOG-021: Vercel deployment environment is injected into browser Sentry config', async () => {
  const config = await readFile(new URL('../vite.config.ts', import.meta.url), 'utf8');
  assert.match(config, /const clientSentryEnvironment =[\s\S]*process\.env\.VERCEL_ENV/);
  assert.match(config, /'process\.env\.NEXT_PUBLIC_SENTRY_ENVIRONMENT': JSON\.stringify\(clientSentryEnvironment\)/);
  assert.match(config, /define: clientDefines/);
});

void test('managed service owns its listener and closes it after use', async () => {
  const directory = await mkdtemp(resolve(tmpdir(), 'breezypiano-harness-'));
  const port = await availablePort();
  const url = 'http://127.0.0.1:' + port;
  let service;
  try {
    service = await managedService(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        'import { createServer } from "node:http"; createServer((q,s) => { s.setHeader("X-BreezyPiano-Run","owned"); s.end("ok"); }).listen(' +
          port +
          ', "127.0.0.1");',
      ],
      {
        url,
        expectedHeader: 'owned',
        logPath: resolve(directory, 'server.log'),
      },
    );
    assert.equal(await (await fetch(url)).text(), 'ok');
    await service.stop();
    service = null;
    await assert.rejects(fetch(url, { signal: AbortSignal.timeout(1000) }));
  } finally {
    await service?.stop();
    await rm(directory, { recursive: true, force: true });
  }
});

void test('an existing server cannot satisfy readiness for a failed child', async () => {
  const directory = await mkdtemp(resolve(tmpdir(), 'breezypiano-collision-'));
  const port = await availablePort();
  const url = 'http://127.0.0.1:' + port;
  let existing;
  try {
    existing = await managedService(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        'import { createServer } from "node:http"; createServer((q,s) => s.end("old checkout")).listen(' +
          port +
          ', "127.0.0.1");',
      ],
      { url, logPath: resolve(directory, 'existing.log') },
    );
    await assert.rejects(
      managedService(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          'import { createServer } from "node:http"; createServer().listen(' +
            port +
            ', "127.0.0.1");',
        ],
        {
          url,
          expectedHeader: 'new-checkout',
          logPath: resolve(directory, 'collision.log'),
        },
      ),
      /exited/,
    );
    assert.equal(
      await (await fetch(url)).text(),
      'old checkout',
      'cleanup must not kill a server owned by someone else',
    );
  } finally {
    await existing?.stop();
    await rm(directory, { recursive: true, force: true });
  }
});
