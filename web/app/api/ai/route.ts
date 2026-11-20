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
import { createAiRequestFailureMetadata } from '../../../lib/ai-diagnostics.ts';
import { reportAppError, reportCapabilityGap } from '../../../lib/app-diagnostics.ts';

const isRecord = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const isMessage = (value: unknown): value is NonNullable<AiRequest['messages']>[number] => {
  if (!isRecord(value) || (value.role !== 'user' && value.role !== 'assistant')) return false;
  if (typeof value.content === 'string') return value.content.trim().length > 0;
  return Array.isArray(value.content) && value.content.length > 0 && value.content.every((part) =>
    isRecord(part) && ((part.type === 'input_text' && typeof part.text === 'string' && part.text.trim().length > 0)
      || (part.type === 'input_image' && typeof part.image_url === 'string' && part.image_url.trim().length > 0)));
};

const isToolOutput = (value: unknown): value is AiFunctionCall | AiFunctionCallOutput =>
  isRecord(value) && typeof value.call_id === 'string' && value.call_id.length > 0
  && (value.type === 'function_call'
    ? typeof value.name === 'string' && value.name.length > 0 && typeof value.arguments === 'string'
    : value.type === 'function_call_output' && typeof value.output === 'string');

const isAiRequest = (value: unknown): value is AiRequest => {
  if (!isRecord(value)) return false;
  if (value.apiKey !== undefined && typeof value.apiKey !== 'string') return false;
  if (value.latestUserText !== undefined && typeof value.latestUserText !== 'string') return false;
  if (value.previousResponseId !== undefined && typeof value.previousResponseId !== 'string') return false;
  const hasMessages = Array.isArray(value.messages) && value.messages.length > 0 && value.messages.every(isMessage);
  const hasToolOutputs = Array.isArray(value.toolOutputs) && value.toolOutputs.length > 0 && value.toolOutputs.every(isToolOutput);
  if (value.messages !== undefined && (!Array.isArray(value.messages) || !value.messages.every(isMessage))) return false;
  if (value.toolOutputs !== undefined && (!Array.isArray(value.toolOutputs) || !value.toolOutputs.every(isToolOutput))) return false;
  return hasMessages || hasToolOutputs;
};

const providerFailureResponse = async (upstream: Response, body: AiRequest, managed: boolean) => {
  const detail = await upstream.text();
  const failure = describeAiHttpFailure(upstream.status, detail);
  const metadata = createAiRequestFailureMetadata(failure);
  const reference = upstream.status >= 500
    ? reportAppError(new Error('AI provider request failed.'), { feature: 'ai', operation: 'chat', stage: 'provider', status: upstream.status, errorCode: failure.code, reason: failure.type })
    : undefined;
  const hasImage = body.messages?.some((message) => Array.isArray(message.content) && message.content.some((part) => part.type === 'input_image')) ?? false;
  const message = describeAiHttpError(upstream.status || 502, detail, { managed, hasImage });
  return Response.json({ error: `${message}${reference ? ` Reference: ${reference}.` : ''}`, code: metadata.errorCode, type: metadata.errorType }, { status: upstream.status || 502 });
};

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: 'The AI request was not valid JSON.' }, { status: 400 });
  }

  if (!isAiRequest(body)) {
    return Response.json({ error: 'The AI chat request is invalid.' }, { status: 400 });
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
    return providerFailureResponse(upstream, body, resolved.access!.managed);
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
