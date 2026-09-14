import { createAiTranscription } from '../../../../lib/ai-provider.ts';
import { resolveAiAccess } from '../../../../lib/server-ai-access.ts';

const json = (body: { text: string } | { error: string }, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function POST(request: Request) {
  let body: FormData;
  try { body = await request.formData(); }
  catch { return json({ error: 'Send a microphone recording.' }, 400); }
  const key = body.get('apiKey');
  const audio = body.get('file');
  if (!(audio instanceof File) || !audio.size) return json({ error: 'The recording was empty. Please try again.' }, 400);
  if (audio.size > 25_000_000) return json({ error: 'The recording is too large. Please record a shorter message.' }, 413);
  if (!['audio/webm', 'audio/mp4'].includes(audio.type.split(';')[0])) return json({ error: 'This recording format is not supported.' }, 400);
  const resolved = await resolveAiAccess(request, typeof key === 'string' ? key : undefined);
  if (resolved.error) return resolved.error;
  try {
    const response = await createAiTranscription(resolved.access!.apiKey, audio, request.signal);
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) return json({ error: 'Check your OpenAI API key and access in Settings.' }, 401);
      if (response.status === 429) return json({ error: 'OpenAI transcription is unavailable. Check your quota or try again shortly.' }, 429);
      return json({ error: 'Transcription failed. Please try recording again.' }, 502);
    }
    const result = await response.json() as { text?: unknown };
    if (typeof result.text !== 'string' || !result.text.trim()) return json({ error: 'No speech was detected. Please try again.' }, 422);
    return json({ text: result.text.trim() });
  } catch {
    return json({ error: 'Could not reach transcription. Please try again.' }, 502);
  }
}
