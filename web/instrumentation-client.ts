import * as Sentry from '@sentry/nextjs';
import { captureRouterTransitionStart } from '@sentry/nextjs';
import { sanitizeSentryEvent } from './lib/app-diagnostics.ts';

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  enableLogs: true,
  tracesSampleRate: process.env.NODE_ENV === 'development' ? 1.0 : 0.1,
  beforeSend: sanitizeSentryEvent,
  beforeSendTransaction: sanitizeSentryEvent,
});

export const onRouterTransitionStart = captureRouterTransitionStart;
