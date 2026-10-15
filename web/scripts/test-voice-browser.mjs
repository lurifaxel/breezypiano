import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { startBrowser, webRoot } from './browser-harness.mjs';
import { sanitizeVoiceTimeline, voiceFailureClipId, writeVoiceRunArtifacts } from './voice-test-artifacts.mjs';

const fixture = fileURLToPath(new URL('../tests/fixtures/voice-activity/continuous_two_utterances.wav', import.meta.url));
const scenario = 'voice-two-utterances';
const artifactRoot = process.env.BREEZYPIANO_RUN_DIR || resolve(webRoot, 'artifacts');
await mkdir(artifactRoot, { recursive: true });
const outputDir = await mkdtemp(resolve(artifactRoot, `${scenario}-`));
const transcripts = ['Open my songs', 'Open settings'];
const views = ['songs', 'settings'];
const uploads = [];
const routedActions = [];
const routeErrors = [];
const browserErrors = [];
let page;
let outcome = 'failed';
let stage = 'harness setup';
let apiCall = null;
let failure = null;
let timeline = [];
let closeError = null;
let harness;
let browser;
let baseUrl;

async function readTimeline() {
  if (!page) return [];
  const entries = await page.evaluate(() => JSON.parse(localStorage.getItem('breezypiano-diagnostics') ?? '[]')).catch(() => []);
  return sanitizeVoiceTimeline(entries);
}

try {
  try {
    harness = await startBrowser(scenario, { virtualMicrophonePath: fixture, outputDir });
    browser = harness.browser;
    baseUrl = harness.baseUrl;
  } catch (error) {
    failure = { stage: 'harness setup', apiCall: null, errorName: error instanceof Error ? error.name : 'unknown' };
    throw error;
  }
  const context = await browser.newContext({
    permissions: ['microphone'],
    viewport: { width: 1440, height: 1000 },
  });
  await context.addInitScript(() => {
    if (location.origin === 'null') return;
    localStorage.setItem(
      'breezypiano-settings',
      JSON.stringify({ openAiKey: 'playwright-voice-harness' }),
    );
  });
  page = await context.newPage();
  page.on('pageerror', (error) => browserErrors.push(error.name));
  await page.route('**/api/ai/transcribe', async (route) => {
    apiCall = 'POST /api/ai/transcribe';
    const body = route.request().postDataBuffer() ?? Buffer.alloc(0);
    if (!body.includes(Buffer.from('RIFF'))) {
      routeErrors.push('Transcription upload did not contain a WAV payload.');
    }
    uploads.push(body);
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ text: transcripts[uploads.length - 1] ?? 'Unexpected third utterance' }),
    });
  });
  await page.route('**/api/ai', async (route) => {
    apiCall = 'POST /api/ai';
    const request = route.request().postDataJSON();
    const index = routedActions.length;
    const expected = transcripts[index];
    if (request.latestUserText !== expected) {
      routeErrors.push(`Expected routed transcript ${JSON.stringify(expected)}, got ${JSON.stringify(request.latestUserText)}.`);
    }
    const callId = `voice-action-${index}`;
    const action = { type: 'navigate', view: views[index] ?? 'settings' };
    routedActions.push({ transcript: request.latestUserText, action });
    const events = [
      {
        type: 'response.output_item.added',
        item: { type: 'function_call', id: callId, call_id: callId, name: 'navigate' },
      },
      {
        type: 'response.function_call_arguments.done',
        item_id: callId,
        call_id: callId,
        arguments: JSON.stringify({ view: action.view }),
      },
      {
        type: 'response.completed',
        response: {
          id: `voice-response-${index}`,
          output: [{ type: 'function_call', call_id: callId, name: 'navigate', arguments: JSON.stringify({ view: action.view }) }],
        },
      },
    ];
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream; charset=utf-8',
      body: events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''),
    });
  });

  stage = 'app startup';
  await page.goto(`${baseUrl}/app`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Chord name').waitFor();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('breezypiano-diagnostics') ?? '[]')
    .some((entry) => entry.event === 'app.storage.hydrated'));
  await page.getByRole('button', { name: 'Open AI coach' }).click();
  await page.locator('[aria-label="AI coach"][data-chat-hydrated="true"]').waitFor({ timeout: 15_000 });
  stage = 'first utterance';
  await page.getByRole('button', { name: 'Start transcription' }).click();

  await waitFor(() => routedActions.length === 1, 'first utterance action');
  await page.getByText('Your saved songs', { exact: true }).waitFor();
  assert.equal(
    await page.locator('button[aria-label^="Stop transcription"]').getAttribute('aria-pressed'),
    'true',
    'AI-TRANSCRIBE-040: listening remains active between utterances',
  );
  stage = 'between utterances';
  await page.addStyleTag({ content: '[data-testid="user-message"], [data-testid="assistant-message"] { visibility: hidden !important; }' });
  await page.screenshot({ path: resolve(outputDir, 'voice-listening-between-utterances.png'), fullPage: true });

  stage = 'second utterance';
  await waitFor(() => routedActions.length === 2, 'second utterance action');
  await page.getByTestId('settings-modal-header').waitFor();
  await delay(1800);

  assert.deepEqual(
    routedActions.map(({ action }) => action.view),
    ['songs', 'settings'],
    'AI-TRANSCRIBE-040: actions run in capture order',
  );
  assert.equal(uploads.length, 2, 'AI-TRANSCRIBE-040: silence creates no third speech clip');
  assert.deepEqual(routeErrors, [], 'AI-TRANSCRIBE-040: uploads and transcripts follow the fixture');
  assert.ok(uploads.every((body) => body.includes(Buffer.from('RIFF'))), 'AI-TRANSCRIBE-040: every upload is WAV');
  const audio = await readFile(fixture);
  assert.equal(audio.toString('ascii', 0, 4), 'RIFF');
  timeline = await readTimeline();
  assert.equal(timeline.filter(({ event }) => event === 'ai.transcription.clip.ready').length, 2, 'AI-TRANSCRIBE-041: timeline records both clips');
  assert.equal(timeline.filter(({ event }) => event === 'ai.voice.turn.request_linked').length, 2, 'AI-TRANSCRIBE-041: clips link to their routing requests');
  assert.ok(timeline.some(({ event }) => event === 'ai.transcription.capture_state'), 'AI-TRANSCRIBE-041: timeline records speech capture transitions');
  outcome = 'passed';
} catch (error) {
  failure = { stage, apiCall, errorName: error instanceof Error ? error.name : 'unknown' };
  if (page) {
    await page.addStyleTag({ content: '[data-testid="user-message"], [data-testid="assistant-message"] { visibility: hidden !important; }' }).catch(() => {});
    await page.screenshot({ path: resolve(outputDir, 'voice-browser-failure.png'), fullPage: true }).catch(() => {});
  }
  throw error;
} finally {
  timeline = timeline.length ? timeline : await readTimeline();
  try {
    await harness?.close();
  } catch (error) {
    closeError = error;
    outcome = 'failed';
    failure ??= { stage: 'harness shutdown', apiCall, errorName: error instanceof Error ? error.name : 'unknown' };
  }
  if (failure) failure = { ...failure, clipId: voiceFailureClipId(timeline, failure.stage) };
  await writeVoiceRunArtifacts({
    outputDir,
    scenario: 'voice-two-utterances',
    outcome,
    timeline,
    failure,
    observations: { clipCount: uploads.length, actionCount: routedActions.length, routeErrorCount: routeErrors.length, browserErrorCount: browserErrors.length },
  });
}

if (closeError) throw closeError;
console.log(`PASS: captured ${uploads.length} WAV clips and ran both voice actions; screenshot: ${outputDir}`);

async function waitFor(predicate, label) {
  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await delay(50);
  }
  throw new Error(`AI-TRANSCRIBE-040: timed out waiting for ${label}. Captured ${uploads.length} clips and ${routedActions.length} actions.`);
}
