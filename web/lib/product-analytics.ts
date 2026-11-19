import posthog from 'posthog-js';
import type { PracticeActivityEvent } from './practice-activity.ts';

export const isSignupCreatedDuringAttempt = (createdAt: string, startedAt: number) => {
  const createdAtMs = Date.parse(createdAt);
  return Number.isFinite(createdAtMs) && createdAtMs >= startedAt - 5000 && createdAtMs <= Date.now() + 5000;
};

export const identifyProductAnalyticsUser = (userId: string | null, email: string | null = null, name: string | null = null) => {
  if (!posthog.__loaded) return;
  if (userId) posthog.identify(userId, { email: email ?? undefined, name: name ?? undefined });
  else posthog.reset();
};

export const captureProductAnalyticsEvent = (event: string, properties: Record<string, unknown>) => {
  if (!posthog.__loaded) return;
  posthog.capture(event, properties);
};

export const capturePracticeAnalytics = (event: PracticeActivityEvent) => {
  if (!posthog.__loaded) return;
  posthog.capture('practice_activity', event);
};
