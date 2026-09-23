import assert from 'node:assert/strict';
import { startBrowser } from './browser-harness.mjs';

const apiKey = process.env.OPENAI_API_KEY?.trim();
if (!apiKey) throw new Error('AI-E2E-001: set OPENAI_API_KEY in .env to run this opt-in live suite.');

const harness = await startBrowser('ai-live');
const { browser, baseUrl } = harness;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(120_000);
  await page.addInitScript((key) => {
    localStorage.setItem('breezypiano-settings', JSON.stringify({ openAiKey: key }));
    localStorage.setItem('breezypiano-ai-memory', '[]');
    localStorage.setItem('breezypiano-ai-chat', JSON.stringify({
      chats: [{ id: 'live-ai-test', name: 'Live AI test', messages: [], createdAt: Date.now(), updatedAt: Date.now() }],
      activeChatId: 'live-ai-test',
      paneWidth: 410,
    }));
  }, apiKey);

  const requests = [];
  page.on('request', (request) => {
    if (!request.url().endsWith('/api/ai')) return;
    try { requests.push(JSON.parse(request.postData() ?? '{}')); } catch { requests.push({}); }
  });

  await page.goto(baseUrl);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Open AI coach' }).click();
  const composer = page.getByLabel('Message AI coach');
  await composer.waitFor({ state: 'visible' });
  const assistantMessages = page.getByTestId('assistant-message');
  const send = async (message, expectedCount) => {
    await composer.fill(message);
    await composer.press('Enter');
    await page.waitForFunction((count) => [...document.querySelectorAll('[data-testid="assistant-message"]')]
      .filter((element) => Boolean(element.textContent?.trim()) && !element.querySelector('[aria-label="AI response loading"]')).length >= count, expectedCount);
  };
  await send('Save this exact profile to browser-local memory: my name is Axel, I am a beginner pianist, and I like pop music. Reply with a short confirmation.', 1);
  const writeText = await assistantMessages.last().textContent();
  assert.ok((writeText ?? '').trim().length > 10, 'AI-E2E-002: live memory write returned confirmation text');
  const requestsAfterWrite = requests.length;

  await send('Recall my browser-local memory. Reply in one short sentence mentioning my name and piano level.', 2);
  const readRequests = requests.slice(requestsAfterWrite);
  const toolFollowups = requests.filter((request) => Array.isArray(request.toolOutputs) && request.toolOutputs.length > 0);
  assert.ok(toolFollowups.length > 0, 'AI-E2E-001: live conversation made a tool follow-up');
  const toolCalls = toolFollowups.flatMap((request) => request.toolOutputs).filter((item) => item.type === 'function_call');
  console.log(`Live tool calls: ${toolCalls.map((call) => call.name).join(', ')}`);
  assert.ok(toolCalls.some((call) => call.name === 'remember_memory'), 'AI-E2E-002: live conversation wrote a memory');
  const readToolCalls = readRequests.flatMap((request) => request.toolOutputs ?? []).filter((item) => item.type === 'function_call');
  assert.ok(readToolCalls.some((call) => call.name === 'recall_memory'), 'AI-E2E-002: live conversation recalled a memory');
  const memories = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-ai-memory') ?? '[]'));
  assert.ok(memories.some((memory) => memory.content.includes('Axel')), 'AI-E2E-002: memory write reached browser storage');
  const assistantText = await assistantMessages.last().textContent();
  assert.ok((assistantText ?? '').trim().length > 20, 'AI-E2E-001: live follow-up returned text');
  assert.notEqual((assistantText ?? '').trim(), 'How can I help you today?', 'AI-E2E-001: live follow-up retained conversation context');
  console.log('PASS: AI-E2E-001/002 live OpenAI memory conversation');
} finally {
  await harness.close();
}
