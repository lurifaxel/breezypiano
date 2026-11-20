export type AiStreamEvent = Record<string, unknown>;

export const addFunctionCallAlias = (
  aliases: Map<string, string>,
  item: { id?: string; call_id?: string },
) => {
  if (item.id && item.call_id) aliases.set(item.id, item.call_id);
};

export const canonicalFunctionCallId = (id: string | undefined, aliases: Map<string, string>) =>
  id ? aliases.get(id) ?? id : undefined;

export type AiStreamFailure = { code?: string; type?: string; status?: string };
export type AiHttpFailure = { status: number; type?: string; code?: string; param?: string };

const asErrorObject = (value: unknown): Record<string, unknown> | null => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
};

export const describeAiHttpFailure = (status: number, body: string): AiHttpFailure => {
  const failure: AiHttpFailure = { status };
  try {
    let current: unknown = JSON.parse(body);
    for (let depth = 0; depth < 3; depth += 1) {
      const error = asErrorObject(current);
      if (!error) break;
      if (typeof error.type === 'string') failure.type = error.type;
      if (typeof error.code === 'string') failure.code = error.code;
      if (typeof error.param === 'string') failure.param = error.param;
      if (!('error' in error)) break;
      current = typeof error.error === 'string' ? JSON.parse(error.error) : error.error;
    }
  } catch { /* Provider responses can be plain text. */ }
  return failure;
};

export type AiHttpError = Error & { status: number; code: string; type?: string };

// Keep route/provider text out of Error.message so diagnostics capture only generic text.
const aiHttpErrorMessages = new WeakMap<Error, string>();

export const createAiHttpError = (status: number, body: string): AiHttpError => {
  const failure = describeAiHttpFailure(status, body);
  let userMessage: string | undefined;
  try {
    const payload = JSON.parse(body) as { error?: unknown };
    if (typeof payload.error === 'string') userMessage = payload.error;
  } catch { /* Use the generic message for non-JSON provider responses. */ }
  const error = new Error('The AI request failed.') as AiHttpError;
  error.status = failure.status;
  error.code = failure.code ?? `http_${failure.status}`;
  if (failure.type) error.type = failure.type;
  if (userMessage !== undefined) aiHttpErrorMessages.set(error, userMessage);
  return error;
};

export const getAiHttpErrorUserMessage = (error: unknown): string | undefined =>
  error instanceof Error ? aiHttpErrorMessages.get(error) : undefined;

export const getAiResponseText = (event: AiStreamEvent, currentAnswer = ''): string => {
  if (currentAnswer) return currentAnswer;
  if (event.type === 'response.output_text.done' && typeof event.text === 'string') return event.text;
  if (event.type !== 'response.completed') return '';
  const response = event.response as { output?: Array<{ content?: Array<{ type?: string; text?: string }> }> } | undefined;
  return response?.output?.flatMap((item) => item.content ?? []).find((item) => item.type === 'output_text')?.text ?? '';
};

type AiErrorOptions = { managed?: boolean; hasImage?: boolean };

export const describeAiStreamFailure = (failure: AiStreamFailure, options: AiErrorOptions = {}) => {
  if (options.managed) return 'Breezy Piano managed AI access is temporarily unavailable. Please try again or contact support.';
  if (failure.code === 'insufficient_quota') return 'Your OpenAI key has no remaining quota. Replace it in Settings or resolve billing, then try again.';
  if (failure.code === 'invalid_api_key') return 'Your OpenAI key was rejected. Replace it in Settings, then try again.';
  if (failure.code === 'model_not_found') return 'The configured AI model is unavailable for this key. Replace the key or contact support.';
  if (failure.code === 'rate_limit_exceeded') return 'OpenAI is temporarily rate-limiting requests. Wait a moment, then try again.';
  if (failure.code === 'content_filter') return options.hasImage
    ? 'I could not complete that image request because it included text I cannot reproduce. Ask me to create the song from the chords only.'
    : 'I could not complete that request because the content was filtered. Try rephrasing it and send it again.';
  if (failure.type === 'incomplete') return 'The AI stopped before it finished. Try sending the request again with a shorter instruction.';
  return 'OpenAI could not complete this request. Please try again.';
};

export const describeAiEmptyResponse = (hasImage: boolean) => hasImage
  ? 'I could not get a useful answer from that image. Try a clearer image or tell me exactly what you want me to do with it.'
  : 'I could not get a useful answer. Try rephrasing your request and send it again.';

export const describeAiHttpError = (status: number, body: string, options: AiErrorOptions = {}) => {
  const failure = describeAiHttpFailure(status, body);
  return describeAiStreamFailure({ ...failure, status: String(failure.status) }, options);
};

export const getAiStreamFailure = (event: AiStreamEvent): AiStreamFailure | null => {
  if (event.type === 'response.incomplete') {
    const response = event.response as { incomplete_details?: { reason?: unknown } } | undefined;
    return { type: 'incomplete', code: typeof response?.incomplete_details?.reason === 'string' ? response.incomplete_details.reason : undefined };
  }
  if (event.type !== 'error' && event.type !== 'response.failed') return null;
  const response = event.response as { status?: unknown; error?: unknown } | undefined;
  const error = (event.error ?? response?.error) as { code?: unknown; type?: unknown } | undefined;
  const failure: AiStreamFailure = {};
  if (typeof error?.code === 'string') failure.code = error.code;
  if (typeof error?.type === 'string') failure.type = error.type;
  if (typeof response?.status === 'string') failure.status = response.status;
  return failure;
};

const sanitizeAiStreamEvent = (event: AiStreamEvent): AiStreamEvent => {
  const failure = getAiStreamFailure(event);
  if (!failure) return event;
  if (event.type === 'error') return { type: 'error', error: failure };
  return { type: 'response.failed', response: { status: failure.status ?? 'failed', error: { code: failure.code, type: failure.type } } };
};

export const sanitizeAiStream = (body: ReadableStream<Uint8Array>, onCapabilityGap?: (value: unknown) => void): ReadableStream<Uint8Array> => {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';
  const capabilityCalls = new Set<string>();
  const capabilityCallAliases = new Map<string, string>();
  const recordCapabilityCall = (event: AiStreamEvent) => {
    const item = event.item as { type?: string; name?: string; id?: string; call_id?: string } | undefined;
    const callId = item?.call_id ?? item?.id;
    if (item?.type === 'function_call' && item.name === 'report_capability_gap' && callId) {
      capabilityCalls.add(callId);
      if (item.id && item.call_id) capabilityCallAliases.set(item.id, item.call_id);
    }
  };
  const reportCapabilityCall = (event: AiStreamEvent) => {
    const eventCallId = typeof event.call_id === 'string' ? event.call_id : typeof event.item_id === 'string' ? event.item_id : '';
    const callId = capabilityCallAliases.get(eventCallId) ?? eventCallId;
    if (capabilityCalls.has(callId) && typeof event.arguments === 'string') {
      try { onCapabilityGap?.(JSON.parse(event.arguments)); } catch { /* malformed model output is not a report */ }
    }
  };
  const sanitizeFrame = (frame: string) => {
    const data = frame.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n').trim();
    if (!data || data === '[DONE]') return `${frame}\n\n`;
    try {
      const event = JSON.parse(data) as AiStreamEvent;
      if (event.type === 'response.output_item.added') recordCapabilityCall(event);
      if (event.type === 'response.function_call_arguments.done') reportCapabilityCall(event);
      return `data: ${JSON.stringify(sanitizeAiStreamEvent(event))}\n\n`;
    } catch {
      return `${frame}\n\n`;
    }
  };
  const transform = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      buffer += decoder.decode(chunk, { stream: true });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() ?? '';
      for (const frame of frames) controller.enqueue(encoder.encode(sanitizeFrame(frame)));
    },
    flush(controller) {
      if (buffer.trim()) controller.enqueue(encoder.encode(sanitizeFrame(buffer)));
    },
  });
  return body.pipeThrough(transform);
};

export const consumeSseBuffer = (buffer: string, flush = false): { events: AiStreamEvent[]; remainder: string; parseErrors: number } => {
  const lines = buffer.split(/\r?\n/);
  const hasCompleteTrailingLine = /\r?\n$/.test(buffer);
  const remainder = flush || hasCompleteTrailingLine ? '' : lines.pop() ?? '';
  const events: AiStreamEvent[] = [];
  let parseErrors = 0;
  let dataLines: string[] = [];

  const emit = () => {
    if (!dataLines.length) return;
    const data = dataLines.join('\n').trim();
    dataLines = [];
    if (!data) return;
    if (data === '[DONE]') { events.push({ type: '__done__' }); return; }
    try {
      const parsed = JSON.parse(data) as AiStreamEvent;
      if (parsed && typeof parsed === 'object') events.push(parsed);
    } catch {
      parseErrors += 1;
    }
  };

  for (const line of lines) {
    if (line.startsWith('data:')) dataLines.push(line.slice(5).trimStart());
    else if (!line.trim()) emit();
  }
  if (flush) emit();
  return { events, remainder, parseErrors };
};
