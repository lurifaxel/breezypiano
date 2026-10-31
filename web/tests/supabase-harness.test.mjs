import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { networkInterfaces, tmpdir } from 'node:os';
import { resolve } from 'node:path';
import test from 'node:test';

import {
  createSupabaseProjectId,
  allocateWorktreePorts,
  portAvailable,
  createWorktreeConfig,
  mergeLocalEnv,
  mergeLocalEnvText,
  parseSupabaseEnv,
  createSupabaseOutputForwarder,
  redactSupabaseOutput,
  createSupabaseStatusReport,
  supabaseMetadataPath,
  supabaseLocalSeedArgs,
  supabaseStatusArgs,
  syncSupabaseEnvironment,
  stopAndCleanup,
} from '../../scripts/supabase-local.mjs';
import { parseDockerStats, recordDockerStats } from '../scripts/verification-metrics.mjs';

void test('HARNESS-SUPABASE-027: existing database port overrides stale worktree metadata', async () => {
  const worktree = await mkdtemp(resolve(tmpdir(), 'breezypiano-port-test-'));
  const bin = resolve(worktree, 'bin');
  const metadata = supabaseMetadataPath(worktree);
  const originalPath = process.env.PATH;
  const originalRunId = process.env.BREEZYPIANO_SUPABASE_RUN_ID;
  await mkdir(bin);
  await mkdir(resolve(metadata, '..'), { recursive: true });
  await writeFile(metadata, JSON.stringify({ ports: { SHADOW_PORT: 56810, DB_PORT: 56812 } }));
  await writeFile(resolve(bin, 'docker'), '#!/bin/sh\nprintf "56802\\n"\n');
  await writeFile(resolve(bin, 'supabase'), '#!/bin/sh\nexit 0\n');
  await Promise.all(['docker', 'supabase'].map((name) => chmod(resolve(bin, name), 0o755)));
  process.env.PATH = `${bin}:${originalPath}`;
  delete process.env.BREEZYPIANO_SUPABASE_RUN_ID;
  try {
    const ports = await allocateWorktreePorts(worktree);
    assert.equal(ports.DB_PORT, 56802);
    assert.equal(ports.API_PORT, 56801);
  } finally {
    process.env.PATH = originalPath;
    if (originalRunId !== undefined) process.env.BREEZYPIANO_SUPABASE_RUN_ID = originalRunId;
    await rm(worktree, { recursive: true, force: true });
  }
});

void test('HARNESS-SUPABASE-026: port allocation detects listeners on any local interface', async () => {
  const address = Object.values(networkInterfaces()).flat().find((entry) => entry?.family === 'IPv4' && !entry.internal)?.address;
  const server = createServer();
  await new Promise((resolveListen, reject) => {
    server.once('error', reject);
    server.listen(0, address, resolveListen);
  });
  try {
    const { port } = server.address();
    assert.equal(await portAvailable(port), false, 'HARNESS-SUPABASE-026: Docker wildcard bind must see interface-specific listeners');
  } finally {
    await new Promise((resolveClose) => server.close(resolveClose));
  }
});

void test('HARNESS-SUPABASE-020: worktree OAuth environment reaches its generated Supabase instance', async () => {
  const worktree = await mkdtemp(resolve(tmpdir(), 'breezypiano-env-test-'));
  const instance = resolve(worktree, '.supabase/worktrees/generated-instance');
  await mkdir(resolve(worktree, 'web'), { recursive: true });
  await mkdir(instance, { recursive: true });
  try {
    await writeFile(resolve(worktree, 'web/.env'), 'SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=test-client\nSUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_SECRET=test-secret\n');
    await syncSupabaseEnvironment(worktree, instance);
    assert.equal(await readFile(resolve(instance, '.env'), 'utf8'), 'SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID=test-client\nSUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_SECRET=test-secret\n');
    assert.equal((await stat(resolve(instance, '.env'))).mode & 0o777, 0o600);
  } finally {
    await rm(worktree, { recursive: true, force: true });
  }
});

void test('HARNESS-SUPABASE-019: streamed CLI output redacts credentials', () => {
  const output = redactSupabaseOutput('{"PUBLISHABLE_KEY":"publishable","SECRET_KEY":"secret","JWT_SECRET":"jwt","S3_PROTOCOL_ACCESS_KEY_ID":"id","DB_URL":"postgresql://postgres:postgres@localhost:5432/postgres","ANON_KEY":"eyJabc.def.ghi"}\nDB URL: postgresql://postgres:postgres@localhost:5432/postgres\nS3 Access Key: storage-id\nS3 Secret Key: storage-secret\nPublishable key: publishable\nSecret key: secret');
  assert.doesNotMatch(output, /publishable|secret|jwt|"id"|eyJabc|postgres:postgres|storage-id/);
  assert.equal((output.match(/\[redacted\]/g) ?? []).length, 11);
  const stdout = [];
  const stderr = [];
  const forwardStdout = createSupabaseOutputForwarder((line) => stdout.push(line));
  const forwardStderr = createSupabaseOutputForwarder((line) => stderr.push(line));
  forwardStdout.write('Secret ');
  forwardStderr.write('warning\n');
  forwardStdout.write('key: hidden-secret\n');
  forwardStdout.flush();
  forwardStderr.flush();
  assert.doesNotMatch(stdout.join(''), /hidden-secret/);
  assert.equal(stderr.join(''), 'warning\n');
});

void test('HARNESS-SUPABASE-001: project identities are deterministic and isolated by worktree', () => {
  const first = createSupabaseProjectId('/worktrees/alpha');
  const second = createSupabaseProjectId('/worktrees/beta');

  assert.equal(first, createSupabaseProjectId('/worktrees/alpha'));
  assert.notEqual(first, second);
  assert.match(first, /^breezypiano-[a-z0-9-]+$/);
});

void test('HARNESS-SUPABASE-011: verification runs use a distinct project identity', () => {
  const normal = createSupabaseProjectId('/worktrees/alpha');
  process.env.BREEZYPIANO_SUPABASE_RUN_ID = '/tmp/verify-run';
  try {
    assert.notEqual(normal, createSupabaseProjectId('/worktrees/alpha'));
  } finally {
    delete process.env.BREEZYPIANO_SUPABASE_RUN_ID;
  }
});

void test('HARNESS-SUPABASE-011/016: local verification and development share a stable project identity', () => {
  delete process.env.BREEZYPIANO_SUPABASE_RUN_ID;
  const local = createSupabaseProjectId('/worktrees/alpha');
  assert.equal(local, createSupabaseProjectId('/worktrees/alpha'));
  assert.notEqual(local, createSupabaseProjectId('/worktrees/beta'));
});

void test('HARNESS-SUPABASE-001: temporary reservations are released even when stop fails', async () => {
  const calls = [];
  await assert.rejects(stopAndCleanup(
    async () => { calls.push('stop'); throw new Error('stop failed'); },
    async () => calls.push('release'),
    async () => calls.push('remove'),
  ), /stop failed/);
  assert.deepEqual(calls, ['stop', 'release', 'remove']);
});

void test('HARNESS-SUPABASE-002: local environment parsing preserves unrelated settings', () => {
  const existing = parseSupabaseEnv('OPENAI_MODEL="gpt-test"\nNEXT_PUBLIC_SENTRY_DSN="https://sentry.test"');
  const result = mergeLocalEnv(existing, { NEXT_PUBLIC_SUPABASE_URL: 'http://supabase.test' });
  assert.equal(result.OPENAI_MODEL, 'gpt-test');
  assert.equal(result.NEXT_PUBLIC_SENTRY_DSN, 'https://sentry.test');
  assert.equal(result.NEXT_PUBLIC_SUPABASE_URL, 'http://supabase.test');
});

void test('HARNESS-SUPABASE-002: local environment rewriting preserves raw unrelated lines', () => {
  const result = mergeLocalEnvText('OPENAI_API_KEY="sk-test#fragment"\n# keep this\n', {
    NEXT_PUBLIC_SUPABASE_URL: 'http://supabase.test',
  });
  assert.match(result, /^OPENAI_API_KEY="sk-test#fragment"$/m);
  assert.match(result, /^# keep this$/m);
  assert.match(result, /^NEXT_PUBLIC_SUPABASE_URL=http:\/\/supabase\.test$/m);
});

void test('HARNESS-SUPABASE-001: generated config changes only the project identity', () => {
  const source = '# comment\nproject_id = "breezypiano-local"\n[db]\nport = 54322\n';

  assert.equal(
    createWorktreeConfig(source, 'breezypiano-alpha-123'),
    '# comment\nproject_id = "breezypiano-alpha-123"\n[db]\nport = 54322\n',
  );
});

void test('AUTH-LOCAL-001: local Auth permits redirects on configurable localhost ports', async () => {
  const config = await readFile(new URL('../../supabase/config.toml', import.meta.url), 'utf8');
  assert.match(config, /http:\/\/127\.0\.0\.1:\*\/\*\*/);
  assert.match(config, /http:\/\/localhost:\*\/\*\*/);
});

void test('HARNESS-SUPABASE-002/005: status output maps safe and server-only environment names', () => {
  const result = parseSupabaseEnv([
    'API_URL="http://127.0.0.1:54321"',
    'ANON_KEY="publishable"',
    'SERVICE_ROLE_KEY="server-only"',
  ].join('\n'));

  assert.deepEqual(result, {
    NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'publishable',
    SUPABASE_SERVICE_ROLE_KEY: 'server-only',
  });
});

void test('HARNESS-SUPABASE-006: status requests the explicit environment contract', () => {
  assert.deepEqual(supabaseStatusArgs('/tmp/breezy-instance'), [
    '--workdir', '/tmp/breezy-instance',
    'status', '-o', 'env',
    '--override-name', 'api.url=NEXT_PUBLIC_SUPABASE_URL',
    '--override-name', 'api.anon_key=NEXT_PUBLIC_SUPABASE_ANON_KEY',
    '--override-name', 'auth.service_role_key=SUPABASE_SERVICE_ROLE_KEY',
  ]);
});

void test('HARNESS-SUPABASE-014: the worktree records one instance for local commands', () => {
  assert.match(supabaseMetadataPath('/worktrees/alpha'), /\/\.supabase\/worktrees\/breezypiano-worktree-[a-z0-9]+\/instance\.json$/);
});

void test('HARNESS-SUPABASE-015/023: status reports health and OAuth callback without exposing keys', () => {
  const report = createSupabaseStatusReport({
    projectId: 'breezypiano-worktree-alpha',
    instance: '/worktrees/alpha/.supabase/worktrees/breezy',
    ports: { API_PORT: 55001, DB_PORT: 55002 },
    running: true,
    configured: true,
  });
  assert.deepEqual(report, {
    projectId: 'breezypiano-worktree-alpha',
    instance: '/worktrees/alpha/.supabase/worktrees/breezy',
    ports: { API_PORT: 55001, DB_PORT: 55002 },
    googleOAuthCallbackUrl: 'http://127.0.0.1:55001/auth/v1/callback',
    running: true,
    health: 'healthy',
    configured: true,
  });
  assert.doesNotMatch(JSON.stringify(report), /ANON_KEY|SERVICE_ROLE|eyJ/);
});

void test('HARNESS-SUPABASE-024: worktree setup prints the development Google OAuth Console URL', async () => {
  const setup = await readFile(new URL('../../.codex/environments/environment.toml', import.meta.url), 'utf8');
  assert.match(setup, /https:\/\/console\.cloud\.google\.com\/auth\/clients\/387362274518-c9ebc56qkiim2p449893p578etq3jnb8\.apps\.googleusercontent\.com\?project=breezy-piano-test/);
});

void test('HARNESS-SUPABASE-025: worktree setup grants the local development account Pianista', async () => {
  const [setup, seed] = await Promise.all([
    readFile(new URL('../../.codex/environments/environment.toml', import.meta.url), 'utf8'),
    readFile(new URL('../../supabase/local-dev-entitlement.sql', import.meta.url), 'utf8'),
  ]);
  assert.match(setup, /npm run supabase:seed-local-account/);
  assert.match(seed, /axel\.norell@gmail\.com/);
  assert.match(seed, /after insert on auth\.users/i);
  assert.deepEqual(supabaseLocalSeedArgs('/worktrees/alpha/.supabase/instance', '/repo/supabase/local-dev-entitlement.sql'), [
    '--workdir', '/worktrees/alpha/.supabase/instance', 'db', 'query', '--local', '--file', '/repo/supabase/local-dev-entitlement.sql',
  ]);
});

void test('HARNESS-SUPABASE-022: Docker API samples track peak stack memory and CPU', () => {
  const metrics = { sampleCount: 0, containerNames: [], peakContainerCount: 0, peakMemoryMiB: 0, peakCpuPercent: 0 };
  const sample = (container, usage, cpu, system, cpus = 5) => parseDockerStats(container, {
    memory_stats: { usage, stats: { inactive_file: 0 } },
    cpu_stats: { cpu_usage: { total_usage: cpu }, system_cpu_usage: system, online_cpus: cpus },
    precpu_stats: { cpu_usage: { total_usage: 0 }, system_cpu_usage: 0 },
  });
  const samples = [sample('supabase_db', 1024 * 1048576, 200, 1000), sample('supabase_rest', 512 * 1048576, 75, 1000)];
  assert.deepEqual(samples, [
    { container: 'supabase_db', memoryMiB: 1024, cpuPercent: 100 },
    { container: 'supabase_rest', memoryMiB: 512, cpuPercent: 37.5 },
  ]);
  recordDockerStats(metrics, samples);
  recordDockerStats(metrics, [sample('supabase_db', 900 * 1048576, 40, 1000)]);
  assert.equal(metrics.sampleCount, 2);
  assert.equal(metrics.peakContainerCount, 2);
  assert.equal(metrics.peakMemoryMiB, 1536);
  assert.equal(metrics.peakCpuPercent, 137.5);
});
