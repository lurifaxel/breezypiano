type SpeechRequest = { apiKey?: string; text?: string };
import { resolveAiAccess } from '../../../../lib/server-ai-access.ts';
import { describeAiHttpError } from '../../../../lib/ai-stream.ts';

export async function POST(request: Request) {
  let body: SpeechRequest;
  try {
    body = (await request.json()) as SpeechRequest;
  } catch {
    return Response.json({ error: 'The speech request was not valid JSON.' }, { status: 400 });
  }

  const resolved = await resolveAiAccess(request, body.apiKey);
  if (resolved.error) return resolved.error;
  const apiKey = resolved.access!.apiKey;
  const text = body.text?.trim();
  if (!text) return Response.json({ error: 'Speech text is required.' }, { status: 400 });

  const upstream = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'tts-1', voice: 'alloy', input: text, response_format: 'mp3', speed: 2 }),
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text();
    return Response.json({ error: describeAiHttpError(upstream.status || 502, detail, { managed: resolved.access!.managed }) }, { status: upstream.status || 502 });
  }

  return new Response(upstream.body, {
    status: 200,
    headers: { 'content-type': upstream.headers.get('content-type') ?? 'audio/mpeg', 'cache-control': 'no-store' },
  });
}
