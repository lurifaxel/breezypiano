import * as Sentry from '@sentry/nextjs';
import { reportAppError } from '../../../lib/app-diagnostics.ts';

const canaryLeaf = (): never => { throw new Error('sentry-stacktrace-canary'); };
const canaryMiddle = () => canaryLeaf();
const canaryOuter = () => canaryMiddle();

export const GET = async () => {
  try {
    canaryOuter();
  } catch (error) {
    const eventId = reportAppError(error, {
      feature: 'diagnostics',
      operation: 'stacktrace-canary',
      stage: 'preview-canary',
      requestId: 'stacktrace-canary-61d96ab',
    });
    const flushed = await Sentry.flush(5_000);
    return Response.json({ eventId, flushed });
  }
  return Response.json({ eventId: null }, { status: 500 });
};
