import posthog from 'posthog-js';
import type { PracticeActivityEvent } from './practice-activity.ts';

export const identifyProductAnalyticsUser = (userId: string | null) => {
  if (!posthog.__loaded) return;
  if (userId) posthog.identify(userId);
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
