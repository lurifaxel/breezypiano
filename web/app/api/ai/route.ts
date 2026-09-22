import type { AiProviderRequest } from '@/lib/ai-provider';

type AiRequest = {
  apiKey?: string;
  messages?: AiProviderRequest['messages'];
  context?: unknown;
  responseLanguage?: string;
  previousResponseId?: string;
  toolOutputs?: Array<AiFunctionCall | AiFunctionCallOutput>;
};
import { createAiStream, type AiFunctionCall, type AiFunctionCallOutput } from '../../../lib/ai-provider.ts';
import { resolveAiAccess } from '../../../lib/server-ai-access.ts';
import { describeAiHttpError, sanitizeAiStream } from '../../../lib/ai-stream.ts';

export async function POST(request: Request) {
  let body: AiRequest;
  try {
    body = (await request.json()) as AiRequest;
  } catch {
    return Response.json({ error: 'The AI request was not valid JSON.' }, { status: 400 });
  }

  const resolved = await resolveAiAccess(request, body.apiKey);
  if (resolved.error) return resolved.error;
  const apiKey = resolved.access!.apiKey;
  if ((!Array.isArray(body.messages) || !body.messages.length) && !body.toolOutputs?.length) {
    return Response.json({ error: 'At least one chat message is required.' }, { status: 400 });
  }

  const upstream = await createAiStream({ apiKey, messages: body.messages, context: body.context ?? {}, responseLanguage: body.responseLanguage, previousResponseId: body.previousResponseId, toolOutputs: body.toolOutputs });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text();
    const hasImage = body.messages?.some((message) => Array.isArray(message.content) && message.content.some((part) => part.type === 'input_image')) ?? false;
    return Response.json({ error: describeAiHttpError(upstream.status || 502, detail, { managed: resolved.access!.managed, hasImage }) }, { status: upstream.status || 502 });
  }

  return new Response(sanitizeAiStream(upstream.body), {
    status: 200,
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
    },
  });
}
