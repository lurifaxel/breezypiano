import * as Sentry from '@sentry/nextjs';
import { captureRouterTransitionStart } from '@sentry/nextjs';
import { replayIntegration } from '@sentry/react';
import { resolveSentryEnvironment, sanitizeSentryEvent } from './lib/app-diagnostics.ts';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tunnel: '/api/sentry-tunnel',
  environment: resolveSentryEnvironment(process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT, process.env.NODE_ENV),
  enableLogs: true,
  integrations: [replayIntegration()],
  replaysSessionSampleRate: 0.1,
  replaysOnErrorSampleRate: 1.0,
  tracesSampleRate: process.env.NODE_ENV === 'development' ? 1.0 : 0.1,
  beforeSend: sanitizeSentryEvent,
  beforeSendTransaction: sanitizeSentryEvent,
});

export const onRouterTransitionStart = captureRouterTransitionStart;
