import assert from 'node:assert/strict';
import { startBrowser, captureResponsive } from './browser-harness.mjs';

const harness = await startBrowser('ai-chat-images');
const { browser, baseUrl, outputDir } = harness;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const requests = [];
  await page.route('**/api/ai', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}');
    requests.push(body);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: 'I can read the chord chart.' }) });
  });
  await page.addInitScript(() => {
    localStorage.setItem('breezypiano-settings', JSON.stringify({ openAiKey: 'test-key' }));
    localStorage.removeItem('breezypiano-ai-chat');
  });
  await page.goto(baseUrl);
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Open AI coach').click();
  const composer = page.getByLabel('Message AI coach');
  const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  await page.locator('input[type="file"]').setInputFiles({ name: 'chords.png', mimeType: 'image/png', buffer: image });
  await page.getByText('chords.png', { exact: true }).first().waitFor();
  assert.equal(await page.getByText('chords.png', { exact: true }).count(), 1, 'AI-CHAT-078: uploaded image appears in the composer');
  await composer.fill('Create a song from these chords');
  await composer.press('Enter');
  await page.getByRole('paragraph').filter({ hasText: 'I can read the chord chart.' }).waitFor();
  const message = requests.at(-1)?.messages?.at(-1);
  assert.equal(Array.isArray(message?.content), true, 'AI-CHAT-082: image requests use multimodal content');
  assert.deepEqual(message.content.map((part) => part.type), ['input_text', 'input_image'], 'AI-CHAT-082: text and image are sent together');
  assert.match(message.content[1].image_url, /^data:image\/png;base64,/, 'AI-CHAT-082: image bytes reach the provider request');
  await page.locator('img[alt="chords.png"]').first().waitFor();
  assert.equal(await page.locator('img[alt="chords.png"]').count() >= 1, true, 'AI-CHAT-079: sent messages render image thumbnails');
  await page.getByRole('button', { name: 'Edit message' }).first().click();
  await page.getByText('chords.png', { exact: true }).first().waitFor();
  await page.locator('img[alt="chords.png"]').first().waitFor();
  assert.equal((await page.locator('img[alt="chords.png"]').count()) >= 1, true, 'AI-CHAT-080: inline editing starts with the original image');
  await page.getByRole('button', { name: 'Add image' }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: 'second.jpg', mimeType: 'image/jpeg', buffer: image });
  await page.getByText('second.jpg', { exact: true }).first().waitFor();
  assert.equal((await page.getByText('second.jpg', { exact: true }).count()) >= 1, true, 'AI-CHAT-080: inline editing accepts another image');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await composer.fill('Pasted chord chart');
  await composer.evaluate((element, bytes) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(bytes)], 'pasted.webp', { type: 'image/webp' }));
    element.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData: transfer }));
  }, [...image]);
  await page.getByText('pasted.webp', { exact: true }).first().waitFor();
  assert.equal(await composer.inputValue(), 'Pasted chord chart', 'AI-CHAT-076: image paste preserves the text draft');
  await captureResponsive(page, outputDir, 'ai-chat-images');
} finally {
  await harness.close();
}
