import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

await test('ACCOUNT-063/067: auth email template supports both the one-time code and confirmation link', async () => {
  const template = await readFile(new URL('../../supabase/templates/magic_link.html', import.meta.url), 'utf8');
  assert.match(template, /{{\s*\.Token\s*}}/);
  assert.match(template, /{{\s*\.ConfirmationURL\s*}}/);
});

await test('ACCOUNT-076: production keeps the default hosted magic-link template', async () => {
  const workflow = await readFile(new URL('../../.github/workflows/web-verify.yml', import.meta.url), 'utf8');
  assert.doesNotMatch(workflow, /Push hosted Auth template|config\/auth|mailer_subjects_magic_link|mailer_templates_magic_link_content/);
  const migrationsStep = workflow.indexOf('Apply production migrations');
  const deployStep = workflow.indexOf('Deploy production after migrations');
  assert.ok(migrationsStep >= 0 && migrationsStep < deployStep);
});
