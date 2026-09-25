import { reportAppError } from '../../../lib/app-diagnostics.ts';

const canaryLeaf = (): never => { throw new Error('sentry-stacktrace-canary'); };
const canaryMiddle = () => canaryLeaf();
const canaryOuter = () => canaryMiddle();

export const GET = () => {
  try {
    canaryOuter();
  } catch (error) {
    const eventId = reportAppError(error, {
      feature: 'diagnostics',
      operation: 'stacktrace-canary',
      stage: 'preview-canary',
      requestId: 'stacktrace-canary-61d96ab',
    });
    return Response.json({ eventId });
  }
  return Response.json({ eventId: null }, { status: 500 });
};
