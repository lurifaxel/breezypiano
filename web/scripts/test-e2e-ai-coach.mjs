import assert from 'node:assert/strict';
import { startBrowser, captureResponsive } from './browser-harness.mjs';

const harness = await startBrowser('ai-coach');
const { browser, baseUrl, outputDir } = harness;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.route('**/api/ai', async (route) => {
    const request = route.request();
    const body = JSON.parse(request.postData() ?? '{}');
    assert.equal(body.apiKey, 'test-key', 'AI-PROVIDER-005: BYOK key reaches the server route');
    assert.equal(body.context.activeView, 'chord-explorer', 'AI-CONTEXT-001: current view is sent');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ text: 'Try a C major chord.' }),
    });
  });
  await page.goto(baseUrl);
  await page.waitForLoadState('networkidle');
  await page.getByRole('complementary', { name: 'AI coach' }).waitFor();
  assert.equal(await page.getByLabel('Message AI coach').isVisible(), true, 'AI-CHAT-001: coach opens automatically');
  await page.getByLabel('OpenAI API key').fill('test-key');
  const composer = page.getByLabel('Message AI coach');
  await composer.click();
  await composer.pressSequentially('How should I practice C?');
  assert.equal(await composer.inputValue(), 'How should I practice C?', 'AI-CHAT-006: composer accepts text');
  const requestSeen = page.waitForRequest('**/api/ai');
  await page.getByRole('complementary', { name: 'AI coach' }).locator('form').evaluate((form) => form.requestSubmit());
  await requestSeen;
  await page.waitForFunction(() => window.localStorage.getItem('pianopal-ai-chat')?.includes('Try a C major chord.') === true);
  await page.reload();
  await page.getByText('Try a C major chord.', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Collapse AI coach').isVisible(), true, 'AI-CHAT-005: chat persists after reload');
  await captureResponsive(page, outputDir, 'ai-coach-expanded');
  await page.getByLabel('Collapse AI coach').click();
  assert.equal(await page.getByLabel('Open AI coach').isVisible(), true, 'AI-CHAT-002: desktop panel collapses');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel('Open AI coach').click();
  await page.getByLabel('Close AI coach').click();
  assert.equal(await page.getByLabel('Open AI coach').isVisible(), true, 'AI-CHAT-003: mobile full-screen coach can close');
  console.log('PASS: AI-CHAT-001/002/005 and AI-CONTEXT-001');
} finally {
  await harness.close();
}
