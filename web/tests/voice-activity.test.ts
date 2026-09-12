import assert from 'node:assert/strict';
import test from 'node:test';

import { canCaptureVoice, isVoiceActive } from '../lib/voice-activity.ts';

void test('AI-TRANSCRIBE-006: detects audio above the local activity threshold', () => {
  assert.equal(isVoiceActive(new Float32Array([0, 0.04, -0.04, 0.02])), true);
  assert.equal(isVoiceActive(new Float32Array([0, 0.001, -0.001, 0.002])), false);
});

void test('AI-TRANSCRIBE-007: suppresses voice capture while MIDI notes are held', () => {
  assert.equal(canCaptureVoice(true, true), false);
  assert.equal(canCaptureVoice(false, true), true);
});
