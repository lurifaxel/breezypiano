import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseVoiceRecordingFormat } from '../lib/voice-recording.ts';

void test('AI-TRANSCRIBE-005: chooses a supported recording MIME type and matching extension', () => {
  assert.deepEqual(chooseVoiceRecordingFormat((type) => type.startsWith('audio/ogg')), {
    mimeType: 'audio/ogg;codecs=opus',
    extension: 'ogg',
  });
});

void test('AI-TRANSCRIBE-005: falls back to WebM when the browser reports no preferred type', () => {
  assert.deepEqual(chooseVoiceRecordingFormat(() => false), {
    mimeType: '',
    extension: 'webm',
  });
});
