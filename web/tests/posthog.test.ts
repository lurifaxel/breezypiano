import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';

void test('ANALYTICS-001/002: PostHog captures full replay and practice data with account identity lifecycle', async () => {
  const [client, analytics] = await Promise.all([
    readFile(new URL('../instrumentation-client.ts', import.meta.url), 'utf8'),
    readFile(new URL('../lib/product-analytics.ts', import.meta.url), 'utf8'),
  ]);
  assert.match(client, /posthog\.init\(/);
  assert.match(client, /autocapture:\s*true/);
  assert.match(client, /maskAllInputs:\s*false/);
  assert.doesNotMatch(client, /maskTextSelector|maskTextClass/);
  assert.match(client, /maskInputOptions:\s*\{ password:\s*true \}/);
  assert.match(client, /sampleRate:\s*1/);
  assert.match(client, /NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN/);
  assert.match(analytics, /posthog\.identify\(userId\)/);
  assert.match(analytics, /posthog\.reset\(\)/);
  assert.match(analytics, /posthog\.capture\('practice_activity', event\)/);
});

void test('ANALYTICS-003: AI requests report completion, empty, failure, and cancellation outcomes without prompt data', async () => {
  const [coach, analytics] = await Promise.all([
    readFile(new URL('../components/ai-coach.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../lib/product-analytics.ts', import.meta.url), 'utf8'),
  ]);
  assert.match(coach, /captureProductAnalyticsEvent\('ai_request_outcome'/);
  assert.match(coach, /requestOutcome = hasOutput \? 'completed' : 'empty'/);
  assert.match(coach, /requestOutcome = 'failed'/);
  assert.match(coach, /requestOutcome = 'cancelled'/);
  assert.match(analytics, /posthog\.capture\(event, properties\)/);
  assert.doesNotMatch(coach, /captureProductAnalyticsEvent\('ai_request_outcome',[\s\S]{0,240}(?:content|prompt|transcript|messages):/);
});

void test('ANALYTICS-004: newly created accounts emit a signup event once per auth lifecycle', async () => {
  const [account, analytics] = await Promise.all([
    readFile(new URL('../app/components/account-settings.tsx', import.meta.url), 'utf8'),
    readFile(new URL('../lib/product-analytics.ts', import.meta.url), 'utf8'),
  ]);
  assert.match(account, /captureProductAnalyticsEvent\('account_signup_completed'/);
  assert.match(account, /user\.created_at\s*!==\s*user\.last_sign_in_at/);
  assert.match(analytics, /posthog\.capture\(event, properties\)/);
});
