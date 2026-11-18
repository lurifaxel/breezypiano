import * as Sentry from '@sentry/nextjs';
import { captureRouterTransitionStart } from '@sentry/nextjs';
import { replayIntegration } from '@sentry/react';
import { resolveSentryEnvironment, sanitizeSentryEvent } from './lib/app-diagnostics.ts';
import posthog from 'posthog-js';

const posthogToken = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
if (posthogToken) {
  posthog.init(posthogToken, {
    api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST ?? 'https://eu.i.posthog.com',
    defaults: '2026-08-30',
    autocapture: true,
    capture_pageview: 'history_change',
    capture_pageleave: true,
    session_recording: {
      sampleRate: 1,
      maskAllInputs: false,
      maskInputOptions: { password: true },
    },
  });
}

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
