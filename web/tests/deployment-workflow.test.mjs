import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const workflow = await readFile(new URL('../../.github/workflows/web-verify.yml', import.meta.url), 'utf8');
const vercel = JSON.parse(await readFile(new URL('../../vercel.json', import.meta.url), 'utf8'));

void test('DEPLOY-001/002/003: migrations gate CLI production deployment and main Git builds are ignored', () => {
  const migration = workflow.indexOf('name: Apply production migrations');
  const deploy = workflow.indexOf('name: Deploy production after migrations');
  const credentials = workflow.indexOf('name: Validate deployment credentials');
  assert.ok(migration >= 0 && deploy > migration && credentials >= 0 && credentials < migration);
  assert.match(workflow, /VERCEL_TOKEN: \$\{\{ secrets\.VERCEL_TOKEN \}\}/);
  assert.match(workflow, /VERCEL_ORG_ID: \$\{\{ secrets\.VERCEL_ORG_ID \}\}/);
  assert.match(workflow, /VERCEL_PROJECT_ID: \$\{\{ secrets\.VERCEL_PROJECT_ID \}\}/);
  assert.match(vercel.ignoreCommand, /VERCEL_GIT_COMMIT_REF.*main/);
});
