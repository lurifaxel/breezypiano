import assert from 'node:assert/strict';
import { startBrowser, captureResponsive } from './browser-harness.mjs';

const harness = await startBrowser('ai-coach');
const { browser, baseUrl, outputDir } = harness;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  let requestCount = 0;
  await page.route('**/api/ai', async (route) => {
    const request = route.request();
    const body = JSON.parse(request.postData() ?? '{}');
    assert.equal(body.apiKey, 'test-key', 'AI-PROVIDER-005: BYOK key reaches the server route');
    if (requestCount === 0) assert.equal(body.context.activeView, 'chord-explorer', 'AI-CONTEXT-001: current view is sent');
    requestCount += 1;
    const requestText = body.messages.at(-1)?.content ?? '';
    const action = requestText.includes('make a song')
      ? { type: 'create_song', title: 'AI Song', artist: 'Coach' }
      : requestText.includes('delete AI Song')
        ? { type: 'delete_song', songId: JSON.parse(await page.evaluate(() => localStorage.getItem('pianopal-songs') ?? '[]'))[0]?.id }
        : undefined;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ text: 'Try a C major chord.', citations: [{ title: 'Piano guide', url: 'https://example.com/piano-guide' }], action }),
    });
  });
  await page.goto(baseUrl);
  await page.waitForLoadState('networkidle');
  await page.getByRole('complementary', { name: 'AI coach' }).waitFor();
  assert.equal(await page.getByLabel('Message AI coach').isVisible(), true, 'AI-CHAT-001: coach opens automatically');
  assert.equal(await page.getByLabel('OpenAI API key').isVisible(), true, 'AI-PROVIDER-005: key control is always accessible');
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
  assert.equal(await page.getByRole('link', { name: 'Piano guide', exact: true }).getAttribute('href'), 'https://example.com/piano-guide', 'AI-SEARCH-002: citations appear in chat');
  assert.equal(await page.getByLabel('Collapse AI coach').isVisible(), true, 'AI-CHAT-005: chat persists after reload');
  await captureResponsive(page, outputDir, 'ai-coach-expanded');
  await composer.fill('Please make a song');
  await page.getByRole('complementary', { name: 'AI coach' }).locator('form').evaluate((form) => form.requestSubmit());
  await page.waitForFunction(() => JSON.parse(window.localStorage.getItem('pianopal-songs') ?? '[]').some((song) => song.title === 'AI Song'));
  assert.equal(await page.getByText('Done: Create song “AI Song” by Coach.', { exact: true }).isVisible(), true, 'AI-COACH-003: non-destructive action applies immediately');
  await composer.fill('Please delete AI Song');
  await page.getByRole('complementary', { name: 'AI coach' }).locator('form').evaluate((form) => form.requestSubmit());
  await page.getByRole('dialog', { name: 'Confirm AI action' }).waitFor();
  assert.equal(await page.getByText('Confirm deletion', { exact: true }).isVisible(), true, 'AI-SAFETY-001: destructive action requests confirmation');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('pianopal-songs') ?? '[]').some((song) => song.title === 'AI Song')), true, 'AI-SAFETY-001: cancellation preserves data');
  await composer.fill('Please delete AI Song');
  await page.getByRole('complementary', { name: 'AI coach' }).locator('form').evaluate((form) => form.requestSubmit());
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.waitForFunction(() => !JSON.parse(window.localStorage.getItem('pianopal-songs') ?? '[]').some((song) => song.title === 'AI Song'));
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
