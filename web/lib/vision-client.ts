import { reportAppError } from './app-diagnostics.ts';
import { logAppEvent } from './app-logger.ts';

export type VisionResult = {
  notes: number[];
  confidence: number;
  metadata: Record<string, unknown>;
};

const defaultEndpoint = 'http://127.0.0.1:8765';

export function visionEndpoint(): string {
  return process.env.NEXT_PUBLIC_VISION_API_URL?.replace(/\/$/, '') ?? defaultEndpoint;
}

export async function inferFrames(
  frames: string[],
  signal?: AbortSignal,
): Promise<VisionResult> {
  const requestId = crypto.randomUUID();
  logAppEvent('vision.request.started', { requestId, frameCount: frames.length });
  let response: Response;
  try {
    response = await fetch(`${visionEndpoint()}/infer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ frames }),
    cache: 'no-store',
    signal,
    });
  } catch (error) {
    logAppEvent('vision.request.failed', { requestId, errorName: (error as Error).name }, 'error');
    if (!(error instanceof Error && error.name === 'AbortError')) reportAppError(error, { feature: 'vision', operation: 'infer', stage: 'request', requestId });
    throw error;
  }
  logAppEvent('vision.response.received', { requestId, status: response.status });
  let payload: VisionResult | { error?: string };
  try { payload = (await response.json()) as VisionResult | { error?: string }; }
  catch (error) {
    reportAppError(error, { feature: 'vision', operation: 'infer', stage: 'parse', requestId, status: response.status });
    throw error;
  }
  if (!response.ok) {
    const message = 'error' in payload ? payload.error : null;
    logAppEvent('vision.response.invalid', { requestId, status: response.status }, 'warn');
    if (response.status >= 500) reportAppError(new Error('Vision service request failed.'), { feature: 'vision', operation: 'infer', stage: 'response', status: response.status, requestId });
    throw new Error(message || `Vision service returned ${response.status}`);
  }
  if (!('notes' in payload) || !Array.isArray(payload.notes)) {
    logAppEvent('vision.response.invalid', { requestId, status: response.status, reason: 'schema' }, 'warn');
    const error = new Error('Vision service returned an invalid response');
    reportAppError(error, { feature: 'vision', operation: 'infer', stage: 'parse', requestId });
    throw error;
  }
  logAppEvent('vision.response.completed', { requestId, noteCount: payload.notes.length });
  return payload;
}
