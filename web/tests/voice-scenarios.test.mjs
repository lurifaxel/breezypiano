import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, copyFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { loadVoiceScenarios, materializeVoiceScenario, inspectVoiceScenario, validateVoiceManifest } from '../scripts/voice-scenarios.mjs';

void test('AI-TRANSCRIBE-047: private recordings become runnable locally without entering Git or breaking clean checkouts', async () => {
  const directory = await mkdtemp(resolve(tmpdir(), 'voice-private-'));
  try {
    const missing = await loadVoiceScenarios({ recordingDirectory: directory });
    assert.equal(missing.find(({ id }) => id === 'speech-with-piano').status, 'awaiting_recording');
    await copyFile(new URL('./fixtures/voice-activity/speech_short_phrase.wav', import.meta.url), resolve(directory, 'speech_with_piano.wav'));
    const available = await loadVoiceScenarios({ recordingDirectory: directory });
    const piano = available.find(({ id }) => id === 'speech-with-piano');
    assert.equal(piano.status, 'ready');
    assert.equal(piano.localOnly, true);
    assert.ok((await materializeVoiceScenario(piano)).samples.length > 0);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

void test('AI-TRANSCRIBE-048: reviewed private transcript labels match browser transcript fixtures', async () => {
  const scenarios = await loadVoiceScenarios();
  for (const id of ['nearby-conversation', 'speech-with-piano']) {
    const scenario = scenarios.find((entry) => entry.id === id);
    assert.ok(Array.isArray(scenario.referenceTranscripts) && scenario.referenceTranscripts.length > 0, `${id}: missing reviewed transcript`);
    assert.deepEqual(scenario.mockTranscripts, scenario.referenceTranscripts, `${id}: browser transcript differs from reviewed transcript`);
  }
});

void test('AI-TRANSCRIBE-044/045: shared audio scenarios validate actual detector and segmenter boundaries', async () => {
  const scenarios = await loadVoiceScenarios();
  const ready = scenarios.filter((scenario) => scenario.status === 'ready');
  assert.ok(ready.length >= 10);
  for (const scenario of ready) {
    const audio = await materializeVoiceScenario(scenario);
    const clips = inspectVoiceScenario(audio);
    assert.equal(clips.length, scenario.expected.clips.length, scenario.id);
    for (const [index, expected] of scenario.expected.clips.entries()) {
      const clip = clips[index];
      assert.equal(clip.reason, expected.reason, scenario.id);
      assert.ok(Math.abs(clip.startMs - expected.startMs) <= expected.toleranceMs, `${scenario.id}: onset ${clip.startMs}`);
      assert.ok(Math.abs(clip.endMs - expected.endMs) <= expected.toleranceMs, `${scenario.id}: end ${clip.endMs}`);
    }
  }
});

void test('AI-TRANSCRIBE-044/047: missing and malformed fixtures fail, pending recordings remain explicit', async () => {
  const scenarios = await loadVoiceScenarios({ recordingDirectory: '/missing-private-voice-fixtures' });
  const ready = scenarios.find((scenario) => scenario.status === 'ready');
  await assert.rejects(materializeVoiceScenario({ ...ready, file: 'missing.wav', segments: undefined }), /ENOENT/);
  assert.throws(() => validateVoiceManifest({ schemaVersion: 1, scenarios: [{ ...ready, expected: { clips: [] }, sampleRate: 0 }] }), /sample/i);
  assert.throws(() => validateVoiceManifest({ schemaVersion: 1, scenarios: [{ ...ready, file: '../private.wav' }] }), /path/i);
  assert.throws(() => validateVoiceManifest({ schemaVersion: 1, scenarios: [{ ...ready, expected: { clips: [{ startMs: 100, endMs: 0 }] } }] }), /clip/i);
  assert.doesNotThrow(() => validateVoiceManifest({ schemaVersion: 1, scenarios: [{
    ...scenarios.find(({ id }) => id === 'short-speech'), mockTranscripts: ['Unrelated conversation'],
    expected: { clips: [{ startMs: 100, endMs: 500, toleranceMs: 100, reason: 'silence' }], actions: [], decision: 'discarded_noise' },
  }] }));
  assert.doesNotThrow(() => validateVoiceManifest({ schemaVersion: 1, scenarios: [{
    ...scenarios.find(({ id }) => id === 'short-speech'), mockTranscripts: [''],
    expected: { clips: [{ startMs: 100, endMs: 500, toleranceMs: 100, reason: 'silence' }], actions: [] },
  }] }));
  const pending = scenarios.filter((scenario) => scenario.status === 'awaiting_recording');
  assert.ok(pending.some((scenario) => scenario.id === 'speech-with-piano'));
  assert.ok(pending.every((scenario) => scenario.recordingInstructions && scenario.expected.clips.length >= 0));
  await assert.rejects(materializeVoiceScenario(pending[0]), /awaiting_recording/);
});
