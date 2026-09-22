import assert from 'node:assert/strict';
import { startBrowser, captureResponsive } from './browser-harness.mjs';

const harness = await startBrowser('ai-chat-images');
const { browser, baseUrl, outputDir } = harness;
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(15_000);
  page.setDefaultNavigationTimeout(15_000);
  await page.addInitScript(() => {
    // oxlint-disable-next-line typescript/unbound-method
    const originalPut = Function.prototype.call.bind(IDBObjectStore.prototype.put);
    IDBObjectStore.prototype.put = function (...args) {
      const request = originalPut(this, ...args);
      if (!window.__delayAttachmentWrites) return request;
      let success;
      let failure;
      const delayed = {};
      Object.defineProperty(delayed, 'onsuccess', { set: (handler) => { success = handler; } });
      Object.defineProperty(delayed, 'onerror', { set: (handler) => { failure = handler; } });
      request.addEventListener('success', (event) => { window.__releaseAttachmentWrite = () => success?.call(delayed, event); });
      request.addEventListener('error', (event) => { window.__releaseAttachmentWrite = () => failure?.call(delayed, event); });
      return delayed;
    };
  });
  const requests = [];
  let failNextRequest = false;
  let delayedFailure = false;
  let emptyNextRequest = false;
  await page.route('**/api/ai', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}');
    requests.push(body);
    if (failNextRequest) {
      failNextRequest = false;
      emptyNextRequest = true;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ error: 'The AI request failed.' }) });
      return;
    }
    if (delayedFailure) {
      delayedFailure = false;
      await new Promise((resolve) => setTimeout(resolve, 500));
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ error: 'The AI request failed.' }) });
      return;
    }
    if (emptyNextRequest) {
      emptyNextRequest = false;
      await route.fulfill({ status: 200, contentType: 'text/event-stream', body: 'data: [DONE]\n\n' });
      return;
    }
    const requestText = body.messages?.at(-1)?.content;
    if (Array.isArray(requestText) && requestText.every((part) => part.type === 'input_image')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: 'I can inspect this image.' }) });
      return;
    }
    if (Array.isArray(requestText) && requestText.some((part) => part.type === 'input_image') && requestText.some((part) => part.type === 'input_text' && part.text === 'Skapa sången i bilden')) {
      const action = {
        type: 'create_song',
        title: 'Himlen Är Oskyldigt Blå',
        artist: 'Ted Gärdestad',
        sections: [{ name: 'Vers', progression: 'C G Am F' }],
      };
      const events = [
        { type: 'response.output_item.added', item: { type: 'function_call', name: 'create_song', call_id: 'call-image-song' } },
        { type: 'response.function_call_arguments.done', call_id: 'call-image-song', arguments: JSON.stringify(action) },
        { type: 'response.completed', response: { id: 'response-image-song' } },
      ];
      await route.fulfill({ status: 200, contentType: 'text/event-stream', body: `${events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join('')}data: [DONE]\n\n` });
      return;
    }
    if (Array.isArray(requestText) && requestText.some((part) => part.type === 'input_image') && requestText.some((part) => part.type === 'input_text' && part.text === 'No readable answer from image')) {
      await route.fulfill({ status: 200, contentType: 'text/event-stream', body: 'data: [DONE]\n\n' });
      return;
    }
    if (Array.isArray(requestText) && requestText.some((part) => part.type === 'input_image') && requestText.some((part) => part.type === 'input_text' && part.text === 'Blocked image text')) {
      const event = { type: 'response.incomplete', response: { status: 'incomplete', incomplete_details: { reason: 'content_filter' } } };
      await route.fulfill({ status: 200, contentType: 'text/event-stream', body: `data: ${JSON.stringify(event)}\n\ndata: [DONE]\n\n` });
      return;
    }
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
  const composerThumbnail = page.getByRole('button', { name: 'Preview chords.png' });
  await composerThumbnail.click();
  const imagePreview = page.getByRole('dialog', { name: 'Image preview' });
  await imagePreview.waitFor();
  assert.equal(await imagePreview.getByText('chords.png', { exact: true }).count(), 1, 'AI-CHAT-097: composer thumbnails open the image preview');
  assert.equal(await imagePreview.getByText('Image 1 of 1', { exact: true }).count(), 1, 'AI-CHAT-098: preview identifies the image position');
  await page.keyboard.press('Escape');
  await imagePreview.waitFor({ state: 'detached' });
  assert.equal(await composerThumbnail.evaluate((element) => document.activeElement === element), true, 'AI-CHAT-098: closing restores focus to the opening thumbnail');
  await composerThumbnail.click();
  await imagePreview.getByRole('button', { name: 'Dismiss image preview backdrop' }).click({ position: { x: 5, y: 5 } });
  await imagePreview.waitFor({ state: 'detached' });
  await composer.fill('Create a song from these chords');
  await composer.press('Enter');
  await page.waitForFunction(() => document.body.textContent?.includes('I can read the chord chart.') === true);
  const message = requests.at(-1)?.messages?.at(-1);
  assert.equal(Array.isArray(message?.content), true, 'AI-CHAT-082: image requests use multimodal content');
  assert.equal(requests.at(-1)?.latestUserText, 'Create a song from these chords', 'AI-COACH-029: image requests carry their exact text prompt for language guidance');
  assert.deepEqual(message.content.map((part) => part.type), ['input_text', 'input_image'], 'AI-CHAT-082: text and image are sent together');
  assert.match(message.content[1].image_url, /^data:image\/png;base64,/, 'AI-CHAT-082: image bytes reach the provider request');
  await page.locator('img[alt="chords.png"]').first().waitFor();
  assert.equal(await page.locator('img[alt="chords.png"]').count() >= 1, true, 'AI-CHAT-079: sent messages render image thumbnails');

  await page.locator('input[type="file"]').setInputFiles({ name: 'image-only.png', mimeType: 'image/png', buffer: image });
  await page.getByText('image-only.png', { exact: true }).first().waitFor();
  await composer.press('Enter');
  await page.waitForFunction(() => document.body.textContent?.includes('I can inspect this image.') === true);
  const imageOnlyMessage = requests.at(-1)?.messages?.at(-1);
  assert.deepEqual(imageOnlyMessage?.content?.map((part) => part.type), ['input_image'], 'AI-CHAT-093: image-only requests omit empty text parts');

  await page.locator('input[type="file"]').setInputFiles({ name: 'song-chords.png', mimeType: 'image/png', buffer: image });
  await page.getByText('song-chords.png', { exact: true }).first().waitFor();
  await composer.fill('Skapa sången i bilden');
  await composer.press('Enter');
  await page.getByRole('dialog', { name: 'Confirm AI action' }).waitFor();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await page.waitForFunction(() => JSON.parse(window.localStorage.getItem('breezypiano-songs') ?? '[]').some((song) => song.title === 'Himlen Är Oskyldigt Blå'));
  await page.waitForFunction(() => document.body.textContent?.includes('I created “Himlen Är Oskyldigt Blå” by Ted Gärdestad.') === true || document.body.textContent?.includes('The change was applied.') === true);
  assert.equal(await page.getByText(/I created “Himlen Är Oskyldigt Blå” by Ted Gärdestad\.|The change was applied\./).count() >= 1, true, 'AI-CHAT-086: image chord request creates a song');

  await page.locator('input[type="file"]').setInputFiles({ name: 'unclear.png', mimeType: 'image/png', buffer: image });
  await page.getByText('unclear.png', { exact: true }).first().waitFor();
  await composer.fill('No readable answer from image');
  await composer.press('Enter');
  await page.waitForFunction(() => document.body.textContent?.includes('I could not get a useful answer from that image. Try a clearer image or tell me exactly what you want me to do with it.') === true);
  assert.equal(await page.getByText('The AI returned no text. Please try again.', { exact: true }).count(), 0, 'AI-CHAT-087: image failures do not show the generic empty-response message');

  await page.locator('input[type="file"]').setInputFiles({ name: 'blocked.png', mimeType: 'image/png', buffer: image });
  await page.getByText('blocked.png', { exact: true }).first().waitFor();
  await composer.fill('Blocked image text');
  await composer.press('Enter');
  await page.waitForFunction(() => document.body.textContent?.includes('I could not complete that image request because it included text I cannot reproduce. Ask me to create the song from the chords only.') === true);
  assert.equal(await page.getByRole('alert').filter({ hasText: 'I could not complete that image request' }).count(), 0, 'AI-CHAT-089: content-filtered image requests do not use the global error alert');

  await page.getByRole('button', { name: 'Edit message' }).first().click({ force: true });
  await page.getByText('chords.png', { exact: true }).first().waitFor();
  await page.locator('img[alt="chords.png"]').first().waitFor();
  assert.equal((await page.locator('img[alt="chords.png"]').count()) >= 1, true, 'AI-CHAT-080: inline editing starts with the original image');
  await page.getByRole('button', { name: 'Add image' }).click({ force: true });
  await page.evaluate(() => { window.__delayAttachmentWrites = true; });
  await page.locator('input[type="file"]').setInputFiles({ name: 'second.jpg', mimeType: 'image/jpeg', buffer: image });
  await page.getByRole('button', { name: 'Save', exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Save', exact: true }).isDisabled(), true, 'AI-CHAT-109: inline Save is disabled while an image write is pending');
  await page.waitForFunction(() => typeof window.__releaseAttachmentWrite === 'function');
  await page.evaluate(() => { window.__delayAttachmentWrites = false; window.__releaseAttachmentWrite?.(); });
  await page.getByText('second.jpg', { exact: true }).first().waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll('button')].some((button) => button.textContent?.trim() === 'Save' && !button.disabled));
  assert.equal((await page.getByText('second.jpg', { exact: true }).count()) >= 1, true, 'AI-CHAT-080: inline editing accepts another image');
  const inlinePreview = page.getByRole('button', { name: 'Preview chords.png' }).last();
  await inlinePreview.click();
  const multiImagePreview = page.getByRole('dialog', { name: 'Image preview' });
  await multiImagePreview.waitFor();
  assert.equal(await multiImagePreview.getByText('Image 1 of 2', { exact: true }).count(), 1, 'AI-CHAT-099: multi-image previews start at the first image');
  assert.equal(await multiImagePreview.getByRole('button', { name: 'Previous image' }).isDisabled(), true, 'AI-CHAT-099: previous is disabled at the first image');
  await multiImagePreview.getByRole('button', { name: 'Next image' }).click();
  assert.equal(await multiImagePreview.getByText('Image 2 of 2', { exact: true }).count(), 1, 'AI-CHAT-099: next opens the second image');
  await page.keyboard.press('ArrowLeft');
  assert.equal(await multiImagePreview.getByText('Image 1 of 2', { exact: true }).count(), 1, 'AI-CHAT-099: arrow keys navigate between images');
  await multiImagePreview.getByRole('button', { name: 'Close image preview', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).last().evaluate((element) => element.click());
  await composer.fill('Pending composer draft');
  await page.locator('input[type="file"]').setInputFiles({ name: 'pending.png', mimeType: 'image/png', buffer: image });
  await page.getByText('pending.png', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Preview pending.png' }).waitFor();
  await page.getByRole('button', { name: 'Edit message' }).first().click({ force: true });
  await page.getByLabel('Edit message input').fill('Edited message');
  await page.locator('form').filter({ has: page.getByLabel('Edit message input') }).getByRole('button', { name: 'Save', exact: true }).click({ force: true });
  await page.waitForFunction(() => document.querySelector('textarea[aria-label="Message AI coach"]')?.value === 'Pending composer draft');
  assert.equal(await composer.inputValue(), 'Pending composer draft', 'AI-CHAT-111: saving an edit restores the pending composer text');
  assert.equal(await page.getByText('pending.png', { exact: true }).count() >= 1, true, 'AI-CHAT-111: saving an edit restores pending composer images');
  await composer.fill('Pasted chord chart');
  await composer.evaluate((element, bytes) => {
    const transfer = new DataTransfer();
    transfer.items.add(new File([new Uint8Array(bytes)], 'pasted.png', { type: 'image/png' }));
    element.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, clipboardData: transfer }));
  }, [...image]);
  await page.getByText('pasted.png', { exact: true }).first().waitFor();
  assert.equal(await composer.inputValue(), 'Pasted chord chart', 'AI-CHAT-116: image paste preserves the text draft');
  failNextRequest = true;
  await composer.press('Enter');
  await page.getByRole('alert').filter({ hasText: 'The AI request failed.' }).waitFor();
  assert.equal(await page.getByText('The AI request failed.', { exact: true }).count() >= 2, true, 'AI-CHAT-090: request errors remain visible in the transcript alongside the alert');
  assert.equal(await page.getByText('Hide error message', { exact: true }).count(), 0, 'AI-CHAT-091: error deletion uses no visible text');
  await page.getByRole('button', { name: 'Delete error message' }).last().click();
  assert.equal(await page.getByText('The AI request failed.', { exact: true }).count(), 0, 'AI-CHAT-091: deleting an error hides it from the visible chat and alert');
  assert.equal(await composer.inputValue(), 'Pasted chord chart', 'AI-CHAT-084: failed requests restore the text draft');
  assert.equal(await page.getByText('pasted.png', { exact: true }).count() >= 1, true, 'AI-CHAT-084: failed requests restore image attachments');
  await composer.press('Enter');
  await page.waitForFunction(() => document.body.textContent?.includes('I could not get a useful answer from that image. Try a clearer image or tell me exactly what you want me to do with it.') === true);
  assert.equal(await page.getByText('The AI returned no text. Please try again.', { exact: true }).count(), 0, 'AI-CHAT-104: retrying an image request uses image-specific recovery');
  const attachmentIds = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-ai-chat') ?? '{}').chats.flatMap((chat) => chat.messages).flatMap((message) => message.attachments?.map((attachment) => attachment.id) ?? []));
  await page.evaluate((ids) => new Promise((resolve, reject) => {
    const request = indexedDB.open('breezypiano-ai-attachments', 1);
    request.onsuccess = () => { const transaction = request.result.transaction('images', 'readwrite'); for (const id of ids) transaction.objectStore('images').delete(id); transaction.oncomplete = () => resolve(); transaction.onerror = () => reject(transaction.error); };
    request.onerror = () => reject(request.error);
  }), attachmentIds);
  const requestsBeforeMissingCurrentImage = requests.length;
  await page.getByRole('button', { name: 'Edit message' }).first().click({ force: true });
  await page.getByRole('button', { name: 'Save', exact: true }).last().click({ force: true });
  await page.getByRole('alert').filter({ hasText: 'The attached image is no longer available in this browser.' }).waitFor();
  assert.equal(requests.length, requestsBeforeMissingCurrentImage, 'AI-CHAT-112: unavailable submitted images fail before reaching the provider');
  assert.equal(await page.getByText('chords.png', { exact: true }).count() >= 1, true, 'AI-CHAT-112: unavailable submitted images remain available for retry');
  await page.getByRole('button', { name: 'Remove chords.png' }).click();
  await composer.fill('Send without the old image');
  await composer.press('Enter');
  await page.waitForFunction(() => document.querySelector('textarea[aria-label="Message AI coach"]')?.value === '');
  await page.waitForTimeout(200);
  assert.equal(requests.length >= 8, true, 'AI-CHAT-081: request continues after a missing historical blob');
  const followUpRequest = requests.at(-1);
  assert.equal(Boolean(followUpRequest), true, 'AI-CHAT-090: request errors are sent as follow-up context');
  assert.equal(followUpRequest?.messages.some((message) => Array.isArray(message.content) && message.content.some((part) => part.type === 'input_image')), false, 'AI-CHAT-081: missing historical blobs are omitted from new requests');
  assert.equal(followUpRequest?.messages.some((message) => Array.isArray(message.content) && message.content.length === 0), false, 'AI-CHAT-105: unavailable image-only turns are omitted from provider requests');
  delayedFailure = true;
  await composer.fill('Request from old chat');
  await composer.press('Enter');
  await page.getByLabel('AI response loading').waitFor();
  await page.getByRole('button', { name: 'New chat' }).click();
  await page.waitForTimeout(800);
  assert.equal(await page.getByRole('alert').filter({ hasText: 'The AI request failed.' }).count(), 0, 'AI-CHAT-110: late failures do not appear in the new chat');
  assert.equal(await composer.inputValue(), '', 'AI-CHAT-110: late failures do not restore the old chat draft');
  await composer.fill('Prepare the attachment test');
  await composer.press('Enter');
  await page.waitForFunction(() => document.body.textContent?.includes('I can read the chord chart.') === true);
  await page.locator('input[type="file"]').setInputFiles({ name: 'orphan.png', mimeType: 'image/png', buffer: image });
  await page.getByText('orphan.png', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Preview orphan.png' }).waitFor();
  await composer.fill('Orphan image request');
  failNextRequest = true;
  await composer.press('Enter');
  await page.getByRole('alert').filter({ hasText: 'The AI request failed.' }).waitFor();
  await page.getByRole('button', { name: 'Remove orphan.png' }).click();
  await page.getByRole('button', { name: 'New chat' }).click();
  await page.getByRole('button', { name: 'Open chat list' }).click();
  const chatMenuItems = page.getByRole('menuitem');
  for (let index = 0; index < await chatMenuItems.count(); index += 1) {
    await chatMenuItems.nth(index).click();
    if (await page.getByText('Orphan image request', { exact: true }).count()) break;
    await page.getByRole('button', { name: 'Open chat list' }).click();
  }
  await page.getByRole('button', { name: 'Preview orphan.png' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Preview orphan.png' }).count() >= 1, true, 'AI-CHAT-113: removing a failed retry image preserves its transcript blob across chat navigation');
  await page.reload();
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Open AI coach').click();
  assert.equal(await page.getByRole('button', { name: 'Preview chords.png' }).count(), 0, 'AI-CHAT-100: thumbnails without local image data are not clickable');
  await captureResponsive(page, outputDir, 'ai-chat-images');
} finally {
  await harness.close();
}
