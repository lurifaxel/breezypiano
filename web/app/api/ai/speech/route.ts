type SpeechRequest = { apiKey?: string; text?: string };

export async function POST(request: Request) {
  let body: SpeechRequest;
  try {
    body = (await request.json()) as SpeechRequest;
  } catch {
    return Response.json({ error: 'The speech request was not valid JSON.' }, { status: 400 });
  }

  const apiKey = body.apiKey?.trim();
  const text = body.text?.trim();
  if (!apiKey) return Response.json({ error: 'Add an OpenAI API key in Settings first.' }, { status: 401 });
  if (!text) return Response.json({ error: 'Speech text is required.' }, { status: 400 });

  const upstream = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'tts-1', voice: 'alloy', input: text, response_format: 'mp3', speed: 2 }),
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text();
    return Response.json({ error: detail || 'The speech provider rejected the request.' }, { status: upstream.status || 502 });
  }

  return new Response(upstream.body, {
    status: 200,
    headers: { 'content-type': upstream.headers.get('content-type') ?? 'audio/mpeg', 'cache-control': 'no-store' },
  });
}
