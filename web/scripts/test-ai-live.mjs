import assert from 'node:assert/strict';
import { captureResponsive, startBrowser } from './browser-harness.mjs';
import { evaluateInlineSequence } from './ai-inline-keyboard-eval.mjs';

const apiKey = process.env.OPENAI_API_KEY?.trim();
if (!apiKey) throw new Error('AI-E2E-001: set OPENAI_API_KEY in .env to run this opt-in live suite.');

const harness = await startBrowser('ai-live');
const { browser, baseUrl, outputDir } = harness;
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
  const responseToolCalls = [];
  const responseReads = [];
  page.on('request', (request) => {
    if (!request.url().endsWith('/api/ai')) return;
    try { requests.push(JSON.parse(request.postData() ?? '{}')); } catch { requests.push({}); }
  });
  page.on('response', (response) => {
    if (!response.url().endsWith('/api/ai')) return;
    responseReads.push((async () => {
      const body = await response.text();
      for (const line of body.split(/\r?\n/)) {
        if (!line.startsWith('data: ')) continue;
        try {
          const event = JSON.parse(line.slice(6));
          if (event.type !== 'response.completed') continue;
          for (const item of event.response?.output ?? []) {
            if (item.type === 'function_call') responseToolCalls.push(item);
          }
        } catch { /* Ignore non-JSON stream frames. */ }
      }
    })());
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
  const runSequenceEval = async (scenario, prompt, expectedCount, expectations) => {
    const callStart = responseToolCalls.length;
    const visualCount = await page.getByTestId('ai-sequence-visual').count();
    await send(prompt, expectedCount);
    await Promise.all(responseReads);
    const calls = responseToolCalls.slice(callStart).filter((item) => item.name === 'show_sequence');
    assert.ok(calls.length > 0, `${scenario.id}: live model should call show_sequence`);
    let visual;
    try { visual = JSON.parse(calls.at(-1).arguments); } catch {
      assert.fail(`${scenario.id}: show_sequence arguments should be valid JSON`);
    }
    const result = evaluateInlineSequence(visual, expectations);
    assert.deepEqual(result.failures, [], `${scenario.id}: ${JSON.stringify(result.failures)}; tempo=${visual.bpm}; notes=${JSON.stringify(visual.notes)}`);
    await page.waitForFunction((previousCount) => document.querySelectorAll('[data-testid="ai-sequence-visual"]').length > previousCount, visualCount);
    const intervals = visual.notes.slice(1).map((note, index) => note.start - visual.notes[index].start);
    const overlaps = visual.notes.slice(0, -1).filter((note, index) => note.start + note.duration > visual.notes[index + 1].start).length;
    console.log(`PASS: ${scenario.id} bpm=${visual.bpm}, notes=${visual.notes.length}, overlaps=${overlaps}, pulse=${intervals.join(',')}`);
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

  await runSequenceEval({ id: 'AI-E2E-004' },
    'Show me a four-note piano phrase at 72 BPM. Use beat-based start and duration values. Let every note overlap the next so the phrase feels connected and flowing.',
    3, { bpmRange: [68, 76], articulation: 'flowing', even: true });
  await runSequenceEval({ id: 'AI-E2E-005' },
    'Show me a slow, relaxed four-note piano phrase that flows instead of sounding like separate taps. Choose a suitably slow tempo yourself, use beat-based timings, and overlap each note with the next.',
    4, { bpmRange: [50, 85], articulation: 'flowing', even: true });
  await runSequenceEval({ id: 'AI-E2E-006' },
    'Show me a five-note piano exercise at 90 BPM. Use beat-based timings and an even pulse. Keep every note detached, ending before the next note starts.',
    5, { bpmRange: [85, 100], articulation: 'detached', even: true });
  await captureResponsive(page, outputDir, 'ai-inline-keyboard-evals');
} finally {
  await harness.close();
}
