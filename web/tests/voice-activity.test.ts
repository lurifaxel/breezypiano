import assert from 'node:assert/strict';
import test from 'node:test';

import { canCaptureVoice, isOpenAiTranscriptionEnabled, isVoiceActive } from '../lib/voice-activity.ts';

void test('SETTINGS-16/AI-TRANSCRIBE-001: OpenAI transcription defaults on unless explicitly disabled', () => {
  assert.equal(isOpenAiTranscriptionEnabled(undefined), true);
  assert.equal(isOpenAiTranscriptionEnabled(true), true);
  assert.equal(isOpenAiTranscriptionEnabled(false), false);
});

void test('AI-TRANSCRIBE-006: detects audio above the local activity threshold', () => {
  assert.equal(isVoiceActive(new Float32Array([0, 0.04, -0.04, 0.02])), true);
  assert.equal(
    isVoiceActive(new Float32Array([0, 0.001, -0.001, 0.002])),
    false,
  );
});

void test('AI-TRANSCRIBE-007: allows speech capture while MIDI notes are held', () => {
  assert.equal(canCaptureVoice(true, true), true);
  assert.equal(canCaptureVoice(false, true), true);
});

void test('AI-TRANSCRIBE-009: auto-send accepts a dictated draft after a safe minimum', async () => {
  const { canAutoSendDraft, AUTO_SEND_SILENCE_MS } =
    await import('../lib/voice-turn.ts');
  assert.equal(canAutoSendDraft(''), false);
  assert.equal(canAutoSendDraft('a'), false);
  assert.equal(canAutoSendDraft('Hi'), true);
  assert.equal(AUTO_SEND_SILENCE_MS, 1200);
});

void test('AI-CHAT-149/150: recovered and queued voice text appends without replacing the current draft', async () => {
  const { appendVoiceDraftText } = await import('../lib/voice-turn.ts');
  assert.equal(appendVoiceDraftText('Next question', 'Earlier request'), 'Next question Earlier request');
  assert.equal(appendVoiceDraftText('', 'Queued speech'), 'Queued speech');
});
