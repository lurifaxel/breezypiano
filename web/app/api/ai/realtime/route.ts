type RealtimeRequest = { apiKey?: string; sdp?: string; context?: unknown };
import { resolveAiAccess } from '../../../../lib/server-ai-access.ts';
import { describeAiHttpError } from '../../../../lib/ai-stream.ts';

export async function POST(request: Request) {
  let body: RealtimeRequest;
  try {
    body = (await request.json()) as RealtimeRequest;
  } catch {
    return Response.json(
      { error: 'The real-time voice request was not valid JSON.' },
      { status: 400 },
    );
  }

  const resolved = await resolveAiAccess(request, body.apiKey);
  if (resolved.error) return resolved.error;
  const apiKey = resolved.access!.apiKey;
  const sdp = body.sdp?.trim();
  if (!sdp)
    return Response.json(
      { error: 'A WebRTC offer is required.' },
      { status: 400 },
    );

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
  const upstream = await fetch('https://api.openai.com/v1/realtime/calls', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text();
    return Response.json(
      { error: describeAiHttpError(upstream.status || 502, detail, { managed: resolved.access!.managed }) },
      { status: upstream.status || 502 },
    );
  }
  return new Response(upstream.body, {
    status: 200,
    headers: { 'content-type': 'application/sdp', 'cache-control': 'no-store' },
  });
}
