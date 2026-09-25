import * as Sentry from '@sentry/nextjs';
import { resolveSentryEnvironment, sanitizeSentryEvent } from './lib/app-diagnostics.ts';

Sentry.init({
  dsn: process.env.SENTRY_DSN,
  environment: resolveSentryEnvironment(process.env.SENTRY_ENVIRONMENT ?? process.env.VERCEL_ENV, process.env.NODE_ENV),
  enableLogs: true,
  tracesSampleRate: process.env.NODE_ENV === 'development' ? 1.0 : 0.1,
  beforeSend: sanitizeSentryEvent,
  beforeSendTransaction: sanitizeSentryEvent,
});
