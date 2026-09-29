import assert from 'node:assert/strict';
import test from 'node:test';
import { aiActionSpeech, shouldSpeakAiResponse, splitSpeechSentences } from '../lib/ai-speech.ts';

void test('AI-VOICE-010: speaks textual replies produced from continuous dictation', () => {
  assert.equal(shouldSpeakAiResponse(true, 'A spoken reply.'), true);
  assert.equal(shouldSpeakAiResponse(true, '  '), false);
  assert.equal(shouldSpeakAiResponse(false, 'A spoken reply.'), false);
});

void test('AI-VOICE-011: speaks action outcomes only when no spoken reply covers them', () => {
  assert.equal(aiActionSpeech(true, 'Done: Opened the song.'), 'Done: Opened the song.');
  assert.equal(aiActionSpeech(true, 'Could not open the song.'), 'Could not open the song.');
  assert.equal(aiActionSpeech(true, 'Done: Opened the song.', 'Here is the song.'), '');
  assert.equal(aiActionSpeech(false, 'Done: Opened the song.'), '');
});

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
