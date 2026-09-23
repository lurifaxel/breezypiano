import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { availablePort, createHarnessDevServerEnv, managedService } from '../scripts/browser-harness.mjs';
import { SMOKE_SCENARIOS, defaultConcurrency, runWithConcurrency, selectScenarioCommands } from '../scripts/run-e2e.mjs';

void test('E2E runner limits concurrent scenarios', async () => {
  let active = 0;
  let maximum = 0;
  const results = await runWithConcurrency(['a', 'b', 'c', 'd'], 2, async (item) => {
    active += 1;
    maximum = Math.max(maximum, active);
    await new Promise((accept) => setTimeout(accept, 5));
    active -= 1;
    return item;
  });
  assert.deepEqual(results, ['a', 'b', 'c', 'd']);
  assert.equal(maximum, 2);
});

void test('E2E runner selects only requested scenarios', () => {
  const commands = [
    'test:e2e:views',
    'test:e2e:landing',
    'test:e2e:sidebar',
  ];
  assert.deepEqual(selectScenarioCommands(commands, ['views']), ['test:e2e:views']);
  assert.deepEqual(selectScenarioCommands(commands, ['views', 'sidebar']), [
    'test:e2e:views',
    'test:e2e:sidebar',
  ]);
  assert.throws(() => selectScenarioCommands(commands, ['missing']), /Unknown E2E scenario: missing/);
});

void test('VERIFICATION-001: smoke verification selects the critical browser journeys', () => {
  assert.deepEqual(SMOKE_SCENARIOS, ['landing', 'views']);
  assert.deepEqual(selectScenarioCommands([
    'test:e2e:landing',
    'test:e2e:views',
    'test:e2e:ai-coach',
  ], SMOKE_SCENARIOS.map((name) => name)), [
    'test:e2e:landing',
    'test:e2e:views',
  ]);
});

void test('VERIFICATION-004: redundant browser journeys stay consolidated', async () => {
  const { scripts } = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  for (const scenario of ['app-route', 'account', 'ai-visual-order', 'song-transpose']) {
    assert.equal(scripts[`test:e2e:${scenario}`], undefined, `${scenario} should not add a separate browser boot`);
  }
  assert.deepEqual(SMOKE_SCENARIOS, ['landing', 'views']);
});

void test('VERIFICATION-002: smoke verification defaults to reliable serial execution', () => {
  const configured = process.env.BREEZYPIANO_E2E_CONCURRENCY;
  delete process.env.BREEZYPIANO_E2E_CONCURRENCY;
  try {
    assert.equal(defaultConcurrency(true), 1);
    assert.equal(defaultConcurrency(false), 4);
  } finally {
    if (configured === undefined) delete process.env.BREEZYPIANO_E2E_CONCURRENCY;
    else process.env.BREEZYPIANO_E2E_CONCURRENCY = configured;
  }
  assert.equal(defaultConcurrency(true, '2'), 2);
});

void test('harness dev servers disable Vinext dev locking without dropping caller environment', () => {
  assert.deepEqual(createHarnessDevServerEnv({ BREEZYPIANO_HARNESS_ID: 'run-1', VINEXT_NO_DEV_LOCK: '0' }), {
    BREEZYPIANO_HARNESS_ID: 'run-1',
    VINEXT_NO_DEV_LOCK: '1',
  });
});

void test('harness dev servers isolate Wrangler state per verification stage', () => {
  const env = createHarnessDevServerEnv({ BREEZYPIANO_STATE_DIR: '/tmp/breezypiano-stage' });
  assert.equal(env.WRANGLER_LOG_PATH, '/tmp/breezypiano-stage/wrangler-logs');
  assert.equal(env.MINIFLARE_REGISTRY_PATH, '/tmp/breezypiano-stage/miniflare-registry');
});

void test('routine E2E proof capture is opt-in', async () => {
  const source = await readFile(new URL('../scripts/browser-harness.mjs', import.meta.url), 'utf8');
  assert.match(source, /BREEZYPIANO_E2E_PROOF/);
});

void test('harness dev servers disable Cloudflare inspector allocation', async () => {
  const config = await readFile(new URL('../vite.config.ts', import.meta.url), 'utf8');
  assert.match(config, /inspectorPort:\s*false/);
  assert.match(config, /persistState:\s*\{\s*path:/);
});

void test('managed service owns its listener and closes it after use', async () => {
  const directory = await mkdtemp(resolve(tmpdir(), 'breezypiano-harness-'));
  const port = await availablePort();
  const url = 'http://127.0.0.1:' + port;
  let service;
  try {
    service = await managedService(process.execPath, ['--input-type=module', '-e',
      'import { createServer } from "node:http"; createServer((q,s) => { s.setHeader("X-BreezyPiano-Run","owned"); s.end("ok"); }).listen(' + port + ', "127.0.0.1");',
    ], { url, expectedHeader: 'owned', logPath: resolve(directory, 'server.log') });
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
    existing = await managedService(process.execPath, ['--input-type=module', '-e',
      'import { createServer } from "node:http"; createServer((q,s) => s.end("old checkout")).listen(' + port + ', "127.0.0.1");',
    ], { url, logPath: resolve(directory, 'existing.log') });
    await assert.rejects(managedService(process.execPath, ['--input-type=module', '-e',
      'import { createServer } from "node:http"; createServer().listen(' + port + ', "127.0.0.1");',
    ], { url, expectedHeader: 'new-checkout', logPath: resolve(directory, 'collision.log') }), /exited/);
    assert.equal(await (await fetch(url)).text(), 'old checkout', 'cleanup must not kill a server owned by someone else');
  } finally {
    await existing?.stop();
    await rm(directory, { recursive: true, force: true });
  }
});
