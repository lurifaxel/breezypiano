import assert from 'node:assert/strict';
import { startBrowser, captureResponsive } from './browser-harness.mjs';

const harness = await startBrowser('ai-visual-order');
const { browser, baseUrl, outputDir } = harness;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  await page.addInitScript(() => localStorage.setItem('breezypiano-settings', JSON.stringify({ openAiKey: 'test-key' })));
  await page.route('**/api/ai', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}');
    const requestText = body.messages?.at(-1)?.content ?? '';
    if (requestText.includes('Give this piano-coaching conversation a short name')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text: 'C practice' }) });
      return;
    }
    const chordArgs = JSON.stringify({ chord: 'C', description: 'A C major chord with a bright, stable sound.', benefit: 'It gives you a simple shape for hearing three notes together.' });
    const sequenceArgs = JSON.stringify({ name: 'C to E', notes: [{ pitch: 60, start: 0, duration: 250 }, { pitch: 64, start: 300, duration: 250 }], description: 'A short C-to-E pattern.', benefit: 'It gives your fingers a small, steady movement.' });
    await route.fulfill({ status: 200, contentType: 'text/event-stream', body: `data: ${JSON.stringify({ type: 'response.completed', response: { id: 'resp_interleaved', output: [
      { type: 'message', content: [{ type: 'output_text', text: 'First, play a C major chord.' }] },
      { type: 'function_call', id: 'fc_chord', call_id: 'call_chord', name: 'show_chord', arguments: chordArgs },
      { type: 'message', content: [{ type: 'output_text', text: 'Next, try a short C-to-E pattern.' }] },
      { type: 'function_call', id: 'fc_sequence', call_id: 'call_sequence', name: 'show_sequence', arguments: sequenceArgs },
    ] } })}\n\ndata: [DONE]\n\n` });
  });

  await page.goto(baseUrl);
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Open AI coach').waitFor();
  await page.getByLabel('Open AI coach').click();
  const composer = page.getByLabel('Message AI coach');
  await composer.waitFor();
  await composer.fill('Show me two ways to play C');
  await composer.press('Enter');
  const message = page.locator('[aria-label="AI coach"] [data-testid="assistant-message"]').last();
  await message.getByLabel('AI sequence keyboard', { exact: true }).waitFor();
  const sectionPositions = await message.evaluate((element) => {
    const text = element.innerText;
    return [
      text.indexOf('First, play a C major chord.'),
      text.indexOf('A C major chord with a bright, stable sound.'),
      text.indexOf('Next, try a short C-to-E pattern.'),
      text.indexOf('A short C-to-E pattern.'),
    ];
  });
  assert.equal(sectionPositions.every((position) => position >= 0), true, 'AI-CHAT-132: both explanations and visuals are rendered');
  assert.ok(sectionPositions[0] < sectionPositions[1] && sectionPositions[1] < sectionPositions[2] && sectionPositions[2] < sectionPositions[3], `AI-CHAT-132: each short explanation appears before its matching visual (${JSON.stringify(sectionPositions)})`);
  await captureResponsive(page, outputDir, 'ai-visual-order');
} finally {
  await harness.close();
}
