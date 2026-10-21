import type { AiProviderRequest } from '@/lib/ai-provider';

type AiRequest = {
  apiKey?: string;
  messages?: AiProviderRequest['messages'];
  context?: unknown;
  latestUserText?: string;
  previousResponseId?: string;
  toolOutputs?: Array<AiFunctionCall | AiFunctionCallOutput>;
};
import { createAiStream, type AiFunctionCall, type AiFunctionCallOutput } from '../../../lib/ai-provider.ts';
import { resolveAiAccess } from '../../../lib/server-ai-access.ts';
import { describeAiHttpError, describeAiHttpFailure, sanitizeAiStream } from '../../../lib/ai-stream.ts';
import { reportAppError, reportCapabilityGap } from '../../../lib/app-diagnostics.ts';

export async function POST(request: Request) {
  let body: AiRequest;
  try {
    body = (await request.json()) as AiRequest;
  } catch {
    return Response.json({ error: 'The AI request was not valid JSON.' }, { status: 400 });
  }

  if ((!Array.isArray(body.messages) || !body.messages.length) && !body.toolOutputs?.length) {
    return Response.json({ error: 'At least one chat message is required.' }, { status: 400 });
  }
  const resolved = await resolveAiAccess(request, body.apiKey);
  if (resolved.error) return resolved.error;
  const apiKey = resolved.access!.apiKey;

  let upstream: Response;
  try {
    upstream = await createAiStream({ apiKey, messages: body.messages, context: body.context ?? {}, latestUserText: body.latestUserText, previousResponseId: body.previousResponseId, toolOutputs: body.toolOutputs });
  } catch (error) {
    const reference = reportAppError(error, { feature: 'ai', operation: 'chat', stage: 'provider-request' });
    return Response.json({ error: `AI request failed. Please try again.${reference ? ` Reference: ${reference}.` : ''}` }, { status: 502 });
  }

  if (upstream.headers.get('x-voice-routing-error') === 'configuration') {
    return new Response(upstream.body, { status: upstream.status, headers: { 'content-type': 'application/json' } });
  }

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text();
    let reference: string | undefined;
    if (upstream.status >= 500) {
      const failure = describeAiHttpFailure(upstream.status, detail);
      reference = reportAppError(new Error('AI provider request failed.'), { feature: 'ai', operation: 'chat', stage: 'provider', status: upstream.status, errorCode: failure.code, reason: failure.type });
    }
    const hasImage = body.messages?.some((message) => Array.isArray(message.content) && message.content.some((part) => part.type === 'input_image')) ?? false;
    const message = describeAiHttpError(upstream.status || 502, detail, { managed: resolved.access!.managed, hasImage });
    return Response.json({ error: `${message}${reference ? ` Reference: ${reference}.` : ''}` }, { status: upstream.status || 502 });
  }

  if (upstream.headers.get('x-voice-routing-capability-gap') === 'missing_capability') {
    reportCapabilityGap({ issueKind: 'missing_capability', area: 'voice_navigation' });
  }

  const responseHeaders = new Headers({
    'content-type': 'text/event-stream; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    connection: 'keep-alive',
  });
  for (const name of ['provider', 'outcome', 'fallback-reason', 'latency-ms', 'input-tokens', 'output-tokens']) {
    const value = upstream.headers.get(`x-voice-routing-${name}`);
    if (value && /^[A-Za-z0-9_.:-]{1,80}$/.test(value)) responseHeaders.set(`x-voice-routing-${name}`, value);
  }
  return new Response(sanitizeAiStream(upstream.body, reportCapabilityGap), {
    status: 200,
    headers: responseHeaders,
  });
}
