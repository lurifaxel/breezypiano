import assert from 'node:assert/strict';
import test from 'node:test';
import { loadVoiceScenarios, materializeVoiceScenario, inspectVoiceScenario, validateVoiceManifest } from '../scripts/voice-scenarios.mjs';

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
  const scenarios = await loadVoiceScenarios();
  const ready = scenarios.find((scenario) => scenario.status === 'ready');
  await assert.rejects(materializeVoiceScenario({ ...ready, file: 'missing.wav', segments: undefined }), /ENOENT/);
  assert.throws(() => validateVoiceManifest({ schemaVersion: 1, scenarios: [{ ...ready, expected: { clips: [] }, sampleRate: 0 }] }), /sample/i);
  assert.throws(() => validateVoiceManifest({ schemaVersion: 1, scenarios: [{ ...ready, file: '../private.wav' }] }), /path/i);
  assert.throws(() => validateVoiceManifest({ schemaVersion: 1, scenarios: [{ ...ready, expected: { clips: [{ startMs: 100, endMs: 0 }] } }] }), /clip/i);
  const pending = scenarios.filter((scenario) => scenario.status === 'awaiting_recording');
  assert.ok(pending.some((scenario) => scenario.id === 'speech-with-piano'));
  assert.ok(pending.every((scenario) => scenario.recordingInstructions && scenario.expected.clips.length >= 0));
  await assert.rejects(materializeVoiceScenario(pending[0]), /awaiting_recording/);
});
