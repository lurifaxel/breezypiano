import { resolveAiAccess } from '../../../../lib/server-ai-access.ts';
import { describeAiHttpError } from '../../../../lib/ai-stream.ts';
import { reportAppError } from '../../../../lib/app-diagnostics.ts';

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json(
      { error: 'The real-time voice request was not valid JSON.' },
      { status: 400 },
    );
  }

  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return Response.json({ error: 'The real-time voice request must be an object.' }, { status: 400 });
  }
  const body = payload as { apiKey?: unknown; sdp?: unknown; context?: unknown };
  if (body.apiKey !== undefined && typeof body.apiKey !== 'string') {
    return Response.json({ error: 'The real-time voice API key must be a string.' }, { status: 400 });
  }
  const sdp = typeof body.sdp === 'string' ? body.sdp.trim() : '';
  if (!sdp)
    return Response.json(
      { error: 'A WebRTC offer is required.' },
      { status: 400 },
    );
  const resolved = await resolveAiAccess(request, body.apiKey as string | undefined);
  if (resolved.error) return resolved.error;
  const apiKey = resolved.access!.apiKey;

  const session = {
    type: 'realtime',
    model: 'gpt-realtime',
    instructions: `You are Breezy Piano's concise piano coach. Current app context:\n${JSON.stringify(body.context ?? {})}`,
    audio: {
      input: {
        turn_detection: {
          type: 'semantic_vad',
          eagerness: 'auto',
          interrupt_response: true,
        },
      },
      output: { voice: 'marin' },
    },
  };
  const form = new FormData();
  form.set('sdp', new Blob([sdp], { type: 'application/sdp' }), 'offer.sdp');
  form.set(
    'session',
    new Blob([JSON.stringify(session)], { type: 'application/json' }),
    'session.json',
  );
  let upstream: Response;
  try {
    upstream = await fetch('https://api.openai.com/v1/realtime/calls', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}` },
      body: form,
    });
  } catch (error) {
    const reference = reportAppError(error, { feature: 'ai', operation: 'realtime', stage: 'provider-request' });
    return Response.json({ error: `Voice request failed. Please try again.${reference ? ` Reference: ${reference}.` : ''}` }, { status: 502 });
  }
  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text();
    const reference = upstream.status >= 500 ? reportAppError(new Error('Realtime provider request failed.'), { feature: 'ai', operation: 'realtime', stage: 'provider', status: upstream.status }) : undefined;
    const message = describeAiHttpError(upstream.status || 502, detail, { managed: resolved.access!.managed });
    return Response.json(
      { error: `${message}${reference ? ` Reference: ${reference}.` : ''}` },
      { status: upstream.status || 502 },
    );
  }
  return new Response(upstream.body, {
    status: 200,
    headers: { 'content-type': 'application/sdp', 'cache-control': 'no-store' },
  });
}
