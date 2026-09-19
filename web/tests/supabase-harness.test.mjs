import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createSupabaseProjectId,
  createWorktreeConfig,
  mergeLocalEnv,
  mergeLocalEnvText,
  parseSupabaseEnv,
  createSupabaseStatusReport,
  supabaseMetadataPath,
  supabaseStatusArgs,
} from '../../scripts/supabase-local.mjs';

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

void test('HARNESS-SUPABASE-015: status reports health without exposing keys', () => {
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
    running: true,
    health: 'healthy',
    configured: true,
  });
  assert.doesNotMatch(JSON.stringify(report), /ANON_KEY|SERVICE_ROLE|eyJ/);
});
