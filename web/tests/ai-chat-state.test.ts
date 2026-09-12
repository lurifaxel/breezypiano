import test from 'node:test';
import assert from 'node:assert/strict';
import { editChatFromMessage, isChatAtBottom, removeChat, renameChat, resizeChatPane, type ChatConversation, type ChatMessage } from '../lib/ai-chat.ts';

const messages: ChatMessage[] = [
  { id: 'u1', role: 'user', content: 'First' },
  { id: 'a1', role: 'assistant', content: 'Answer one' },
  { id: 'u2', role: 'user', content: 'Second' },
  { id: 'a2', role: 'assistant', content: 'Answer two' },
];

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

void test('AI-CHAT-039/040: resizing stops at the left navigation boundary', () => {
  assert.equal(resizeChatPane(1440, 256, 1200), 1168);
  assert.equal(resizeChatPane(1440, 256, 100), 360);
});

void test('AI-CHAT-051/052: detects whether the reader is still at the chat bottom', () => {
  assert.equal(isChatAtBottom(1000, 700, 300), true);
  assert.equal(isChatAtBottom(1000, 650, 300), false);
  assert.equal(isChatAtBottom(1000, 675, 300, 25), true);
});
