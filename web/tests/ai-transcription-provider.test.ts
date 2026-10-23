import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveTranscriptionProvider, transcriptionErrorRates } from '../lib/ai-transcription-provider.ts';

void test('AI-TRANSCRIBE-054: recognizes all transcription providers and preserves legacy settings', () => {
  assert.equal(resolveTranscriptionProvider('openai'), 'openai');
  assert.equal(resolveTranscriptionProvider('voxtral'), 'voxtral');
  assert.equal(resolveTranscriptionProvider('browser'), 'browser');
  assert.equal(resolveTranscriptionProvider(undefined), 'openai');
  assert.equal(resolveTranscriptionProvider(undefined, false), 'browser');
  assert.equal(resolveTranscriptionProvider('unsupported'), 'openai');
});

void test('AI-EVAL-TRANSCRIBE-001: computes normalized word and character error rates', () => {
  assert.deepEqual(transcriptionErrorRates('Play C major', 'play C major.'), { wer: 0, cer: 0 });
  assert.deepEqual(transcriptionErrorRates('Sätt på musik', 'sätt på piano'), { wer: 1 / 3, cer: 5 / 11 });
});
