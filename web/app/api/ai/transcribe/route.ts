import { createAiTranscription } from '../../../../lib/ai-provider.ts';
import { resolveAiAccess } from '../../../../lib/server-ai-access.ts';
import { reportAppError } from '../../../../lib/app-diagnostics.ts';

const json = (body: { text: string } | { error: string }, status = 200) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function POST(request: Request) {
  let body: FormData;
  try { body = await request.formData(); }
  catch { return json({ error: 'Send a microphone recording.' }, 400); }
  const key = body.get('apiKey');
  const audio = body.get('file');
  const language = body.get('language');
  const providerValue = body.get('provider');
  if (providerValue !== null && (typeof providerValue !== 'string' || !['openai', 'voxtral'].includes(providerValue))) return json({ error: 'Choose a supported transcription provider.' }, 400);
  const provider = providerValue === 'voxtral' ? 'voxtral' : 'openai';
  if (language !== null && (typeof language !== 'string' || !/^[a-z]{2}$/i.test(language))) return json({ error: 'Choose a valid transcription language.' }, 400);
  if (!(audio instanceof File) || !audio.size) return json({ error: 'The recording was empty. Please try again.' }, 400);
  if (audio.size > 25_000_000) return json({ error: 'The recording is too large. Please record a shorter message.' }, 413);
  if (!['audio/webm', 'audio/mp4', 'audio/wav'].includes(audio.type.split(';')[0])) return json({ error: 'This recording format is not supported.' }, 400);
  const apiKey = provider === 'voxtral' && typeof key === 'string' ? key.trim() : undefined;
  if (provider === 'voxtral' && !apiKey) return json({ error: 'Add a Mistral API key in Settings to use Voxtral transcription.' }, 401);
  const resolved = provider === 'openai' ? await resolveAiAccess(request, typeof key === 'string' ? key : undefined) : null;
  if (resolved?.error) return resolved.error;
  try {
    const response = await createAiTranscription(apiKey ?? resolved!.access!.apiKey, audio, request.signal, typeof language === 'string' ? language.toLowerCase() : undefined, provider);
    if (!response.ok) {
      const providerName = provider === 'voxtral' ? 'Mistral' : 'OpenAI';
      if (response.status === 401 || response.status === 403) return json({ error: `Check your ${providerName} API key and access in Settings.` }, 401);
      if (response.status === 429) return json({ error: `${providerName} transcription is unavailable. Check your quota or try again shortly.` }, 429);
      const reference = response.status >= 500 ? reportAppError(new Error('Transcription provider request failed.'), { feature: 'ai', operation: 'transcription', stage: 'provider', status: response.status }) : undefined;
      return json({ error: `Transcription failed. Please try recording again.${reference ? ` Reference: ${reference}.` : ''}` }, 502);
    }
    const result = await response.json() as { text?: unknown };
    if (typeof result.text !== 'string' || !result.text.trim()) return json({ error: 'No speech was detected. Please try again.' }, 422);
    return json({ text: result.text.trim() });
  } catch (error) {
    const reference = reportAppError(error, { feature: 'ai', operation: 'transcription', stage: 'request' });
    return json({ error: `Could not reach transcription. Please try again.${reference ? ` Reference: ${reference}.` : ''}` }, 502);
  }
}
