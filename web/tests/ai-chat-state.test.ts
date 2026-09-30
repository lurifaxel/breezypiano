import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateLegacyBrowserChats, persistableChats, appendVoiceCommandResult, createVoiceTranscript, createVoiceReply, editChatFromMessage, getChatContextMessages, getChatScrollTop, getVisibleChatMessages, getUnreferencedAttachmentIds, getVoiceChatExamples, hasAiResponseOutput, hideChatMessage, isChatAtBottom, isAttachmentUploadCurrent, isImagePreviewReady, orderAiChatParts, removeChat, renameChat, resetEditAttachmentState, resizeChatPane, shouldCommitAttachmentBatch, showVoiceMessageInChat, transcriptionRetryMessage, updateChatMessages, type ChatConversation, type ChatMessage } from '../lib/ai-chat.ts';
import { canAcceptAttachment, canSubmitChat, validateImageAttachment, type ChatAttachment } from '../lib/ai-attachments.ts';
import { transcriptionFailureLogContext } from '../lib/voice-activity.ts';

const messages: ChatMessage[] = [
  { id: 'u1', role: 'user', content: 'First' },
  { id: 'a1', role: 'assistant', content: 'Answer one' },
  { id: 'u2', role: 'user', content: 'Second' },
  { id: 'a2', role: 'assistant', content: 'Answer two' },
];

void test('SETTINGS-54: automatically created empty chats are not persisted as browser data', () => {
  const emptyChat = { id: 'empty', messages: [], ephemeral: true };
  const intentionallyEmptyChat = { id: 'saved-empty', messages: [] };
  const explicitDefaultChat = { id: 'account-empty', name: 'New AI chat', messages: [] };
  const conversation = { id: 'used', messages: [{ id: 'u1', role: 'user', content: 'Help me practice' }] };
  assert.deepEqual(persistableChats([emptyChat, intentionallyEmptyChat, explicitDefaultChat, conversation]), [intentionallyEmptyChat, explicitDefaultChat, conversation]);
  assert.deepEqual(persistableChats([explicitDefaultChat]), [explicitDefaultChat]);
});

void test('SETTINGS-54: legacy browser defaults migrate without marking account chats', () => {
  const legacy = { id: 'legacy', name: 'New AI chat', messages: [] };
  const [migrated] = migrateLegacyBrowserChats([legacy]);
  assert.equal(migrated?.ephemeral, true);
  assert.deepEqual(persistableChats([legacy]), [legacy]);
  assert.deepEqual(migrateLegacyBrowserChats([{ ...legacy, ephemeral: false }]), [{ ...legacy, ephemeral: false }]);
  assert.deepEqual(migrateLegacyBrowserChats([legacy, { id: 'other', name: 'Notes', messages: [] }]), [legacy, { id: 'other', name: 'Notes', messages: [] }]);
});

void test('AI-CHAT-070/071: emptying a placeholder message preserves the conversation', () => {
  const placeholder = { id: 'chat-1', name: 'New AI chat', messages: [], createdAt: 1, updatedAt: 1, ephemeral: true };
  const started = updateChatMessages([placeholder], 'chat-1', () => [{ id: 'u1', role: 'user', content: 'Practice' }]);
  const emptied = updateChatMessages(started, 'chat-1', () => []);
  assert.equal(persistableChats(emptied).length, 1);
  assert.equal(emptied[0]?.ephemeral, false);
});

void test('AI-TRANSCRIBE-016: visual-only voice responses become assistant chat messages', () => {
  const visual = { type: 'chord' as const, chord: 'C', description: 'C major', benefit: 'Practice harmony' };
  assert.deepEqual(createVoiceReply({ id: 'reply', content: '', visuals: [visual] }), {
    id: 'reply', role: 'assistant', content: '', visuals: [visual],
  });
  assert.equal(createVoiceReply({ id: 'empty', content: '' }), null);
  assert.equal(hasAiResponseOutput({ visuals: [visual] }), true);
  assert.equal(hasAiResponseOutput({ preservedDictation: 'keep this' }), true);
  assert.equal(hasAiResponseOutput({}), false);
});

void test('AI-CHAT-165 / AI-TRANSCRIBE-022/023/027/029: failed and actionable voice transcripts show while no-response speech stays hidden', () => {
  const voice = createVoiceTranscript('Open the first song', 'voice-1');
  const text = { id: 'text-1', role: 'user' as const, content: 'Explain this chord' };
  const command = showVoiceMessageInChat([text, voice], 'voice-1')[1];
  assert.deepEqual(voice, { id: 'voice-1', role: 'user', content: 'Open the first song', source: 'voice' });
  assert.deepEqual(getVisibleChatMessages([text, voice], false), [text]);
  assert.deepEqual(getVisibleChatMessages([text, voice], true), [text, voice]);
  const result = { id: 'result-1', role: 'assistant' as const, content: 'Done: Open songs.' };
  const withResult = appendVoiceCommandResult([text, voice], 'voice-1', result);
  assert.deepEqual(withResult, [text, command, result]);
  assert.deepEqual(getVisibleChatMessages(withResult, false), [text, command, result]);
  const spokenReply = createVoiceTranscript('Tell me some basic chord theory.', 'voice-reply');
  const shownReply = showVoiceMessageInChat([spokenReply], spokenReply.id);
  assert.deepEqual(getVisibleChatMessages(shownReply, false), shownReply);
  const noResponse = createVoiceTranscript('Unrelated background speech', 'voice-no-response');
  assert.deepEqual(getVisibleChatMessages([noResponse], false), []);
  assert.deepEqual(getChatContextMessages([text, voice, { ...voice, id: 'noise', excludedFromContext: true }]), [text, voice]);
});

void test('AI-TRANSCRIBE-028: transcription diagnostics separate local response reason from standard telemetry', () => {
  const contexts = transcriptionFailureLogContext({ stage: 'request', status: 422, audioBytes: 12_268, audioType: 'audio/webm;codecs=opus', durationMs: 1_420, errorName: 'Error', responseError: 'No speech was detected. Please try again.' });
  assert.deepEqual(contexts.standard, { provider: 'openai', stage: 'request', status: 422, audioBytes: 12_268, audioType: 'audio/webm;codecs=opus', durationMs: 1_420, errorName: 'Error' });
  assert.equal(contexts.local.responseError, 'No speech was detected. Please try again.');
});

void test('AI-CHAT-141: voice exercise choices follow rendered chat examples and exclude hidden messages', () => {
  assert.deepEqual(getVoiceChatExamples([
    { id: 'user', role: 'user', content: 'show me an exercise' },
    { id: 'first', role: 'assistant', content: '', visuals: [{ type: 'sequence', name: 'Finger warmup', notes: [{ pitch: 60, start: 0, duration: 100 }] }] },
    { id: 'hidden', role: 'assistant', content: '', hidden: true, visuals: [{ type: 'sequence', name: 'Hidden exercise', notes: [{ pitch: 60, start: 0, duration: 100 }] }] },
    { id: 'second', role: 'assistant', content: '', parts: [{ type: 'text', text: 'Try this' }, { type: 'visual', visual: { type: 'chord', chord: 'C', description: 'C major' } }] },
  ]), [
    { index: 0, label: 'Finger warmup' },
    { index: 1, label: 'C major' },
  ]);
});

void test('AI-CHAT-017/018/019: editing a message rewinds only the current chat', () => {
  assert.deepEqual(editChatFromMessage(messages, 'u2', 'Revised'), [
    messages[0],
    messages[1],
    { id: 'u2', role: 'user', content: 'Revised' },
  ]);
});

void test('AI-CHAT-031/032: removing the active chat opens a new empty chat', () => {
  const chats: ChatConversation[] = [
    { id: 'chat-1', name: 'One', messages, createdAt: 1, updatedAt: 2 },
    { id: 'chat-2', name: 'Two', messages: [], createdAt: 3, updatedAt: 3 },
  ];
  assert.deepEqual(removeChat(chats, 'chat-1'), {
    chats: [chats[1]],
    activeChatId: 'chat-2',
  });
});

void test('AI-CHAT-056: renaming a chat updates only the selected chat', () => {
  const chats: ChatConversation[] = [
    { id: 'chat-1', name: 'One', messages, createdAt: 1, updatedAt: 2 },
    { id: 'chat-2', name: 'Two', messages: [], createdAt: 3, updatedAt: 3 },
  ];
  assert.deepEqual(renameChat(chats, 'chat-2', 'Renamed'), [
    chats[0],
    { ...chats[1], name: 'Renamed' },
  ]);
});

void test('AI-CHAT-056: renaming an empty placeholder makes it persistent', () => {
  const placeholder = { id: 'chat-1', name: 'New AI chat', messages: [], createdAt: 1, updatedAt: 1, ephemeral: true };
  const [renamed] = renameChat([placeholder], 'chat-1', 'My blank notes');
  assert.deepEqual(persistableChats([renamed!]), [{ id: 'chat-1', name: 'My blank notes', messages: [], createdAt: 1, updatedAt: 1, ephemeral: false }]);
});

void test('AI-CHAT-039/040: resizing stops at the left navigation boundary', () => {
  assert.equal(resizeChatPane(1440, 256, 1200), 1168);
  assert.equal(resizeChatPane(1440, 256, 100), 360);
});

void test('AI-CHAT-147: restored chat widths fit the available viewport', () => {
  assert.equal(resizeChatPane(1024, 256, 1800), 752);
  assert.equal(resizeChatPane(700, 400, 1800), 284);
});

void test('AI-CHAT-154: chat scroll commands stay within the scrollable range', () => {
  const metrics = { scrollTop: 400, scrollHeight: 1200, clientHeight: 200 };
  assert.equal(getChatScrollTop('top', metrics), 0);
  assert.equal(getChatScrollTop('bottom', metrics), 1000);
  assert.equal(getChatScrollTop('up', metrics), 240);
  assert.equal(getChatScrollTop('down', metrics), 560);
  assert.equal(getChatScrollTop('up', { ...metrics, scrollTop: 0 }), 0);
  assert.equal(getChatScrollTop('down', { ...metrics, scrollTop: 1000 }), 1000);
});

void test('AI-TRANSCRIBE-018: transcription failures have a friendly retry message', () => {
  assert.equal(transcriptionRetryMessage, "I didn't quite catch that. Please try again.");
});

void test('AI-CHAT-051/052/157: detects whether the reader is still at the chat bottom', () => {
  assert.equal(isChatAtBottom(1000, 700, 300), true);
  assert.equal(isChatAtBottom(1000, 650, 300), false);
  assert.equal(isChatAtBottom(1000, 675, 300, 25), true);
});

void test('AI-CHAT-116/117: validates supported images and message limits', () => {
  const valid = validateImageAttachment({ name: 'chords.png', type: 'image/png', size: 1024 });
  assert.equal(valid.ok, true);
  assert.equal(validateImageAttachment({ name: 'vector.svg', type: 'image/svg+xml', size: 1024 }).ok, false);
  assert.equal(validateImageAttachment({ name: 'large.jpg', type: 'image/jpeg', size: 10 * 1024 * 1024 + 1 }).ok, false);
  assert.equal(canSubmitChat('', [valid.attachment!]), true);
  assert.equal(canSubmitChat('   ', []), false);
});

void test('AI-CHAT-080: editing preserves and replaces message attachments', () => {
  const first: ChatAttachment = { id: 'image-1', name: 'first.png', type: 'image/png', size: 10 };
  const second: ChatAttachment = { id: 'image-2', name: 'second.jpg', type: 'image/jpeg', size: 20 };
  const source: ChatMessage[] = [{ id: 'u1', role: 'user', content: 'Make a song', attachments: [first] }];
  assert.deepEqual(editChatFromMessage(source, 'u1', 'Make a jazz song', [second]), [{ id: 'u1', role: 'user', content: 'Make a jazz song', attachments: [second] }]);
});

void test('AI-CHAT-091: hiding an error preserves it in stored chat messages', () => {
  const source: ChatMessage[] = [{ id: 'a1', role: 'assistant', content: 'Request failed.', isError: true }];
  assert.deepEqual(hideChatMessage(source, 'a1'), [{ ...source[0], hidden: true }]);
});

void test('AI-CHAT-095: attachment limits include files already accepted in the current batch', () => {
  assert.equal(canAcceptAttachment(3, 0), true);
  assert.equal(canAcceptAttachment(3, 1), false);
  assert.equal(canAcceptAttachment(0, 4), false);
});

void test('AI-CHAT-096: upload cleanup protects referenced and current-chat blobs', () => {
  const referenced = [{ id: 'chat-1', name: 'One', messages: [{ id: 'u1', role: 'user' as const, content: 'failed', attachments: [{ id: 'kept', name: 'kept.png', type: 'image/png', size: 1 }] }], createdAt: 1, updatedAt: 1 }];
  assert.deepEqual(getUnreferencedAttachmentIds(['kept', 'draft'], referenced), ['draft']);
  assert.equal(isAttachmentUploadCurrent({ chatId: 'chat-1', editingMessageId: null }, { chatId: 'chat-1', editingMessageId: null }), true);
  assert.equal(isAttachmentUploadCurrent({ chatId: 'chat-1', editingMessageId: null }, { chatId: 'chat-2', editingMessageId: null }), false);
});

void test('AI-CHAT-103: stale upload batches are not committed', () => {
  const attachment: ChatAttachment = { id: 'image-1', name: 'chords.png', type: 'image/png', size: 1 };
  const origin = { chatId: 'chat-1', editingMessageId: null };
  assert.equal(shouldCommitAttachmentBatch(origin, origin, [attachment]), true);
  assert.equal(shouldCommitAttachmentBatch(origin, { chatId: 'chat-2', editingMessageId: null }, [attachment]), false);
});

void test('AI-CHAT-107: preview readiness never reuses a previous attachment source', () => {
  assert.equal(isImagePreviewReady('image-1', 'image-1', 'blob:image-1'), true);
  assert.equal(isImagePreviewReady('image-1', 'image-2', 'blob:image-1'), false);
  assert.equal(isImagePreviewReady('image-2', 'image-2', ''), false);
});

void test('AI-CHAT-108: chat reset clears deferred edit attachment deletions', () => {
  assert.deepEqual(resetEditAttachmentState({ original: ['original'], removed: ['removed'], discarded: ['discarded'] }), { original: [], removed: [], discarded: [] });
});

void test('AI-CHAT-138: ordered provider output pairs text with its playable visual', () => {
  const chord = { type: 'chord' as const, chord: 'C', description: 'C chord', benefit: 'Practice harmony' };
  const sequence = { type: 'sequence' as const, name: 'C to E', notes: [{ pitch: 60, start: 0, duration: 250 }], description: 'C to E', benefit: 'Practice movement' };
  assert.deepEqual(orderAiChatParts([
    { type: 'message', content: [{ type: 'output_text', text: 'First, play C.' }] },
    { type: 'function_call', name: 'show_chord', arguments: JSON.stringify({ chord: 'C', description: chord.description, benefit: chord.benefit }) },
    { type: 'message', content: [{ type: 'output_text', text: 'Next, play a short pattern.' }] },
    { type: 'function_call', name: 'show_sequence', arguments: JSON.stringify({ name: sequence.name, notes: sequence.notes, description: sequence.description, benefit: sequence.benefit }) },
  ]), [
    { type: 'text', text: 'First, play C.' },
    { type: 'visual', visual: chord },
    { type: 'text', text: 'Next, play a short pattern.' },
    { type: 'visual', visual: sequence },
  ]);
});
