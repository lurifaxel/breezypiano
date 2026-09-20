import assert from 'node:assert/strict';
import { startBrowser } from './browser-harness.mjs';

const harness = await startBrowser('ai-context');
const { browser, baseUrl } = harness;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  let requestCount = 0;
  let followupCount = 0;
  await page.addInitScript(() => {
    localStorage.setItem('breezypiano-settings', JSON.stringify({ openAiKey: 'test-key' }));
    localStorage.setItem('breezypiano-songs', JSON.stringify([
      { id: 'song-1', title: 'Autumn Leaves', artist: 'Joseph Kosma', sections: [{ id: 'section-1', name: 'A', progression: 'Am7 D7' }] },
      { id: 'song-2', title: 'Private song', artist: 'Someone', sections: [] },
    ]));
  });
  await page.route('**/api/ai', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}');
    assert.equal(body.apiKey, 'test-key', 'AI-PROVIDER-005: BYOK key reaches the server route');
    const requestText = body.messages?.at(-1)?.content ?? '';
    if (requestText.includes('Give this piano-coaching conversation a short name')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: 'Songs' }) });
      return;
    }
    if (requestCount === 0) {
      assert.equal(body.context.songs, undefined, 'AI-CONTEXT-004: initial request excludes full songs');
      assert.equal(body.context.settings, undefined, 'AI-CONTEXT-004: initial request excludes settings');
      requestCount += 1;
      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: [
          'data: {"type":"response.created","response":{"id":"resp-read-1"}}',
          '',
          'data: {"type":"response.output_item.added","item":{"type":"function_call","name":"read_app","id":"fc-read-1","call_id":"call-read-1"}}',
          '',
          'data: {"type":"response.function_call_arguments.delta","item_id":"fc-read-1","delta":"{\\"query\\":\\"songs\\",\\"limit\\":1}"}',
          '',
          'data: {"type":"response.function_call_arguments.done","item_id":"fc-read-1","arguments":"{\\"query\\":\\"songs\\",\\"limit\\":1}"}',
          '',
          'data: {"type":"response.completed","response":{"id":"resp-read-1"}}',
          '',
          'data: [DONE]',
          '',
        ].join('\n'),
      });
      return;
    }
    assert.equal(body.previousResponseId, 'resp-read-1', 'AI-CONTEXT-005: prior response ID remains diagnostic only');
    assert.deepEqual(body.messages, [{ role: 'user', content: 'What songs do I have?' }], 'AI-CONTEXT-009: continuation retains the current chat');
    assert.equal(body.context.activeView, 'chord-explorer', 'AI-CONTEXT-009: continuation retains the current view');
    if (followupCount === 0) {
      assert.equal(body.toolOutputs.length, 2, 'AI-CONTEXT-005: one requested read includes its call and result');
      assert.equal(body.toolOutputs[0].type, 'function_call', 'AI-CONTEXT-008: local function call is replayed');
      assert.equal(body.toolOutputs[1].type, 'function_call_output', 'AI-CONTEXT-008: local function output is returned');
      assert.equal(body.toolOutputs[1].output.includes('Autumn Leaves'), true, 'AI-CONTEXT-005: requested song index is returned');
      assert.equal(body.toolOutputs[1].output.includes('Private song'), false, 'AI-CONTEXT-006: read limit is preserved');
      assert.equal(body.toolOutputs[1].output.includes('test-key'), false, 'AI-CONTEXT-006: secrets remain excluded');
      followupCount += 1;
      await route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: [
          'data: {"type":"response.output_item.added","item":{"type":"function_call","name":"read_app","call_id":"call-read-2"}}',
          '',
          'data: {"type":"response.function_call_arguments.done","call_id":"call-read-2","arguments":"{\\"query\\":\\"app\\",\\"songId\\":null,\\"limit\\":1}"}',
          '',
          'data: {"type":"response.completed","response":{"id":"resp-read-2"}}',
          '',
          'data: [DONE]',
          '',
        ].join('\n'),
      });
      return;
    }
    assert.equal(body.toolOutputs.length, 4, 'AI-CONTEXT-010: second continuation replays the complete local tool chain');
    assert.deepEqual(body.toolOutputs.map((item) => item.call_id), ['call-read-1', 'call-read-1', 'call-read-2', 'call-read-2'], 'AI-CONTEXT-010: second continuation retains prior and new calls');
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: 'I found Autumn Leaves.' }) });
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
  await coach.getByRole('button', { name: /^Rename chat / }).first().waitFor();
  const composer = page.getByLabel('Message AI coach');
  await composer.fill('What songs do I have?');
  await composer.press('Enter');
  await page.getByText('I found Autumn Leaves.', { exact: true }).waitFor();
  assert.equal(requestCount, 1, 'AI-CONTEXT-005: the initial request made one read continuation');
  assert.equal(followupCount, 1, 'AI-CONTEXT-010: the provider required a second local tool continuation');
  console.log('PASS: AI-CONTEXT-004/005/006');
} finally {
  await harness.close();
}
