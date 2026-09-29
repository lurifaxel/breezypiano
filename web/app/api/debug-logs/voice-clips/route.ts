import { saveDevVoiceClip, type DevVoiceClipMetadata } from '../../../../lib/dev-voice-clip-archive.ts';

export const runtime = 'nodejs';

const json = (body: { ok: boolean }, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

const parseMetadata = (value: FormDataEntryValue | null): DevVoiceClipMetadata | null => {
  if (typeof value !== 'string' || value.length > 32_000) return null;
  try {
    const metadata = JSON.parse(value) as Partial<DevVoiceClipMetadata>;
    if (typeof metadata.capturedAt !== 'string' || !Number.isFinite(Date.parse(metadata.capturedAt))) return null;
    if (typeof metadata.durationMs !== 'number' || typeof metadata.sampleRate !== 'number') return null;
    if (typeof metadata.endReason !== 'string' || metadata.endReason.length > 40) return null;
    if (metadata.outcome !== 'transcribed' && metadata.outcome !== 'failed') return null;
    if (metadata.status !== null && (typeof metadata.status !== 'number' || !Number.isInteger(metadata.status))) return null;
    if (metadata.failureStage !== null && (typeof metadata.failureStage !== 'string' || metadata.failureStage.length > 40)) return null;
    if (typeof metadata.transcript !== 'string') return null;
    return metadata as DevVoiceClipMetadata;
  } catch { return null; }
};

export async function POST(request: Request) {
  if (process.env.NODE_ENV === 'production') return new Response(null, { status: 404 });
  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) return json({ ok: false }, 403);
  try {
    const form = await request.formData();
    const clipId = form.get('clipId');
    const audio = form.get('audio');
    const metadata = parseMetadata(form.get('metadata'));
    if (typeof clipId !== 'string' || !(audio instanceof File) || audio.type !== 'audio/wav' || !metadata) return json({ ok: false }, 400);
    await saveDevVoiceClip(clipId, new Uint8Array(await audio.arrayBuffer()), metadata);
    return json({ ok: true });
  } catch {
    return json({ ok: false }, 500);
  }
}
