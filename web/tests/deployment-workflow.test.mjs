import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const workflow = await readFile(new URL('../../.github/workflows/web-verify.yml', import.meta.url), 'utf8');
const vercel = JSON.parse(await readFile(new URL('../../vercel.json', import.meta.url), 'utf8'));

void test('DEPLOY-001/002/003/004 and HARNESS-DEPLOY-001/002: migrations gate CLI deployment, Git main deploys stay disabled, and production roots are smoke-tested', () => {
  const migration = workflow.indexOf('name: Apply production migrations');
  const deploy = workflow.indexOf('name: Deploy production after migrations');
  const smoke = workflow.indexOf('name: Smoke test production routes');
  const credentials = workflow.indexOf('name: Validate deployment credentials');
  assert.ok(migration >= 0 && deploy > migration && smoke > deploy && credentials >= 0 && credentials < migration);
  assert.match(workflow, /VERCEL_TOKEN: \$\{\{ secrets\.VERCEL_TOKEN \}\}/);
  assert.equal((workflow.match(/VERCEL_ORG_ID: \$\{\{ vars\.VERCEL_ORG_ID \}\}/g) ?? []).length, 3);
  assert.equal((workflow.match(/VERCEL_PROJECT_ID: \$\{\{ vars\.VERCEL_PROJECT_ID \}\}/g) ?? []).length, 3);
  assert.doesNotMatch(workflow, /secrets\.VERCEL_(?:ORG|PROJECT)_ID/);
  assert.match(workflow, /vercel deploy --prod --token=/);
  assert.doesNotMatch(workflow, /vercel deploy --prebuilt/);
  assert.match(workflow, /check_root https:\/\/breezypiano\.com\//);
  assert.match(workflow, /check_root https:\/\/app\.breezypiano\.com\//);
  assert.match(workflow, /--location/);
  assert.match(workflow, /case "\$status" in\s+2\?\?\)/);
  assert.equal(vercel.git.deploymentEnabled.main, false);
  assert.equal(vercel.ignoreCommand, undefined);
});
