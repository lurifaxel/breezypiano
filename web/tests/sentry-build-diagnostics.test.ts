import assert from 'node:assert/strict';
import test from 'node:test';
import { shouldWarnSentrySourceMapTokenMissing } from '../lib/sentry-build-diagnostics.ts';

void test('LOG-034: warns only when a Sentry-enabled Vercel build cannot upload source maps', () => {
  assert.equal(shouldWarnSentrySourceMapTokenMissing({ isVercelBuild: true, sentryConfigured: true, authTokenConfigured: false }), true);
  assert.equal(shouldWarnSentrySourceMapTokenMissing({ isVercelBuild: true, sentryConfigured: true, authTokenConfigured: true }), false);
  assert.equal(shouldWarnSentrySourceMapTokenMissing({ isVercelBuild: true, sentryConfigured: false, authTokenConfigured: false }), false);
  assert.equal(shouldWarnSentrySourceMapTokenMissing({ isVercelBuild: false, sentryConfigured: true, authTokenConfigured: false }), false);
});
