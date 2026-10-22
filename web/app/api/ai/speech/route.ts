import { resolveAiAccess } from '../../../../lib/server-ai-access.ts';
import { describeAiHttpError } from '../../../../lib/ai-stream.ts';
import { reportAppError } from '../../../../lib/app-diagnostics.ts';

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ error: 'The speech request was not valid JSON.' }, { status: 400 });
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return Response.json({ error: 'The speech request must be an object.' }, { status: 400 });
  }
  const body = payload as { apiKey?: unknown; text?: unknown };
  if (body.apiKey !== undefined && typeof body.apiKey !== 'string') {
    return Response.json({ error: 'The speech API key must be a string.' }, { status: 400 });
  }
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (!text) return Response.json({ error: 'Speech text is required.' }, { status: 400 });
  const resolved = await resolveAiAccess(request, body.apiKey as string | undefined);
  if (resolved.error) return resolved.error;
  const apiKey = resolved.access!.apiKey;

  let upstream: Response;
  try {
    upstream = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'tts-1', voice: 'alloy', input: text, response_format: 'mp3', speed: 2 }),
    });
  } catch (error) {
    const reference = reportAppError(error, { feature: 'ai', operation: 'speech', stage: 'provider-request' });
    return Response.json({ error: `Speech request failed. Please try again.${reference ? ` Reference: ${reference}.` : ''}` }, { status: 502 });
  }

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text();
    const reference = upstream.status >= 500 ? reportAppError(new Error('Speech provider request failed.'), { feature: 'ai', operation: 'speech', stage: 'provider', status: upstream.status }) : undefined;
    const message = describeAiHttpError(upstream.status || 502, detail, { managed: resolved.access!.managed });
    return Response.json({ error: `${message}${reference ? ` Reference: ${reference}.` : ''}` }, { status: upstream.status || 502 });
  }

  return new Response(upstream.body, {
    status: 200,
    headers: { 'content-type': upstream.headers.get('content-type') ?? 'audio/mpeg', 'cache-control': 'no-store' },
  });
}
