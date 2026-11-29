import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { renderVerificationSummary } from '../scripts/verification-summary.mjs';

const webRoot = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, webRoot), 'utf8');

void test('TEST-ARCH-001: routine verification uses fast logic and jsdom tests', async () => {
  const { scripts } = JSON.parse(await read('package.json'));
  assert.equal(scripts['test:e2e'], undefined);
  assert.equal(
    Object.keys(scripts).some((name) => name.startsWith('test:e2e:')),
    false,
  );
  assert.match(scripts['test:unit'], /test:logic.*test:components/);
  assert.match(scripts['test:components'], /vitest run/);
  assert.match(scripts['test:voice-browser'], /test-voice-browser\.mjs/);
  assert.equal(
    scripts['verify:all'],
    'npm run verify',
    'one completion contract',
  );
  assert.match(scripts.verify, /verify\.mjs/);
  assert.doesNotMatch(scripts.verify, /playwright|screenshot|eval:ai/);
  assert.match(
    scripts['eval:ai-inline-keyboard-live'],
    /eval-ai-inline-keyboard-live\.mjs/,
  );
});

void test('HARNESS-SUPABASE-017: interrupted CI verification still cleans up temporary stacks', async () => {
  const verify = await read('scripts/verify.mjs');
  const integration = await read('scripts/test-db-integration.mjs');
  assert.ok(/process\.on\('SIGINT'/.test(verify), 'SIGINT handler is installed');
  assert.ok(/process\.on\('SIGTERM'/.test(verify), 'SIGTERM handler is installed');
  assert.ok(/finally \{[\s\S]*?runStage\('supabase:stop'\)/.test(verify), 'CI verification stops its temporary stack');
  assert.match(integration, /timeout: 180_000/, 'database test subprocesses have a bounded runtime');
  assert.match(verify, /activeChildren = new Set/);
  assert.match(verify, /for \(const \{ child, command \} of activeChildren\)/);
  assert.match(verify, /function noteInterruption\(\)/);
  assert.match(verify, /report\.error = \[report\.error, message\]/);
  assert.match(verify, /process\.exitCode = interruptedBy === 'SIGINT' \? 130 : 143/);
  assert.match(verify, /report\.files = await artifacts\(runDir\);[\s\S]*?noteInterruption\(\);/);
  assert.match(verify, /interruptedBeforeReportWrite[\s\S]*?await writeFile\(reportPath, JSON\.stringify\(report/);
});

void test('AI-EVAL-001: inline keyboard live eval is direct-provider and browser-free', async () => {
  const source = await read('scripts/eval-ai-inline-keyboard-live.mjs');
  assert.match(source, /requestLiveAiResponse/);
  assert.match(source, /json_schema/);
  assert.match(source, /judgeSequence/);
  assert.doesNotMatch(
    source,
    /browser-harness|playwright|startBrowser|captureResponsive|\bpage\.|document\.|window\./i,
  );
});

void test('AI-EVAL-008: song-sequence live eval asserts tool choice and exact notes', async () => {
  const source = await read('scripts/eval-ai-song-sequence-live.mjs');
  assert.match(source, /requestLiveAiResponse/);
  assert.match(source, /add_sequence/);
  assert.match(source, /\[69, 70, 71, 72\]/);
  assert.match(source, /split the flourish into separate chord entries/i);
  assert.doesNotMatch(source, /playwright|document\.|window\./i);
});

void test('AI-EVAL-001: all opt-in live AI eval commands are direct-provider and browser-free', async () => {
  const { scripts } = JSON.parse(await read('package.json'));
  const commands = Object.keys(scripts).filter((name) => name.startsWith('eval:ai-')).sort();
  assert.deepEqual(commands, ['eval:ai-compact-song-live', 'eval:ai-inline-keyboard-live', 'eval:ai-memory-live', 'eval:ai-song-sequence-live', 'eval:ai-song-source-live', 'eval:ai-voice-routing-live']);
  for (const command of commands) {
    const script = scripts[command].match(/scripts\/([^\s"]+\.mjs)/)?.[1];
    assert.ok(script, `${command} points to a script`);
    const source = await read('scripts/' + script);
    if (command === 'eval:ai-voice-routing-live') {
      assert.match(source, /requestJev/);
      assert.match(source, /requestOpenAi/);
      assert.match(source, /estimatedCostUsd/);
      assert.match(source, /jevConfidence/);
    } else assert.match(source, /requestLiveAiResponse/, command);
    assert.doesNotMatch(source, /browser-harness|playwright|startBrowser|captureResponsive|\bpage\.|document\.|window\./i, command);
  }
  assert.match(await read('scripts/ai-live-eval.mjs'), /createOpenAiStream/);
  assert.equal(scripts['verify:all'], 'npm run verify', 'one completion contract');
  assert.match(scripts.verify, /verify\.mjs/);
  assert.doesNotMatch(scripts.verify, /playwright|screenshot|eval:ai/);
  assert.equal(scripts['supabase:check'], 'node ../scripts/supabase-local.mjs check');
  assert.equal(scripts['supabase:migrate'], 'node ../scripts/supabase-local.mjs migrate');
  assert.equal(scripts['supabase:status'], 'node ../scripts/supabase-local.mjs status');
  assert.equal(scripts['supabase:stop'], 'node ../scripts/supabase-local.mjs stop');
  assert.equal(scripts['test:integration:supabase'], 'node scripts/test-supabase.mjs');
  const verify = await read('scripts/verify.mjs');
  assert.match(verify, /supabase:start.*supabase:migrate.*supabase:check.*test:integration:supabase/s);
  assert.match(verify, /process\.env\.CI/);
  assert.match(verify, /migrationReset/);
  assert.match(verify, /migrationUp/);
  assert.match(verify, /migrationRevision/);
  assert.match(verify, /fixtureId/);
  assert.match(verify, /testMode/);
});

void test('DEV-PORT-001: local dev starts from the standard port without disabling fallback allocation', async () => {
  const { scripts } = JSON.parse(await read('package.json'));
  assert.match(
    scripts.dev,
    /--port .*3000/,
    'npm run dev should try port 3000 first',
  );
  assert.doesNotMatch(
    scripts.dev,
    /--port 0(?:\s|$)/,
    'npm run dev should not request an ephemeral port by default',
  );
});

void test('HARNESS-SUPABASE-002/006: GitHub Actions provisions Supabase before verification', async () => {
  const workflow = await read('../.github/workflows/web-verify.yml');
  const verify = workflow.slice(workflow.indexOf('jobs:\n  verify:'), workflow.indexOf('  deploy-production:'));
  assert.match(workflow, /supabase\/setup-cli@/);
  assert.match(workflow, /version:\s*2\.117\.0/);
  assert.match(verify, /permissions:[\s\S]*?packages:\s*read/);
  assert.match(verify, /docker login ghcr\.io[\s\S]*?GH_TOKEN:\s*\$\{\{ github\.token \}\}/);
  assert.ok(verify.indexOf('Authenticate Docker to GHCR') < verify.indexOf('name: Verify'));
  assert.match(workflow, /npm run verify/);
  assert.ok(workflow.indexOf('Install Supabase CLI') < workflow.indexOf('name: Verify'));
});
void test('TEST-ARCH-001: routine CI does not allocate browser-runner concurrency', async () => {
  const workflow = await read('../.github/workflows/web-verify.yml');
  const verify = workflow.slice(workflow.indexOf('jobs:\n  verify:'), workflow.indexOf('  deploy-production:'));
  assert.doesNotMatch(verify, /BREEZYPIANO_E2E_CONCURRENCY/);
});
void test('HARNESS-SUPABASE-007/008/009: main deploys reviewed production migrations', async () => {
  const workflow = await read('../.github/workflows/web-verify.yml');
  const deployment = workflow.slice(workflow.indexOf('deploy-production:'));
  assert.match(deployment, /needs:\s*\[verify,\s*storybook-tests\]/);
  assert.match(deployment, /if:\s*github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/);
  assert.match(deployment, /environment:\s*\n\s+name:\s*production/);
  assert.match(deployment, /SUPABASE_ACCESS_TOKEN:\s*\$\{\{ secrets\.SUPABASE_ACCESS_TOKEN \}\}/);
  assert.match(deployment, /SUPABASE_PROJECT_REF:\s*\$\{\{ secrets\.SUPABASE_PROJECT_REF \}\}/);
  assert.match(deployment, /SUPABASE_DB_PASSWORD:\s*\$\{\{ secrets\.SUPABASE_DB_PASSWORD \}\}/);
  assert.match(deployment, /supabase db push --linked --dry-run/);
  assert.match(deployment, /supabase db push --linked --yes/);
  assert.doesNotMatch(deployment, /db reset --linked|--include-seed/);
});
void test('HARNESS-SUPABASE-010: local Supabase starts only required services', async () => {
  const config = await read('../supabase/config.toml');
  assert.match(config, /\[studio\][^[]*enabled = false/);
  assert.match(config, /\[realtime\][^[]*enabled = false/);
  assert.match(config, /\[edge_runtime\][^[]*enabled = false/);
  assert.match(config, /\[analytics\][^[]*enabled = false/);
  assert.match(config, /\[storage\][^[]*enabled = true/);
  assert.match(config, /\[local_smtp\][^[]*enabled = true/);
});
void test('HARNESS-SUPABASE-002/006: failed backend stages cannot report configured', async () => {
  const verify = await read('scripts/verify.mjs');
  assert.match(verify, /configured: false/);
  assert.match(verify, /report\.supabase\.configured = backendStages\.every\(\(\{ exitCode \}\) => exitCode === 0\)/);
});

void test('HARNESS-SUPABASE-018: verification reuses its worktree stack for both database test groups', async () => {
  const verify = await read('scripts/verify.mjs');
  const integration = await read('scripts/test-db-integration.mjs');
  const localHarness = await read('../scripts/supabase-local.mjs');
  assert.match(verify, /supabase:start.*supabase:migrate.*supabase:check.*test:integration:supabase.*test:integration/s);
  assert.ok(/supabaseContext\(resolve\(webRoot, '\.\.'\)\)/.test(integration), 'database integration uses the worktree project');
  assert.doesNotMatch(integration, /supabase', \['start'|db', 'reset'/, 'integration tests do not create or reset a second stack');
  assert.ok(/command === 'migrate'[\s\S]*?migration', 'up', '--local'/.test(localHarness), 'local verification applies pending migrations');
  assert.match(localHarness, /streamSupabase/);
});
void test('HARNESS-SUPABASE-008: production credentials remain available to both migration steps', async () => {
  const workflow = await read('../.github/workflows/web-verify.yml');
  const deployment = workflow.slice(workflow.indexOf('deploy-production:'));
  assert.match(deployment, /deploy-production:[\s\S]*?env:[\s\S]*?SUPABASE_ACCESS_TOKEN:/);
  assert.match(deployment, /deploy-production:[\s\S]*?env:[\s\S]*?SUPABASE_DB_PASSWORD:/);
});

void test('HARNESS-SUPABASE-011/012: local verification reuses its stack and CI cleans up its temporary stack', async () => {
  const localHarness = await read('../scripts/supabase-local.mjs');
  const verify = await read('scripts/verify.mjs');
  assert.match(localHarness, /BREEZYPIANO_SUPABASE_RUN_ID/);
  assert.match(localHarness, /command === 'stop'/);
  assert.match(localHarness, /--no-backup/);
  assert.ok(/if \(isCi\) process\.env\.BREEZYPIANO_SUPABASE_RUN_ID = runDir/.test(verify));
  assert.ok(/if \(isCi\) \{[\s\S]*?runStage\('supabase:stop'\)/.test(verify));
});

void test('HARNESS-SUPABASE-013/014/015/016: local verification keeps the persistent worktree identity', async () => {
  const localHarness = await read('../scripts/supabase-local.mjs');
  const verify = await read('scripts/verify.mjs');
  assert.match(localHarness, /instance\.json/);
  assert.match(localHarness, /command === 'status'/);
  assert.match(localHarness, /createSupabaseStatusReport/);
  assert.ok(/if \(isCi\) process\.env\.BREEZYPIANO_SUPABASE_RUN_ID/.test(verify));
  assert.match(verify, /persistent-worktree/);
});

void test('HARNESS-SUPABASE-021: integration fixtures have unique identities and cleanup Auth users', async () => {
  const account = await read('integration/ai-credit.test.mjs');
  const spotify = await read('integration/spotify-routes.test.mjs');
  const rls = await read('scripts/test-supabase.mjs');
  assert.match(account, /randomUUID\(\)/);
  assert.match(account, /admin\.auth\.admin\.deleteUser/);
  assert.match(account, /t\.after\(async/);
  assert.match(spotify, /randomUUID\(\)/);
  assert.doesNotMatch(spotify, /id: 'linked-song'/);
  assert.match(rls, /randomUUID\(\)/);
  assert.match(rls, /finally[\s\S]*?deleteUser/);
});

void test('HARNESS-SUPABASE-022: verification reports elapsed time and sampled container resources', async () => {
  const verify = await read('scripts/verify.mjs');
  const workflow = await read('../.github/workflows/web-verify.yml');
  assert.ok(/elapsedSeconds/.test(verify), 'total verification duration is recorded');
  assert.ok(/peakMemoryMiB/.test(verify), 'peak Supabase memory is recorded');
  assert.ok(/peakCpuPercent/.test(verify), 'peak Supabase CPU is recorded');
  assert.match(workflow, /Upload verification evidence[\s\S]*?path: web\/artifacts\//, 'CI preserves reports for run-to-run comparison');
});

void test('HARNESS-CI-001: CI publishes stage timings and resource metrics in its job summary', async () => {
  const summary = await read('scripts/verification-summary.mjs');
  const workflow = await read('../.github/workflows/web-verify.yml');
  assert.match(summary, /GITHUB_STEP_SUMMARY/);
  assert.match(summary, /peakMemoryMiB/);
  assert.match(summary, /peakCpuPercent/);
  assert.match(summary, /elapsedSeconds/);
  assert.match(summary, /stage\.cached/);
  assert.match(workflow, /name: Publish verification summary[\s\S]*?if: always\(\)[\s\S]*?verification-summary\.mjs[\s\S]*?Upload verification evidence/);
});

void test('HARNESS-CI-001: summary renders stage outcomes and missing resource values safely', () => {
  const markdown = renderVerificationSummary({
    assertionsPassed: true,
    elapsedSeconds: 12.5,
    supabase: {
      projectId: 'worktree-project',
      testMode: 'ephemeral-ci',
      resources: { peakMemoryMiB: 48.25, peakCpuPercent: 12, peakContainerCount: 3, sampleCount: 4 },
    },
    stages: [
      { command: 'npm run test:unit', startedAt: '2026-09-25T10:00:00Z', finishedAt: '2026-09-25T10:00:02Z', exitCode: 0 },
      { command: 'npm run lint', startedAt: '2026-09-25T10:00:00Z', finishedAt: '2026-09-25T10:00:01Z', exitCode: 0, cached: true },
    ],
  });
  assert.match(markdown, /Result: \*\*PASS\*\*/);
  assert.match(markdown, /test:unit \| 2\.0 s \| passed/);
  assert.match(markdown, /lint \| 1\.0 s \| cached/);
  assert.match(markdown, /48\.3 MiB/);
  assert.match(markdown, /12\.0%/);
  assert.match(renderVerificationSummary(null), /Report unavailable/);
});

void test('registered product specs contain acceptance statements and verification guidance', async () => {
  for (const view of [
    'chord-explorer',
    'pinned',
    'songs',
    'songs-create',
    'settings',
  ]) {
    const spec = await read('app/views/' + view + '/SPEC.md');
    assert.match(spec, /^- .+/m, view + ' has no acceptance criteria');
    assert.match(
      spec,
      /^## Verification/m,
      view + ' has no verification guidance',
    );
  }
});

void test('HARNESS-QUALITY-001: lint enforces SonarJS cognitive complexity on changed source files', async () => {
  const packageJson = JSON.parse(await read('package.json'));
  const config = await read('eslint.config.js');
  const checker = await read('scripts/check-cognitive-complexity.mjs');
  const workflow = await read('../.github/workflows/web-verify.yml');
  const suppressions = JSON.parse(await read('eslint-suppressions.json'));

  assert.match(packageJson.scripts.lint, /lint:complexity/);
  assert.match(packageJson.scripts['lint:complexity'], /check-cognitive-complexity/);
  assert.match(config, /sonarjs\/cognitive-complexity.*15/);
  const { ESLint } = await import('eslint');
  const lint = new ESLint({ cwd: fileURLToPath(new URL('../..', import.meta.url)), overrideConfigFile: 'web/eslint.config.js' });
  assert.equal(await lint.isPathIgnored('web/.vercel/output/functions/app.func/index.js'), true);
  assert.match(checker, /GITHUB_BASE_REF/);
  assert.match(checker, /BREEZYPIANO_DIFF_BASE/);
  assert.match(workflow, /Fetch push comparison base/);
  assert.match(checker, /suppressions-location/);
  assert.ok(Object.values(suppressions).some((rules) => rules['sonarjs/cognitive-complexity']));
});

void test('TEST-ARCH-002: routine UI behavior runs through rendered component tests', async () => {
  const config = await read('vitest.config.ts');
  const tests = await read('tests/components.test.tsx');
  assert.match(config, /environment:\s*'jsdom'/);
  assert.match(config, /tests\/account-settings\.test\.tsx/);
  assert.match(tests, /@testing-library\/react/);
  assert.match(tests, /COMPONENT-002/);
  assert.match(tests, /COMPONENT-003/);
  assert.match(tests, /COMPONENT-004/);
});

void test('obsolete browser journey runner and routes are removed', async () => {
  await assert.rejects(read('scripts/run-e2e.mjs'));
  const scripts = await readdir(new URL('scripts/', webRoot));
  assert.equal(
    scripts.some((name) => /^test-(e2e-|song-)/.test(name)),
    false,
  );
});
