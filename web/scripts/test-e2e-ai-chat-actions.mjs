import assert from 'node:assert/strict';
import { startBrowser, captureResponsive } from './browser-harness.mjs';

const harness = await startBrowser('ai-chat-actions');
const { browser, baseUrl, outputDir } = harness;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.addInitScript(() => {
    const messages = [];
    localStorage.setItem('breezypiano-ai-chat', JSON.stringify({
      chats: [
        { id: 'chat-1', name: 'Practice C', messages, createdAt: 1, updatedAt: 1 },
        { id: 'chat-2', name: 'Warmup ideas', messages, createdAt: 2, updatedAt: 2 },
      ],
      activeChatId: 'chat-1',
      paneWidth: 410,
    }));
  });
  await page.goto(baseUrl);
  await page.waitForLoadState('networkidle');
  const openCoach = page.getByLabel('Open AI coach');
  await openCoach.waitFor();
  await page.waitForTimeout(100);
  await openCoach.evaluate((button) => button.click());
  const coach = page.getByRole('complementary', { name: 'AI coach' });
  await coach.waitFor();
  await page.waitForFunction(() => document.querySelector('[aria-label="AI coach"]')?.getAttribute('data-chat-hydrated') === 'true');
  await page.getByText('Practice C', { exact: true }).waitFor();
  const renameButton = page.getByRole('button', { name: 'Rename chat Practice C' });
  await renameButton.click();
  const chatName = page.getByRole('textbox', { name: 'Chat name' });
  await page.waitForFunction(() => { const input = document.querySelector('input[aria-label="Chat name"]'); return input instanceof HTMLInputElement && input.selectionStart === 0 && input.selectionEnd === input.value.length; });
  assert.equal(await chatName.evaluate((input) => input.selectionStart === 0 && input.selectionEnd === input.value.length), true, 'AI-CHAT-055: name is fully selected');
  const inputBox = await chatName.boundingBox();
  const arrowBox = await page.getByRole('button', { name: 'Open chat list' }).boundingBox();
  assert.ok(inputBox && inputBox.width <= 260 && arrowBox && Math.abs(inputBox.y - arrowBox.y) < 4, 'AI-CHAT-055: name editor stays compact beside the arrow');
  await chatName.fill('Practice C revised');
  await chatName.press('Enter');
  assert.equal(await page.getByRole('button', { name: 'Rename chat Practice C revised' }).isVisible(), true, 'AI-CHAT-056: rename updates the current chat');
  await page.getByRole('button', { name: 'Open chat list' }).click();
  const chatList = page.locator('[aria-label="Previous chats"]');
  await chatList.waitFor();
  const warmupDelete = chatList.getByRole('button', { name: 'Delete chat Warmup ideas' });
  await warmupDelete.hover();
  assert.equal(await warmupDelete.isVisible(), true, 'AI-CHAT-057: chat list exposes a bin');
  await warmupDelete.click();
  await page.getByRole('dialog', { name: 'Confirm chat deletion' }).waitFor();
  assert.equal(await page.getByRole('dialog', { name: 'Confirm chat deletion' }).isVisible(), true, 'AI-CHAT-057: context deletion requires confirmation');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  assert.equal(await chatList.locator('button').filter({ hasText: 'Warmup ideas' }).count(), 1, 'AI-CHAT-057: cancelling preserves the chat');
  await captureResponsive(page, outputDir, 'ai-chat-actions');
  console.log('PASS: AI-CHAT-055/056/057');
} finally {
  await harness.close();
}
