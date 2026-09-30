import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { canCaptureVoice, createVoiceActivityDetector, getMicInputLevel, isOpenAiTranscriptionEnabled, isVoiceActive } from '../lib/voice-activity.ts';

const readPcm16Wav = async (name: string) => {
  const file = await readFile(new URL(`./fixtures/voice-activity/${name}`, import.meta.url));
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  const readText = (start: number, end: number) => new TextDecoder().decode(file.subarray(start, end));
  assert.equal(readText(0, 4), 'RIFF');
  let offset = 12;
  while (offset + 8 <= file.length) {
    const chunkName = readText(offset, offset + 4);
    const chunkLength = view.getUint32(offset + 4, true);
    if (chunkName === 'data') {
      const samples = new Float32Array(chunkLength / 2);
      for (let index = 0; index < samples.length; index += 1) {
        samples[index] = view.getInt16(offset + 8 + index * 2, true) / 32768;
      }
      return samples;
    }
    offset += 8 + chunkLength + (chunkLength % 2);
  }
  throw new Error(`WAV data chunk missing: ${name}`);
};

const hasActiveFrame = (samples: Float32Array) => {
  const detector = createVoiceActivityDetector();
  const frameSize = 320;
  for (let offset = 0; offset < samples.length; offset += frameSize) {
    if (detector.isSpeech(samples.subarray(offset, Math.min(offset + frameSize, samples.length)))) return true;
  }
  return false;
};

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

void test('AI-CHAT-160: microphone input level maps raw RMS to a bounded fill', () => {
  assert.equal(getMicInputLevel(new Float32Array(16)), 0);
  assert.equal(getMicInputLevel(new Float32Array(16).fill(0.04)), 0.5);
  assert.equal(getMicInputLevel(new Float32Array(16).fill(0.16)), 1);
});

void test('AI-TRANSCRIBE-019: recordings distinguish quiet room from normal and short speech', async () => {
  const [quietRoom, normalSpeech, shortPhrase] = await Promise.all([
    readPcm16Wav('quiet_room.wav'),
    readPcm16Wav('speech_normal.wav'),
    readPcm16Wav('speech_short_phrase.wav'),
  ]);
  assert.equal(hasActiveFrame(quietRoom), false, 'quiet-room recording must not start dictation');
  assert.equal(hasActiveFrame(normalSpeech), true, 'normal speech recording must start dictation');
  assert.equal(hasActiveFrame(shortPhrase), true, 'short phrase recording must start dictation');
});

void test('AI-TRANSCRIBE-026: nearby gaming and laughter do not start dictation', async () => {
  const [backgroundGaming, backgroundLaughter] = await Promise.all([
    readPcm16Wav('background_gaming.wav'),
    readPcm16Wav('background_laughter.wav'),
  ]);
  assert.equal(hasActiveFrame(backgroundGaming), false, 'background gaming recording must not start dictation');
  assert.equal(hasActiveFrame(backgroundLaughter), false, 'background laughter recording must not start dictation');
});

void test('AI-TRANSCRIBE-020: captures clear speech during noise calibration', () => {
  const detector = createVoiceActivityDetector();
  assert.equal(detector.isSpeech(new Float32Array(1024).fill(0.04)), true);
});

void test('AI-CHAT-162: detects a speech candidate before ordinary speech starts recording', () => {
  const detector = createVoiceActivityDetector(16_000);
  for (let frame = 0; frame < 6; frame += 1) {
    assert.equal(detector.isSpeech(new Float32Array(320)), false);
    assert.equal(detector.speechCandidate, false);
  }
  const speechFrame = new Float32Array(320).fill(0.003);
  assert.equal(detector.isSpeech(speechFrame), false);
  assert.equal(detector.speechCandidate, true);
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

void test('AI-CHAT-151: voice routing waits until the active chat request finishes', async () => {
  const { waitForRequestIdle } = await import('../lib/voice-turn.ts');
  let busy = true;
  const waiters: Array<() => void> = [];
  let resumed = false;
  const waiting = waitForRequestIdle(() => busy, (resume) => waiters.push(resume)).then(() => { resumed = true; });
  await Promise.resolve();
  assert.equal(resumed, false);
  busy = false;
  waiters.splice(0).forEach((resume) => resume());
  await waiting;
  assert.equal(resumed, true);
});

void test('AI-TRANSCRIBE-021: mixed voice outcomes retain dictated text and a requested reply', async () => {
  const { hasVoiceReplyOutput, preservedDictationFromCalls } = await import('../lib/voice-turn.ts');
  assert.equal(preservedDictationFromCalls([{ name: 'preserve_dictation', arguments: '{"text":"and explain why"}' }]), 'and explain why');
  assert.equal(hasVoiceReplyOutput('Here is why.', 0, false), true);
});

void test('AI-CHAT-153: failed app actions expose their specific reason', async () => {
  const { actionFailureMessage } = await import('../lib/voice-turn.ts');
  assert.equal(actionFailureMessage({ ok: false, error: 'Song not found.' }, 'Generic failure.'), 'Song not found.');
  assert.equal(actionFailureMessage({ ok: false }, 'Generic failure.'), 'Generic failure.');
});
