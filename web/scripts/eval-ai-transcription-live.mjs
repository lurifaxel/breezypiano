import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { transcriptionErrorRates } from '../lib/ai-transcription-provider.ts';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)), 'evals/transcription');
const manifest = JSON.parse(await readFile(resolve(root, 'manifest.json'), 'utf8'));
const runs = Number(process.env.TRANSCRIPTION_EVAL_RUNS ?? 3);
if (!Number.isInteger(runs) || runs < 1 || runs > 10) throw new Error('AI-EVAL-TRANSCRIBE-001: TRANSCRIPTION_EVAL_RUNS must be an integer from 1 to 10.');
const providers = [
  { id: 'openai', model: 'gpt-4o-mini-transcribe', key: process.env.OPENAI_API_KEY, url: 'https://api.openai.com/v1/audio/transcriptions' },
  { id: 'voxtral', model: 'voxtral-mini-transcribe-3-0', key: process.env.MISTRAL_API_KEY, url: 'https://api.mistral.ai/v1/audio/transcriptions' },
];
for (const provider of providers) if (!provider.key) throw new Error(`AI-EVAL-TRANSCRIBE-001: set ${provider.id === 'openai' ? 'OPENAI_API_KEY' : 'MISTRAL_API_KEY'} to compare both providers.`);

const results = [];
for (const sample of manifest.samples) {
  const audio = await readFile(resolve(root, sample.file));
  for (const provider of providers) {
    for (let run = 1; run <= runs; run += 1) {
      const form = new FormData();
      form.set('file', new File([audio], `${sample.id}.wav`, { type: 'audio/wav' }));
      form.set('model', provider.model);
      form.set('language', sample.language);
      const startedAt = performance.now();
      const response = await fetch(provider.url, {
        method: 'POST',
        headers: { authorization: `Bearer ${provider.key}` },
        body: form,
        signal: AbortSignal.timeout(60_000),
      });
      const elapsedMs = Math.round(performance.now() - startedAt);
      const payload = await response.json();
      if (!response.ok) throw new Error(`AI-EVAL-TRANSCRIBE-001: ${provider.id} returned HTTP ${response.status} for ${sample.id}.`);
      if (typeof payload.text !== 'string') throw new Error(`AI-EVAL-TRANSCRIBE-001: ${provider.id} returned no transcript for ${sample.id}.`);
      results.push({ sample: sample.id, language: sample.language, provider: provider.id, run, elapsedMs,
        ...transcriptionErrorRates(sample.reference, payload.text) });
    }
  }
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
};
const summary = providers.map((provider) => {
  const rows = results.filter((row) => row.provider === provider.id);
  return {
    provider: provider.id,
    model: provider.model,
    medianLatencyMs: median(rows.map(({ elapsedMs }) => elapsedMs)),
    averageWer: rows.reduce((sum, { wer }) => sum + wer, 0) / rows.length,
    averageCer: rows.reduce((sum, { cer }) => sum + cer, 0) / rows.length,
    samples: manifest.samples.length,
    runsPerSample: runs,
  };
});
console.log(JSON.stringify({ dataset: manifest.source, results, summary }, null, 2));
