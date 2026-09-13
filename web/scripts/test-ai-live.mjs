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
    localStorage.setItem('pianopal-settings', JSON.stringify({ openAiKey: key }));
    localStorage.setItem('pianopal-ai-chat', JSON.stringify({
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
  const composer = page.getByLabel('Message AI coach');
  await composer.fill('Use the read_app tool first. Then give me one concrete practice suggestion for a beginner who likes pop music. Do not ask a follow-up question.');
  await composer.press('Enter');

  await page.waitForFunction(() => [...document.querySelectorAll('[aria-label="AI coach"] .mr-4')]
    .some((element) => Boolean(element.textContent?.trim()) && !element.querySelector('[aria-label="AI response loading"]')));
  const toolFollowups = requests.filter((request) => Array.isArray(request.toolOutputs) && request.toolOutputs.length > 0);
  assert.ok(toolFollowups.length > 0, 'AI-E2E-001: live conversation made a tool follow-up');
  const assistantText = await page.locator('[aria-label="AI coach"] .mr-4').last().textContent();
  assert.ok((assistantText ?? '').trim().length > 20, 'AI-E2E-001: live follow-up returned text');
  assert.notEqual((assistantText ?? '').trim(), 'How can I help you today?', 'AI-E2E-001: live follow-up retained conversation context');
  console.log('PASS: AI-E2E-001 live OpenAI tool follow-up');
} finally {
  await harness.close();
}
