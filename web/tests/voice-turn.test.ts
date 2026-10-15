import assert from 'node:assert/strict';
import test from 'node:test';
import { appendVoiceDraftText, completeVoiceDictation, createOrderedVoiceResults, draftAfterMessageEdit, editTargetForSubmission, handleSongDeletionVoiceConfirmation, isActionableTranscriptionFailure, isVoiceConfirmationCurrent, isSupportedTranscriptionLanguage, isVoiceTurnBlocked, isVoiceTurnCurrent, isVoiceTurnReady, queuedTurnTarget, resolveComposerVoiceCommand, resolveQueuedVoiceCommand, shouldRestartVoiceRecognition, resumeIdleWaiters, shouldAutoSendPreservedDictation, shouldQueuePreservedDictation, voiceConfirmationIntent, voiceTranscriptForGeneration, waitForRequestIdle } from '../lib/voice-turn.ts';

void test('AI-CHAT-172: dictation keeps its chat row and becomes ready when transcription finishes', () => {
  const turns = [
    { id: 'voice-1', transcript: '', status: 'dictating' as const },
    { id: 'voice-2', transcript: 'Later request', status: undefined },
  ];
  const completed = completeVoiceDictation(turns, 'voice-1', 'Recognized words');
  assert.equal(completed[0]?.id, 'voice-1');
  assert.equal(completed[0]?.transcript, 'Recognized words');
  assert.equal(isVoiceTurnReady(completed[0]?.status), true);
  assert.equal(completed[1]?.id, 'voice-2');
  assert.equal(isVoiceTurnReady(turns[0]?.status), false);
});

void test('AI-TRANSCRIBE-052: answered speech is consumed and distinct remainders enter the queue', () => {
  assert.equal(shouldQueuePreservedDictation(true, 'same dictated request', 'same dictated request'), false);
  assert.equal(shouldQueuePreservedDictation(false, 'Open that song and explain this chord', 'explain this chord'), true);
  assert.equal(shouldQueuePreservedDictation(false, 'Explain this chord.', ' explain this chord '), false);
  assert.equal(shouldQueuePreservedDictation(false, 'some request', '  '), false);
});

void test('AI-TRANSCRIBE-009/032: preserved speech appends to the composer without losing existing text', () => {
  assert.equal(appendVoiceDraftText('existing draft', 'preserved words'), 'existing draft preserved words');
  assert.equal(appendVoiceDraftText('', ' preserved words '), 'preserved words');
  assert.equal(shouldAutoSendPreservedDictation(true, 'dictated words'), true);
  assert.equal(shouldAutoSendPreservedDictation(false, 'dictated words'), false);
  assert.equal(shouldAutoSendPreservedDictation(true, ' '), false);
});

void test('AI-CHAT-167: voice turns do not target or complete an active message edit', () => {
  assert.equal(editTargetForSubmission('message-1', true), null);
  assert.equal(editTargetForSubmission('message-1', false), 'message-1');
});

void test('AI-TRANSCRIBE-024: only supported two-letter transcription language tags are sent', () => {
  assert.equal(isSupportedTranscriptionLanguage('en-US'), 'en');
  assert.equal(isSupportedTranscriptionLanguage('sv'), 'sv');
  assert.equal(isSupportedTranscriptionLanguage('fil-PH'), undefined);
  assert.equal(isSupportedTranscriptionLanguage('zh-Hans'), 'zh');
});

void test('AI-TRANSCRIBE-018: useful transcription recovery guidance survives client error handling', () => {
  assert.equal(isActionableTranscriptionFailure(401, 'Check your OpenAI API key and access in Settings.'), 'Check your OpenAI API key and access in Settings.');
  assert.equal(isActionableTranscriptionFailure(429, 'OpenAI transcription is unavailable. Check your quota or try again shortly.'), 'OpenAI transcription is unavailable. Check your quota or try again shortly.');
  assert.equal(isActionableTranscriptionFailure(undefined, undefined, 'NotAllowedError'), 'Allow microphone access in your browser settings, then try again.');
  assert.equal(isActionableTranscriptionFailure(undefined, undefined, 'NotFoundError'), 'No microphone was found. Connect a microphone, then try again.');
  assert.equal(isActionableTranscriptionFailure(502, 'provider internals'), undefined);
});

void test('AI-TRANSCRIBE-040: stopped or replaced browser recognition never restarts', () => {
  assert.equal(shouldRestartVoiceRecognition(true, true), true);
  assert.equal(shouldRestartVoiceRecognition(false, true), false);
  assert.equal(shouldRestartVoiceRecognition(true, false), false);
});

void test('AI-TRANSCRIBE-034: transcription results drain in clip capture order', () => {
  const ordered = createOrderedVoiceResults();
  assert.deepEqual(ordered.complete(1, 'second'), []);
  assert.deepEqual(ordered.complete(0, 'first'), ['first', 'second']);
  const orderedContexts = createOrderedVoiceResults<{ transcript: string; target: string }>();
  assert.deepEqual(orderedContexts.complete(1, { transcript: 'confirm', target: 'current' }), []);
  assert.deepEqual(orderedContexts.complete(0, { transcript: 'yes', target: 'old' }), [
    { transcript: 'yes', target: 'old' },
    { transcript: 'confirm', target: 'current' },
  ]);
  assert.deepEqual(ordered.complete(3, 'fourth'), []);
  assert.deepEqual(ordered.complete(2, ''), ['', 'fourth']);
});

void test('AI-CHAT-170: queued voice cancellation understands explicit English and Swedish requests', () => {
  assert.equal(resolveQueuedVoiceCommand('Cancel the latest queued message.'), 'latest');
  assert.equal(resolveQueuedVoiceCommand('Remove the next queued voice turn'), 'next');
  assert.equal(resolveQueuedVoiceCommand('Ta bort senaste köade meddelandet.'), 'latest');
  assert.equal(resolveQueuedVoiceCommand('Avbryt nästa väntande meddelande'), 'next');
  assert.equal(resolveQueuedVoiceCommand('Cancel my last message'), null);
});

void test('AI-CHAT-170: spoken cancellation cannot select its own dictation placeholder', () => {
  const queue = [{ id: 'earlier' }, { id: 'command', status: 'dictating' as const }];
  assert.equal(queuedTurnTarget(queue, 'latest', 'command')?.id, 'earlier');
  assert.equal(queuedTurnTarget(queue, 'next', 'command')?.id, 'earlier');
  assert.equal(queuedTurnTarget([{ id: 'command' }], 'latest', 'command'), undefined);
});

void test('AI-CHAT-171: exact spoken composer commands stop or submit without matching ordinary dictation', () => {
  assert.equal(resolveComposerVoiceCommand('Stop AI.'), 'stop');
  assert.equal(resolveComposerVoiceCommand('Send the message!'), 'send');
  assert.equal(resolveComposerVoiceCommand('stop singing'), null);
  assert.equal(resolveComposerVoiceCommand('send me a message'), null);
});

void test('AI-TRANSCRIBE-033: queued voice turns wait while an action confirmation is pending', async () => {
  const busy = false;
  let pendingAction = true;
  const waiters: Array<() => void> = [];
  let completed = false;
  const waiting = waitForRequestIdle(() => isVoiceTurnBlocked(busy, pendingAction), (resume) => waiters.push(resume)).then(() => { completed = true; });
  await Promise.resolve();
  assert.equal(completed, false);
  pendingAction = false;
  waiters.splice(0).forEach((resume) => resume());
  await waiting;
  assert.equal(completed, true);
});

void test('AI-CHAT-173: queued typed turns remain blocked while dictation is active', () => {
  assert.equal(isVoiceTurnBlocked(false, false, true), true);
  assert.equal(isVoiceTurnBlocked(false, false), false);
});

void test('AI-CHAT-175: queued voice turns resume when a request ends while listening continues', async () => {
  let busy = true;
  const listening = true;
  let resumed = false;
  const waiters: Array<() => void> = [];
  const waiting = waitForRequestIdle(() => isVoiceTurnBlocked(busy, false), (resume) => waiters.push(resume)).then(() => { resumed = true; });
  busy = false;
  resumeIdleWaiters(busy, false, waiters);
  await waiting;
  assert.equal(listening, true);
  assert.equal(resumed, true);
});

void test('SONG-DELETE-003: transcription confirms only the same action that was pending at capture', () => {
  const action = { type: 'delete_song', songId: 'song-1' };
  const target = { songId: 'song-1' };
  assert.equal(isVoiceConfirmationCurrent(action, action, target, target), true);
  assert.equal(isVoiceConfirmationCurrent(null, action, null, target), false);
  assert.equal(isVoiceConfirmationCurrent(action, action, target, { songId: 'song-2' }), false);
});

void test('SONG-DELETE-003: spoken confirmation accepts clear commands and isolates a pending deletion', () => {
  assert.equal(voiceConfirmationIntent('Yes, please.'), 'confirm');
  assert.equal(voiceConfirmationIntent('Confirm'), 'confirm');
  assert.equal(voiceConfirmationIntent('Delete song'), 'confirm');
  assert.equal(voiceConfirmationIntent('Delete section.'), 'confirm');
  assert.equal(voiceConfirmationIntent('go ahead'), 'confirm');
  assert.equal(voiceConfirmationIntent('No thanks.'), 'cancel');
  assert.equal(voiceConfirmationIntent('keep it'), 'cancel');
  assert.equal(voiceConfirmationIntent('Yes, delete the song now'), null);
  let confirmed = 0;
  let cancelled = 0;
  assert.equal(handleSongDeletionVoiceConfirmation('delete_song', 'yes', () => { confirmed += 1; }, () => { cancelled += 1; }), true);
  assert.equal(handleSongDeletionVoiceConfirmation('delete_section', 'cancel', () => { confirmed += 1; }, () => { cancelled += 1; }), true);
  assert.equal(handleSongDeletionVoiceConfirmation('delete_song', 'delete section', () => { confirmed += 1; }, () => { cancelled += 1; }), true);
  assert.equal(handleSongDeletionVoiceConfirmation('delete_section', 'delete song', () => { confirmed += 1; }, () => { cancelled += 1; }), true);
  assert.equal(handleSongDeletionVoiceConfirmation('delete_song', 'change the tempo', () => { confirmed += 1; }, () => { cancelled += 1; }), true);
  assert.deepEqual([confirmed, cancelled], [1, 1]);
  assert.equal(handleSongDeletionVoiceConfirmation('edit_song_chord', 'yes', () => { confirmed += 1; }, () => { cancelled += 1; }), false);
  assert.deepEqual([confirmed, cancelled], [1, 1]);
});

void test('AI-TRANSCRIBE-036: resetting a chat cancels queued turns and releases waiting voice processing', async () => {
  let busy = true;
  let generation = 4;
  const queuedGeneration = generation;
  const waiters: Array<() => void> = [];
  let sent = false;
  const waiting = waitForRequestIdle(() => isVoiceTurnBlocked(busy, false), (resume) => waiters.push(resume));
  await Promise.resolve();
  generation += 1;
  busy = false;
  resumeIdleWaiters(busy, false, waiters);
  await waiting;
  if (isVoiceTurnCurrent(queuedGeneration, generation)) sent = true;
  assert.equal(sent, false);
  assert.equal(waiters.length, 0);
});

void test('AI-TRANSCRIBE-039: transcripts from clips started before a chat switch are discarded', () => {
  assert.equal(voiceTranscriptForGeneration(4, 5, 'open the first song'), null);
  assert.equal(voiceTranscriptForGeneration(5, 5, 'open the first song'), 'open the first song');
});

void test('AI-CHAT-167: voice received during inline editing is appended after the composer draft is restored', () => {
  assert.equal(draftAfterMessageEdit('existing draft', 'spoken request'), 'existing draft spoken request');
});
