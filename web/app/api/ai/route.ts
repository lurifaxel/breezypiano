type ChatMessage = {
  role: 'user' | 'assistant';
  content: string;
};

type AiRequest = {
  apiKey?: string;
  messages?: ChatMessage[];
  context?: unknown;
};
import { createOpenAiStream } from '@/lib/ai-provider';

export async function POST(request: Request) {
  let body: AiRequest;
  try {
    body = (await request.json()) as AiRequest;
  } catch {
    return Response.json({ error: 'The AI request was not valid JSON.' }, { status: 400 });
  }

  const apiKey = body.apiKey?.trim();
  if (!apiKey) return Response.json({ error: 'Add an OpenAI API key in Settings first.' }, { status: 401 });
  if (!Array.isArray(body.messages) || !body.messages.length) {
    return Response.json({ error: 'At least one chat message is required.' }, { status: 400 });
  }

  const upstream = await createOpenAiStream({ apiKey, messages: body.messages, context: body.context ?? {} });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text();
    return Response.json({ error: detail || 'The AI provider rejected the request.' }, { status: upstream.status || 502 });
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
    },
  });
}
