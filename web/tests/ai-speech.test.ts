import assert from 'node:assert/strict';
import test from 'node:test';
import { splitSpeechSentences } from '../lib/ai-speech.ts';

void test('AI-VOICE-002: emits complete sentences while retaining incomplete text', () => {
  assert.deepEqual(splitSpeechSentences('First answer. Second answer'), {
    sentences: ['First answer.'],
    remainder: 'Second answer',
  });
});

void test('AI-VOICE-002: keeps punctuation attached to each spoken sentence', () => {
  assert.deepEqual(splitSpeechSentences('Really? Yes! Great'), {
    sentences: ['Really?', 'Yes!'],
    remainder: 'Great',
  });
});
