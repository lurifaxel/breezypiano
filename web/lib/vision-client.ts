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
  const response = await fetch(`${visionEndpoint()}/infer`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ frames }),
    cache: 'no-store',
    signal,
  });
  const payload = (await response.json()) as VisionResult | { error?: string };
  if (!response.ok) {
    const message = 'error' in payload ? payload.error : null;
    throw new Error(message || `Vision service returned ${response.status}`);
  }
  if (!('notes' in payload) || !Array.isArray(payload.notes)) {
    throw new Error('Vision service returned an invalid response');
  }
  return payload;
}
