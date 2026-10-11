import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

await test('ACCOUNT-063/067: auth email template supports both the one-time code and confirmation link', async () => {
  const template = await readFile(new URL('../../supabase/templates/magic_link.html', import.meta.url), 'utf8');
  assert.match(template, /{{\s*\.Token\s*}}/);
  assert.match(template, /{{\s*\.ConfirmationURL\s*}}/);
});

await test('ACCOUNT-066: production deploys only the hosted magic-link template after migrations', async () => {
  const workflow = await readFile(new URL('../../.github/workflows/web-verify.yml', import.meta.url), 'utf8');
  assert.match(workflow, /api\.supabase\.com\/v1\/projects\/\$\{SUPABASE_PROJECT_REF\}\/config\/auth/);
  assert.match(workflow, /mailer_subjects_magic_link/);
  assert.match(workflow, /mailer_templates_magic_link_content/);
  assert.doesNotMatch(workflow, /supabase config push/);
  assert.ok(workflow.indexOf('Apply production migrations') < workflow.indexOf('Push hosted Auth template'));
  assert.ok(workflow.indexOf('Push hosted Auth template') < workflow.indexOf('Deploy production after migrations'));
});
