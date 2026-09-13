type TranscriptionResponse = { text?: unknown };

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: 'The transcription request was not valid form data.' }, { status: 400 });
  }

  const apiKeyValue = form.get('apiKey');
  const apiKey = typeof apiKeyValue === 'string' ? apiKeyValue.trim() : '';
  const file = form.get('file');
  if (!apiKey) return Response.json({ error: 'Add an OpenAI API key in Settings first.' }, { status: 401 });
  if (!(file instanceof File)) return Response.json({ error: 'An audio recording is required.' }, { status: 400 });

  const upstreamForm = new FormData();
  upstreamForm.set('file', file, file.name || 'dictation.webm');
  upstreamForm.set('model', 'gpt-4o-mini-transcribe');
  const upstream = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { authorization: `Bearer ${apiKey}` },
    body: upstreamForm,
  });
  if (!upstream.ok) {
    const detail = await upstream.text();
    return Response.json({ error: detail || 'The transcription provider rejected the request.' }, { status: upstream.status || 502 });
  }
  const payload = await upstream.json() as TranscriptionResponse;
  return Response.json({ text: typeof payload.text === 'string' ? payload.text : '' });
}
