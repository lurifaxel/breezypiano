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
    throw error;
  }
  logAppEvent('vision.response.received', { requestId, status: response.status });
  const payload = (await response.json()) as VisionResult | { error?: string };
  if (!response.ok) {
    const message = 'error' in payload ? payload.error : null;
    logAppEvent('vision.response.invalid', { requestId, status: response.status }, 'warn');
    throw new Error(message || `Vision service returned ${response.status}`);
  }
  if (!('notes' in payload) || !Array.isArray(payload.notes)) {
    logAppEvent('vision.response.invalid', { requestId, status: response.status, reason: 'schema' }, 'warn');
    throw new Error('Vision service returned an invalid response');
  }
  logAppEvent('vision.response.completed', { requestId, noteCount: payload.notes.length });
  return payload;
}
import { logAppEvent } from './app-logger.ts';
